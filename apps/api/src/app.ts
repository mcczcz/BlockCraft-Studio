import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  TARGET_BEDROCK_VERSION,
  type VfsSnapshot,
  VirtualFileSystem,
  validateProject,
} from "@mc-studio/bedrock";
import { generateText } from "ai";
import { stream } from "hono/streaming";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { getAiModel } from "./ai/client.js";
import { readAiConfig } from "./ai/config.js";
import { BEDROCK_SYSTEM_PROMPT, createBedrockAiTools, issueSummary } from "./ai/tools.js";
import { env } from "./env.js";
import { cloudRoutes } from "./cloud.js";

const vfsEntrySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), content: z.string() }),
  z.object({ kind: z.literal("binary"), base64: z.string() }),
]);

const vfsSnapshotSchema = z.object({
  version: z.literal(1),
  files: z.record(z.string(), vfsEntrySchema),
});

const aiAssistRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  snapshot: vfsSnapshotSchema,
  mode: z.enum(["build", "analyze", "repair", "draw"]).default("build"),
  namespace: z.string().max(64).optional(),
  selectedPath: z.string().max(512).nullable().optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(10)
    .default([]),
});
export function createApp() {
  const app = new Hono();

  app.route("/api/cloud", cloudRoutes(vfsSnapshotSchema));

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

  app.post("/api/ai/assist", async (c) => {
    const parsed = aiAssistRequestSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid request body", details: parsed.error.flatten() }, 400);
    }

    const { mode, prompt, history, selectedPath, namespace } = parsed.data;
    const vfs = VirtualFileSystem.fromSnapshot(parsed.data.snapshot);
    const initial = issueSummary(validateProject(vfs, namespace));
    const modes = {
      analyze: "只读分析。基于项目证据给出路径、影响、建议。不能写入。",
      repair: "定位和修复校验错误。先查根因，修复后再校验，说明尚未解决的部分。",
      draw: "使用 draw_texture 实际绘制 PNG，按用户指定绑定物品。未明确指定时结合当前选择判断。",
      build: "按用户需求制作或修改模组。",
    };
    const controller = new AbortController();
    const run = async (notify: (event: unknown) => Promise<void>) => {
      const calls: { name: string; target?: string; error?: string }[] = [];
      const model = getAiModel();
      const context = { namespace, selectedPath, validation: initial };
      const result = await generateText({
        model,
        system: BEDROCK_SYSTEM_PROMPT + "\n" + modes[mode],
        messages: [
          ...history.map(({ role, content }) =>
            role === "user" ? ({ role, content } as const) : ({ role, content } as const),
          ),
          {
            role: "user",
            content: "当前项目数据 " + JSON.stringify(context) + "\n本轮需求 " + prompt,
          },
        ],
        tools: createBedrockAiTools(vfs, namespace, mode === "analyze"),
        maxSteps: 16,
        abortSignal: controller.signal,
        onStepFinish: async (step) => {
          for (const call of step.toolResults) {
            const args = call.args as Record<string, unknown>;
            const output = call.result;
            const error =
              output && typeof output === "object" && "error" in output
                ? String(output.error)
                : undefined;
            const target = String(
              args.path ?? args.target ?? args.identifier ?? args.id ?? args.prefix ?? "",
            );
            const info = { name: call.toolName, target, error };
            calls.push(info);
            await notify({ type: "tool", call: info });
          }
        },
      });
      const validation = validateProject(vfs, namespace);
      return {
        reply:
          result.text.trim() ||
          (result.finishReason === "tool-calls"
            ? "已达到本轮工具调用上限，请检查当前结果。"
            : "未收到文字回复，请检查工具记录。"),
        snapshot: vfs.toSnapshot(),
        validation,
        calls,
      };
    };
    if (c.req.header("Accept")?.includes("application/x-ndjson")) {
      c.header("Content-Type", "application/x-ndjson; charset=utf-8");
      c.header("Cache-Control", "no-store");
      c.header("X-Accel-Buffering", "no");
      return stream(c, async (writer) => {
        writer.onAbort(() => controller.abort());
        async function send(event: unknown) {
          await writer.write(JSON.stringify(event) + "\n");
        }
        try {
          await send({ type: "start", errors: initial.errors, warnings: initial.warnings });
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
