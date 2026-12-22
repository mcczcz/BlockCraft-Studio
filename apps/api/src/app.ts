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
import { readAiConfig } from "./ai/config.js";
import { executeAssistant } from "./ai/execute.js";
import { issueSummary } from "./ai/tools.js";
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

    const vfs = VirtualFileSystem.fromSnapshot(parsed.data.snapshot);
    const baseline = validateProject(vfs, parsed.data.namespace);
    const controller = new AbortController();
    const run = (notify: (event: unknown) => Promise<void>) =>
      executeAssistant(parsed.data, vfs, baseline, controller.signal, notify);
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
          const initial = issueSummary(baseline);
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
