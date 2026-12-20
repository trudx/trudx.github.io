import assert from "node:assert/strict";
import { it } from "node:test";
import { buildAiRequest, parseAiResponse } from "../services/ai-service.ts";
import { readAiStream } from "../lib/ai/stream.ts";
import { extractWebSources } from "../lib/ai/web-search.ts";
import type { AiSettings } from "../lib/ai/types.ts";

const settings = (provider: AiSettings["provider"]): AiSettings => ({
  provider,
  token: "key",
  tokens: {},
  model: "model",
  webSearch: true,
});

it("ativa busca apenas para provedores selecionados e apenas quando solicitada", () => {
  assert.deepEqual(
    (buildAiRequest(settings("venice"), [], [], "").venice_parameters as Record<string, unknown>)
      .enable_web_search,
    "auto",
  );
  assert.equal(
    (buildAiRequest(settings("openai"), [], [], "").tools as { type: string }[])[0].type,
    "web_search",
  );
  assert.equal(
    (buildAiRequest(settings("openrouter"), [], [], "").tools as { type: string }[])[0].type,
    "openrouter:web_search",
  );
  assert.equal(
    buildAiRequest({ ...settings("venice"), webSearch: false }, [], [], "").venice_parameters,
    undefined,
  );
});

it("preserva citações retornadas no fim do streaming da Venice", async () => {
  const events = [
    { choices: [{ delta: { content: "Notícia ^1^" }, finish_reason: "stop" }] },
    {
      choices: [],
      venice_parameters: {
        web_search_citations: [
          { url: "https://example.com/news", title: "Notícia", content: "Resumo" },
        ],
      },
    },
  ];
  const bytes = new TextEncoder().encode(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n",
  );
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const parsed = parseAiResponse("venice", await readAiStream(body, "venice", () => {}));
  assert.deepEqual(parsed.sources, [
    { url: "https://example.com/news", title: "Notícia", snippet: "Resumo" },
  ]);
});

it("ignora URLs inseguras e dados que não são fontes", () => {
  const sources = extractWebSources({
    output: [{ url: "https://not-source.example" }],
    annotations: [
      { type: "url_citation", url: "javascript:alert(1)" },
      { type: "url_citation", url: "https://example.com", title: "Fonte" },
    ],
  });
  assert.deepEqual(sources, [{ url: "https://example.com/", title: "Fonte" }]);
});
