//* Libraries Imports
import assert from "node:assert/strict";
import { it } from "node:test";

//* Types Imports
import type { AiMessage } from "../lib/ai/types.ts";

//* Utils Imports
import { requestContext, withCurrentTime } from "../lib/ai/request-context.ts";
import { addAiUsage, parseAiUsage } from "../lib/ai/usage.ts";
import { assistantInstructions } from "../lib/ai/agent.ts";
import { readAiStream } from "../lib/ai/stream.ts";

it("limita histórico antigo sem quebrar chamadas e resultados do turno atual", () => {
  const previous: AiMessage[] = [
    { role: "user", content: "a".repeat(120_000) },
    { role: "assistant", content: "Resposta" },
  ];
  const current: AiMessage[] = [
    { role: "user", content: "Crie uma tarefa" },
    {
      role: "assistant",
      content: null,
      tool_calls: [
        { id: "call", type: "function", function: { name: "record_create", arguments: "{}" } },
      ],
    },
    { role: "tool", tool_call_id: "call", content: "ok" },
  ];
  const result = requestContext([...previous, ...current]);
  assert.equal(result.trimmed, true);
  assert.equal(result.messages.length, current.length);
  assert.match(result.messages[0].content ?? "", /Parte do histórico anterior não foi enviada/);
  assert.deepEqual(result.messages.slice(1), current.slice(1));
  assert.deepEqual(requestContext(current).messages, current);
  assert.equal(requestContext(current).trimmed, false);
  assert.match(withCurrentTime("Oi", new Date("2026-12-20T12:00:00Z")), /Data e hora local/);
  assert.equal(assistantInstructions(), assistantInstructions());
  assert.match(assistantInstructions(), /documentos anexados/);
});

it("soma uso informado sem somar cache e raciocínio duas vezes", () => {
  const first = parseAiUsage({
    prompt_tokens: 100,
    completion_tokens: 50,
    prompt_tokens_details: { cached_tokens: 40 },
    completion_tokens_details: { reasoning_tokens: 20 },
  });
  const second = parseAiUsage({
    input_tokens: 30,
    output_tokens: 10,
    input_tokens_details: { cached_tokens: 5 },
    output_tokens_details: { reasoning_tokens: 2 },
  });
  assert.ok(first && second);
  assert.deepEqual(addAiUsage(first, second), {
    input: 130,
    output: 60,
    cached: 45,
    reasoning: 22,
  });
  assert.equal(parseAiUsage({ total_tokens: 123 }), null);
  assert.deepEqual(addAiUsage(first, { input: 1, output: 2 }), { input: 101, output: 52 });
  assert.equal(addAiUsage({ input: 1, output: 2, partial: true }, second).partial, true);
});

it("preserva métricas retornadas no final do streaming", async () => {
  const frames =
    [
      { choices: [{ delta: { content: "Oi" }, finish_reason: "stop" }] },
      { choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } },
    ]
      .map((event) => `data: ${JSON.stringify(event)}\n\n`)
      .join("") + "data: [DONE]\n\n";
  const result = await readAiStream(new Response(frames).body!, "venice", () => {});
  assert.deepEqual(parseAiUsage((result as { usage: unknown }).usage), { input: 12, output: 3 });
});
