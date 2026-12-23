import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  TARGET_BEDROCK_VERSION,
  type VfsSnapshot,
  VirtualFileSystem,
  validateProject,
} from "@mc-studio/bedrock";
import { stream } from "hono/streaming";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { type AiConfig, readAiConfig, reasoningEffortSchema } from "./ai/config.js";
import { getAiModel } from "./ai/client.js";
import { executeAssistant } from "./ai/execute.js";
import { modelPricing } from "./ai/pricing.js";
import { issueSummary } from "./ai/tools.js";
import { currentUser } from "./auth.js";
import { env } from "./env.js";
import { cloudRoutes } from "./cloud.js";
import { reserveAiRequest, trackAiRequest } from "./quotas.js";

const vfsEntrySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), content: z.string() }),
  z.object({ kind: z.literal("binary"), base64: z.string() }),
]);

const vfsSnapshotSchema = z.object({
  version: z.literal(1),
  files: z.record(z.string(), vfsEntrySchema),
});

const aiAssistRequestSchema = z.object({
  model: z.string().min(1).optional(),
  reasoningEffort: reasoningEffortSchema.optional(),
  prompt: z.string().min(1).max(4000),
  planOnly: z.boolean().optional(),
  steps: z.array(z.string().trim().min(1).max(180)).min(1).max(6).optional(),
  snapshot: vfsSnapshotSchema,
  namespace: z.string().max(64).optional(),
  selectedPath: z.string().max(512).nullable().optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(10)
    .default([]),
});
export function createApp() {
  const app = new Hono<{ Variables: { ai: AiConfig; userId: string } }>();

  app.route("/api/cloud", cloudRoutes(vfsEntrySchema));

  if (env.NODE_ENV === "development") {
    app.use("/api/*", cors());
  }

  app.get("/api/health", (c) => {
    let aiConfigured = false;
    try {
      aiConfigured = Boolean(readAiConfig().apiKey);
    } catch {
      // The assistant reports configuration errors without taking the editor offline.
    }
    return c.json({
      ok: true,
      targetBedrockVersion: TARGET_BEDROCK_VERSION,
      aiConfigured,
    });
  });

  app.post("/api/bedrock/validate", async (c) => {
    const parsed = vfsSnapshotSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid VFS snapshot", details: parsed.error.flatten() }, 400);
    }
    const vfs = VirtualFileSystem.fromSnapshot(parsed.data as VfsSnapshot);
    return c.json(validateProject(vfs));
  });

  app.use("/api/ai/*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    const user = await currentUser(c);
    if (!user || user.id !== c.req.header("X-Studio-User")) {
      return c.json({ error: "请登录当前账号后使用 AI 助手。" }, 401);
    }
    c.set("userId", user.id);
    try {
      const config = readAiConfig();
      if (!config.apiKey) return c.json({ error: "服务端尚未配置 AI 密钥。" }, 503);
      c.set("ai", config);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "AI 配置有误。" }, 503);
    }
    await next();
  });

  app.get("/api/ai/models", (c) => c.json({ models: c.var.ai.models }));

  app.post("/api/ai/assist", async (c) => {
    const parsed = aiAssistRequestSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid request body", details: parsed.error.flatten() }, 400);
    }

    const { model, reasoningEffort } = parsed.data;
    const { models } = c.var.ai;
    const selected = model ? models.find((item) => item.id === model) : models[0];
    if (!selected) return c.json({ error: "模型不可用，请重新选择。" }, 400);
    if (reasoningEffort && !selected.reasoningEfforts.includes(reasoningEffort)) {
      return c.json({ error: "当前模型不支持该思考等级。" }, 400);
    }
    const price = modelPricing(selected.id);
    if (!price) return c.json({ error: "该模型尚未设置 Token 单价，请联系管理员。" }, 503);
    const controller = new AbortController();
    const generation = getAiModel(c.var.ai, selected.id, c.var.userId, price, reasoningEffort);
    const reservation = await reserveAiRequest(c.var.userId);
    if ("error" in reservation) return c.json(reservation, 429);
    const release = trackAiRequest(reservation.id, controller);
    const run = async (notify: (event: unknown) => Promise<void>) => {
      try {
        const vfs = VirtualFileSystem.fromSnapshot(parsed.data.snapshot);
        const baseline = validateProject(vfs, parsed.data.namespace);
        const initial = issueSummary(baseline);
        await notify({ type: "start", errors: initial.errors, warnings: initial.warnings });
        return await executeAssistant(parsed.data, generation, vfs, baseline, controller.signal, notify);
      } finally {
        await release();
      }
    };
    if (c.req.header("Accept")?.includes("application/x-ndjson")) {
      c.header("Content-Type", "application/x-ndjson; charset=utf-8");
      c.header("X-Accel-Buffering", "no");
      return stream(c, async (writer) => {
        writer.onAbort(() => controller.abort());
        async function send(event: unknown) {
          await writer.write(JSON.stringify(event) + "\n");
        }
        try {
          const result = await run(send);
          await send({ type: "result", ...result });
        } catch (err) {
          if (!controller.signal.aborted)
            await send({
              type: "error",
              error: err instanceof Error ? err.message : "助手暂时无法完成请求。",
            });
        }
      });
    }
    try {
      return c.json(await run(async () => {}));
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  });

  if (env.NODE_ENV === "production") {
    const webDistRoot = path.resolve(process.cwd(), "apps/web/dist");
    app.use("/*", serveStatic({ root: webDistRoot }));
    app.get("*", serveStatic({ root: webDistRoot, path: "index.html" }));
  }

  return app;
}
