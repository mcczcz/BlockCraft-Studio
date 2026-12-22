import { z } from "zod";

// OpenAI Standard, https://developers.openai.com/api/docs/pricing
// Integer units of $0.0000001 per token keep cached reads exact.
export const unitsPerCent = 100_000;
type Rates = { input: number; cached: number; output: number };
const prices = new Map<string, { short: Rates; long: Rates }>([
  [
    "gpt-6.2-sol",
    {
      short: { input: 20, cached: 1, output: 100 },
      long: { input: 40, cached: 2, output: 150 },
    },
  ],
  [
    "gpt-6.3-astra",
    {
      short: { input: 80, cached: 4, output: 400 },
      long: { input: 160, cached: 8, output: 600 },
    },
  ],
]);

export class BillingError extends Error {}

const tokens = z.number().int().nonnegative();
const details = z.object({
  cached_tokens: tokens.optional(),
  cache_write_tokens: tokens.optional(),
  cache_write_tokens_details: z
    .object({
      ttl_30m_tokens: tokens,
      ttl_12h_tokens: tokens,
    })
    .optional(),
});
const usageSchema = z.union([
  z
    .object({
      input_tokens: tokens,
      output_tokens: tokens,
      input_tokens_details: details.nullish(),
    })
    .transform((u) => ({
      input: u.input_tokens,
      output: u.output_tokens,
      cache: u.input_tokens_details,
    })),
  z
    .object({
      prompt_tokens: tokens,
      completion_tokens: tokens,
      prompt_tokens_details: details.nullish(),
    })
    .transform((u) => ({
      input: u.prompt_tokens,
      output: u.completion_tokens,
      cache: u.prompt_tokens_details,
    })),
]);

export function modelPricing(id: string) {
  const price = prices.get(id);
  if (!price) return undefined;
  return (usage: unknown) => {
    const parsed = usageSchema.safeParse(usage);
    if (!parsed.success) throw new BillingError("模型未返回有效的 Token 用量，已停止后续调用。");
    const { input, output, cache } = parsed.data;
    const rates = input > 272_000 ? price.long : price.short;
    const read = cache?.cached_tokens ?? 0;
    const ttl = cache?.cache_write_tokens_details;
    const shortWrite = ttl?.ttl_30m_tokens ?? cache?.cache_write_tokens ?? 0;
    const longWrite = ttl?.ttl_12h_tokens ?? 0;
    const ordinary = input - read - shortWrite - longWrite;
    if (ordinary < 0) throw new BillingError("模型返回的缓存用量有误，已停止后续调用。");
    // Output totals already include reasoning tokens.
    return (
      ordinary * rates.input +
      read * rates.cached +
      output * rates.output +
      shortWrite * rates.input * 1.25 +
      longWrite * rates.input * 2.5
    );
  };
}
