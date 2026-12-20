//* Types Imports
import type { AiUsage } from "./types.ts";

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function count(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

export function parseAiUsage(value: unknown): AiUsage | null {
  const data = object(value);
  const input = count(data.prompt_tokens ?? data.input_tokens);
  const output = count(data.completion_tokens ?? data.output_tokens);
  if (input === undefined || output === undefined) return null;
  const cached = count(
    object(data.prompt_tokens_details ?? data.input_tokens_details).cached_tokens,
  );
  const reasoning = count(
    object(data.completion_tokens_details ?? data.output_tokens_details).reasoning_tokens,
  );
  return {
    input,
    output,
    ...(cached !== undefined ? { cached } : {}),
    ...(reasoning !== undefined ? { reasoning } : {}),
  };
}

export function addAiUsage(previous: AiUsage | null, current: AiUsage): AiUsage {
  if (!previous) return current;
  return {
    input: previous.input + current.input,
    output: previous.output + current.output,
    ...(previous.partial || current.partial ? { partial: true } : {}),
    ...(previous.cached !== undefined && current.cached !== undefined
      ? { cached: previous.cached + current.cached }
      : {}),
    ...(previous.reasoning !== undefined && current.reasoning !== undefined
      ? { reasoning: previous.reasoning + current.reasoning }
      : {}),
  };
}
