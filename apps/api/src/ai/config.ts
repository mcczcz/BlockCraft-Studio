import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { env } from "../env.js";

const file = new URL("../../../../ai.config.json", import.meta.url);
export const reasoningEffortSchema = z.enum(["low", "medium", "high", "xhigh"]);
export type ReasoningEffort = z.infer<typeof reasoningEffortSchema>;
const modelId = z.string().trim().min(1);
const simpleModel = modelId.transform((id) => ({ id, reasoningEfforts: reasoningEffortSchema.options }));
const modelSchema = z.union([
  simpleModel,
  z.object({ id: modelId, reasoningEfforts: z.array(reasoningEffortSchema) }),
]);
const aiConfigSchema = z.object({
  baseURL: z.string().trim().url(),
  format: z.enum(["responses", "chat"]),
  model: simpleModel.optional(),
  models: z.array(modelSchema).optional(),
  apiKey: z.string().trim(),
}).transform(({ model, models, ...config }, ctx) => {
  const list = models ?? (model ? [model] : []);
  if (!list.length || new Set(list.map((item) => item.id)).size !== list.length) {
    ctx.addIssue({ code: "custom", path: ["models"], message: "请填写不重复的模型 ID。" });
    return z.NEVER;
  }
  return { ...config, models: list };
});

export type AiConfig = z.infer<typeof aiConfigSchema>;

export function readAiConfig() {
  if (!existsSync(file)) {
    return aiConfigSchema.parse({
      baseURL: env.AI_BASE_URL,
      format: env.AI_API_FORMAT || (/\/responses\/?$/.test(env.AI_BASE_URL) ? "responses" : "chat"),
      model: env.AI_MODEL,
      apiKey: env.AI_API_KEY,
    });
  }

  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("无法读取 ai.config.json，请检查文件权限和 JSON 格式。");
  }
  const result = aiConfigSchema.safeParse(data);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`ai.config.json 配置有误，请检查 ${fields.join("、") || "文件内容"}。`);
  }
  return result.data;
}
