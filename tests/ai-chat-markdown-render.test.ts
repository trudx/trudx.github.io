//* Libraries Imports
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const baseRequire = createRequire(import.meta.url);

function loadTsx(path: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const source = readFileSync(
    new URL(`../app/dashboard/_components/${path}`, import.meta.url),
    "utf8",
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = { exports: {} as Record<string, unknown> };
  const localRequire = (name: string) =>
    Object.hasOwn(overrides, name) ? overrides[name] : baseRequire(name);
  new Function("require", "module", "exports", code)(localRequire, loaded, loaded.exports);
  return loaded.exports;
}

function loadAiChatMessage() {
  const table = loadTsx("chat-data-table.tsx");
  const markdown = loadTsx("ai-chat-markdown.tsx", { "./chat-data-table": table });
  const message = loadTsx("ai-chat-message.tsx", {
    "./ai-chat-markdown": markdown,
    "./ai-chat-visual": { AiChatVisual: () => null },
    "@/lib/ai/visuals": { chatVisualToMarkdown: () => "" },
    "@/lib/utils": { cn: (...args: unknown[]) => args.filter(Boolean).join(" ") },
    "./ai-chat-motion.module.css": {},
  });
  return message.AiChatMessage as React.ComponentType<Record<string, unknown>>;
}

it("renderiza Markdown de respostas parciais mesmo quando a execução terminou com erro", () => {
  const AiChatMessage = loadAiChatMessage();
  const content =
    "## O que os dados mostram\n\n| Mês | Receitas |\n|---|---|\n| Set/26 | R$ 6.038,35 |\n\n1. **Importação dupla**.\n\nA resposta atingiu o limite de geração de tokens.";
  const html = renderToStaticMarkup(
    React.createElement(AiChatMessage, {
      entry: { id: "1", role: "assistant", content, error: true },
      pending: false,
      expanded: true,
    }),
  );
  assert.match(html, /<h3[^>]*>O que os dados mostram<\/h3>/);
  assert.match(html, /<table/);
  assert.match(html, /<th[^>]*>Mês<\/th>/);
  assert.match(html, /<td[^>]*>Set\/26<\/td>/);
  assert.match(html, /<strong>Importação dupla<\/strong>/);
  assert.match(html, /A resposta atingiu o limite/);
});

it("mostra nome de documento indisponível e uso parcial de tokens", () => {
  const AiChatMessage = loadAiChatMessage();
  const user = renderToStaticMarkup(
    React.createElement(AiChatMessage, {
      entry: { id: "2", role: "user", content: "", documentNames: ["extrato.ofx"] },
      pending: false,
    }),
  );
  assert.match(user, /extrato\.ofx/);
  assert.match(user, /anexe novamente/);
  const assistant = renderToStaticMarkup(
    React.createElement(AiChatMessage, {
      entry: {
        id: "3",
        role: "assistant",
        content: "Resposta",
        contextTrimmed: true,
        usage: { input: 100, output: 20, partial: true },
      },
      pending: false,
    }),
  );
  assert.match(assistant, /histórico antigo não foi enviada/);
  assert.match(assistant, /parcial/);
  assert.match(assistant, /100/);
});
