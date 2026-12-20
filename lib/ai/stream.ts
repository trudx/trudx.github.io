//* Types Imports
import type { AiProviderId } from "./types.ts";

type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {};
}

export async function readAiStream(
  body: ReadableStream<Uint8Array>,
  provider: AiProviderId,
  onText: (text: string) => void,
): Promise<unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let content = "";
  let reasoning = "";
  let finished = false;
  let completed: unknown;
  let finishReason: unknown;
  let usage: unknown;
  const searchMetadata: unknown[] = [];
  const calls = new Map<number, JsonObject>();
  const extras: JsonObject = {};

  function event(block: string) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    if (data === "[DONE]") {
      finished = true;
      return;
    }
    const payload = object(JSON.parse(data));
    if (payload.usage) usage = payload.usage;
    for (const key of [
      "venice_parameters",
      "search_results",
      "annotations",
      "web_search_citations",
    ])
      if (payload[key]) searchMetadata.push({ [key]: payload[key] });
    if (
      payload.error ||
      payload.type === "error" ||
      payload.type === "response.failed" ||
      payload.type === "response.incomplete"
    )
      throw new Error("O provedor interrompeu a resposta durante o streaming.");
    if (provider === "openai") {
      if (payload.type === "response.output_text.delta" && typeof payload.delta === "string") {
        content += payload.delta;
        onText(content);
      }
      if (payload.type === "response.completed") {
        completed = payload.response;
        usage = object(payload.response).usage ?? usage;
        finished = true;
      }
      return;
    }
    const choices = Array.isArray(payload.choices) ? payload.choices : [];
    const choice = object(choices[0]);
    if (choice.finish_reason) finishReason = choice.finish_reason;
    const delta = object(choice.delta);
    if (typeof delta.content === "string") {
      content += delta.content;
      onText(content);
    }
    if (typeof delta.reasoning_content === "string") reasoning += delta.reasoning_content;
    if (Array.isArray(delta.reasoning_details)) {
      extras.reasoning_details = [
        ...(Array.isArray(extras.reasoning_details) ? extras.reasoning_details : []),
        ...delta.reasoning_details,
      ];
    }
    if (delta.extra_content) extras.extra_content = delta.extra_content;
    if (delta.annotations) searchMetadata.push({ annotations: delta.annotations });
    if (Array.isArray(delta.tool_calls)) {
      for (const value of delta.tool_calls) {
        const part = object(value);
        const index = typeof part.index === "number" ? part.index : 0;
        const current = calls.get(index) ?? {
          id: "",
          type: "function",
          function: { name: "", arguments: "" },
        };
        const fn = object(current.function);
        const next = object(part.function);
        if (typeof part.id === "string") current.id = part.id;
        if (typeof part.type === "string") current.type = part.type;
        if (typeof next.name === "string") fn.name = String(fn.name ?? "") + next.name;
        if (typeof next.arguments === "string")
          fn.arguments = String(fn.arguments ?? "") + next.arguments;
        for (const [key, value] of Object.entries(part))
          if (!["index", "id", "type", "function"].includes(key)) current[key] = value;
        current.function = fn;
        calls.set(index, current);
      }
    }
  }

  try {
    while (true) {
      const chunk = await reader.read();
      pending += decoder.decode(chunk.value, { stream: !chunk.done });
      const blocks = pending.split(/\r?\n\r?\n/);
      pending = blocks.pop() ?? "";
      for (const block of blocks) event(block);
      if (chunk.done) break;
    }
    if (pending.trim()) event(pending);
  } finally {
    reader.releaseLock();
  }
  if (!finished) throw new Error("A resposta foi interrompida antes de terminar.");
  if (provider === "openai") {
    if (!completed) throw new Error("O provedor não concluiu a resposta.");
    return completed;
  }
  return {
    ...(usage ? { usage } : {}),
    search_results: searchMetadata,
    choices: [
      {
        finish_reason: finishReason,
        message: {
          role: "assistant",
          content: content || null,
          ...extras,
          ...(reasoning ? { reasoning_content: reasoning } : {}),
          ...(calls.size
            ? {
                tool_calls: [...calls.entries()]
                  .sort(([a], [b]) => a - b)
                  .map(([, value]) => value),
              }
            : {}),
        },
      },
    ],
  };
}
