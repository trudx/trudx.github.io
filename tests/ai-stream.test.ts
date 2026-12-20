//* Libraries Imports
import assert from "node:assert/strict";
import { it } from "node:test";

//* Utils Imports
import { readAiStream } from "../lib/ai/stream.ts";
import { parseAiResponse, requestAi } from "../services/ai-service.ts";

function stream(text: string) {
  const bytes = new TextEncoder().encode(text);
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= bytes.length) {
        controller.close();
        return;
      }
      controller.enqueue(bytes.slice(index, index + 3));
      index += 3;
    },
  });
}

it("entrega texto incremental e monta chamadas de ferramentas fragmentadas", async () => {
  const events =
    [
      { choices: [{ delta: { content: "Olá " } }] },
      {
        choices: [
          {
            delta: {
              content: "você",
              tool_calls: [
                {
                  index: 0,
                  id: "call_1",
                  type: "function",
                  function: { name: "record_", arguments: '{"id":' },
                },
              ],
            },
          },
        ],
      },
      {
        choices: [
          {
            delta: { tool_calls: [{ index: 0, function: { name: "get", arguments: '"123"}' } }] },
            finish_reason: "tool_calls",
          },
        ],
      },
    ]
      .map((event) => `data: ${JSON.stringify(event)}\n\n`)
      .join("") + "data: [DONE]\n\n";
  const partial: string[] = [];
  const data = await readAiStream(stream(events), "venice", (text) => partial.push(text));
  const result = parseAiResponse("venice", data);
  assert.deepEqual(partial, ["Olá ", "Olá você"]);
  assert.equal(result.tool_calls?.[0].function.name, "record_get");
  assert.equal(result.tool_calls?.[0].function.arguments, '{"id":"123"}');
});

it("usa o evento final do Responses e mantém itens para chamadas futuras", async () => {
  const response = {
    status: "completed",
    output: [
      { type: "message", content: [{ type: "output_text", text: "Olá" }] },
      { type: "reasoning", encrypted_content: "opaque" },
    ],
  };
  const events = `data: ${JSON.stringify({ type: "response.output_text.delta", delta: "Olá" })}\n\ndata: ${JSON.stringify({ type: "response.completed", response })}\n\n`;
  const partial: string[] = [];
  const result = parseAiResponse(
    "openai",
    await readAiStream(stream(events), "openai", (text) => partial.push(text)),
  );
  assert.deepEqual(partial, ["Olá"]);
  assert.deepEqual(result.responseItems, response.output);
});

it("recusa stream interrompido sem executar chamadas incompletas", async () => {
  await assert.rejects(
    readAiStream(
      stream('data: {"choices":[{"delta":{"content":"parcial"}}]}\n\n'),
      "venice",
      () => {},
    ),
    /interrompida/,
  );
});

it("solicita streaming quando recebe callback e emite texto antes da resposta final", async () => {
  let sent = "";
  const fetcher: typeof fetch = async (_url, init) => {
    sent = String(init?.body);
    return new Response(
      stream(
        'data: {"choices":[{"delta":{"content":"Oi"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":42,"completion_tokens":7}}\n\ndata: [DONE]\n\n',
      ),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  };
  const chunks: string[] = [];
  const usages: unknown[] = [];
  const result = await requestAi(
    { provider: "venice", model: "x", token: "key", tokens: {} },
    [],
    [],
    "",
    new AbortController().signal,
    fetcher,
    (text) => chunks.push(text),
    (usage) => usages.push(usage),
  );
  assert.equal(JSON.parse(sent).stream, true);
  assert.deepEqual(JSON.parse(sent).stream_options, { include_usage: true });
  assert.deepEqual(usages, [{ input: 42, output: 7 }]);
  assert.deepEqual(chunks, ["Oi"]);
  assert.equal(result.content, "Oi");
});
