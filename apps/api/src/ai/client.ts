import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { chargeUsage, checkBudget } from "../quotas.js";
import type { AiConfig, ReasoningEffort } from "./config.js";
import { BillingError } from "./pricing.js";

type ResponseItem = { type?: string; call_id?: string };

// AI SDK 4 omits strict:false and drops reasoning items when replaying tool calls.
// Retain each turn's original output only for this generation, with storage disabled.
function modelFetch(
  userId: string,
  price: (usage: unknown) => number,
  format: AiConfig["format"],
  effort?: ReasoningEffort,
): typeof fetch {
  const turns = new Map<string, ResponseItem[]>();
  function prepareResponses(init?: RequestInit) {
    const body = JSON.parse(String(init?.body)) as {
      input: ResponseItem[];
      tools?: { type: string; strict?: boolean }[];
      temperature?: number;
      reasoning?: { effort: ReasoningEffort };
      store?: boolean;
      include?: string[];
    };
    for (const tool of body.tools ?? []) {
      if (tool.type === "function") tool.strict = false;
    }
    delete body.temperature;
    // This SDK only forwards reasoning options for model IDs it recognizes.
    if (effort) body.reasoning = { effort };
    body.store = false;
    body.include = ["reasoning.encrypted_content"];
    body.input = body.input.flatMap((item) =>
      item.type === "function_call" && item.call_id ? (turns.get(item.call_id) ?? [item]) : [item],
    );
    return { ...init, body: JSON.stringify(body) };
  }
  return async (url, init) => {
    await checkBudget(userId);
    const response = await fetch(url, format === "responses" ? prepareResponses(init) : init);
    if (!response.ok) return response;
    const { output, usage } = (await response.clone().json()) as {
      output?: ResponseItem[];
      usage?: unknown;
    };
    const units = price(usage);
    await chargeUsage(userId, units).catch(() => {
      throw new BillingError("AI 费用结算失败，已停止后续调用。");
    });
    if (format === "responses") {
      let reasoning: ResponseItem[] = [];
      for (const item of output ?? []) {
        if (item.type === "reasoning") reasoning.push(item);
        if (item.type === "function_call" && item.call_id) {
          turns.set(item.call_id, [...reasoning, item]);
          reasoning = [];
        }
      }
    }
    return response;
  };
}

export function getAiModel(
  { baseURL, apiKey, format }: AiConfig,
  id: string,
  userId: string,
  price: (usage: unknown) => number,
  effort?: ReasoningEffort,
) {
  const endpoint = baseURL.replace(/\/+$/, "").replace(/\/(responses|chat\/completions)$/, "");
  const options = { baseURL: endpoint, apiKey, fetch: modelFetch(userId, price, format, effort) };
  if (format === "responses") {
    return { model: createOpenAI(options).responses(id) };
  }

  return {
    model: createOpenAICompatible({ name: "team-relay", ...options }).chatModel(id),
    providerOptions: effort ? { "openai-compatible": { reasoningEffort: effort } } : undefined,
  };
}
