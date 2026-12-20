//* Libraries Imports
import assert from "node:assert/strict";
import { describe, it } from "node:test";

//* Types Imports
import type { ChatEntry } from "../lib/ai/types.ts";

//* Utils Imports
import {
  aiChatsKey,
  deleteAiChat,
  newAiChat,
  parseSavedAiChats,
  readAiChats,
  restoredChatContext,
  restoreChatEntries,
  saveAiChat,
  setAiChatPinned,
} from "../lib/ai/chat-store.ts";
import { withLocalStorage } from "./helpers/local-storage.ts";
import { chatVisualToMarkdown, parseChatVisual } from "../lib/ai/visuals.ts";

function entry(content: string, role: "user" | "assistant" = "user"): ChatEntry {
  return { id: crypto.randomUUID(), role, content };
}

describe("histórico de conversas", () => {
  it("restaura gráficos salvos e exporta seus dados em Markdown", async () => {
    await withLocalStorage(() => {
      const chart = parseChatVisual("render_chart", {
        title: "Despesas",
        kind: "bar",
        unit: "BRL",
        points: [{ label: "Mercado | feira", value: 34.5 }],
      });
      assert.ok(chart);
      saveAiChat("user", {
        ...newAiChat(),
        entries: [{ ...entry("", "assistant"), visuals: [chart] }],
      });
      const [message] = restoreChatEntries(readAiChats("user")[0].entries);
      assert.deepEqual(message.visuals, [chart]);
      assert.equal(message.error, undefined);
      assert.ok(chatVisualToMarkdown(chart).includes("| Mercado \\| feira | 34.5 |"));
    });
  });

  it("recusa tabelas desalinhadas e gráficos de proporção com dados inválidos", () => {
    assert.equal(
      parseChatVisual("render_table", {
        title: "Tarefas",
        columns: ["Próxima", "Prazo"],
        rows: [["Revisar"]],
      }),
      null,
    );
    assert.equal(
      parseChatVisual("render_chart", {
        title: "Despesas",
        unit: "BRL",
        kind: "pie",
        points: [{ label: "Estorno", value: -10 }],
      }),
      null,
    );
  });

  it("mantém mais de três conversas por conta", async () => {
    await withLocalStorage((values) => {
      const ids: string[] = [];
      for (let index = 0; index < 4; index++) {
        const chat = {
          ...newAiChat(),
          updatedAt: `2026-10-21T12:0${index}:00.000Z`,
          entries: [entry(`Chat ${index}`)],
        };
        ids.push(chat.id);
        saveAiChat("user", chat);
      }
      const saved = readAiChats("user");
      assert.equal(saved.length, 4);
      assert.deepEqual(
        saved.map((chat) => chat.id),
        ids.reverse(),
      );
      assert.equal(JSON.parse(values.get(aiChatsKey("user"))!).length, 3);
      assert.deepEqual(readAiChats("other-user"), []);
    });
  });

  it("atualiza sem duplicar e permite apagar uma conversa sem apagar as outras", async () => {
    await withLocalStorage(() => {
      const first = { ...newAiChat(), entries: [entry("Primeiro")] };
      const second = { ...newAiChat(), entries: [entry("Segundo")] };
      saveAiChat("user", first);
      saveAiChat("user", second);
      saveAiChat("user", { ...first, entries: [...first.entries, entry("Resposta", "assistant")] });
      assert.equal(readAiChats("user").length, 2);
      assert.equal(readAiChats("user").find((chat) => chat.id === first.id)?.entries.length, 2);
      deleteAiChat("user", first.id);
      assert.deepEqual(
        readAiChats("user").map((chat) => chat.id),
        [second.id],
      );
    });
  });

  it("preserva mensagens antigas; conversa vazia não remove uma conversa salva", async () => {
    await withLocalStorage(() => {
      const chat = {
        ...newAiChat(),
        entries: Array.from({ length: 50 }, (_, index) => entry(`${index}: ${"x".repeat(10000)}`)),
      };
      saveAiChat("user", chat);
      saveAiChat("user", newAiChat());
      const saved = readAiChats("user");
      assert.equal(saved.length, 1);
      assert.equal(saved[0].entries.length, 50);
      assert.ok(saved[0].entries[0].content.startsWith("0:"));
      assert.equal(saved[0].entries[0].content.length, 10003);
      assert.ok((restoredChatContext(saved[0].entries)[0].content?.length ?? 0) < 49000);
    });
  });

  it("preserva respostas longas e remove segredos além dos 4000 caracteres", async () => {
    await withLocalStorage(() => {
      const chat = {
        ...newAiChat(),
        entries: [
          entry(`${"x".repeat(6000)} sk-private-example-token ${"y".repeat(6000)}`, "assistant"),
        ],
      };
      saveAiChat("long-chat", chat);
      const content = readAiChats("long-chat")[0].entries[0].content;
      assert.ok(content.length > 12000);
      assert.ok(content.endsWith("y".repeat(6000)));
      assert.ok(!content.includes("sk-private-example-token"));
      assert.match(content, /\[oculto\]/);
    });
  });

  it("mantém fixadas no topo mesmo depois de atualizar conversas", async () => {
    await withLocalStorage(() => {
      const older = {
        ...newAiChat(),
        updatedAt: "2026-10-20T12:00:00.000Z",
        entries: [entry("Antiga")],
      };
      const newer = {
        ...newAiChat(),
        updatedAt: "2026-10-21T12:00:00.000Z",
        entries: [entry("Nova")],
      };
      saveAiChat("pinned-user", older);
      saveAiChat("pinned-user", newer);
      setAiChatPinned("pinned-user", older.id, true);
      saveAiChat("pinned-user", { ...newer, entries: [entry("Atualizada")] });
      assert.deepEqual(
        readAiChats("pinned-user").map((chat) => chat.id),
        [older.id, newer.id],
      );
      setAiChatPinned("pinned-user", older.id, false);
      assert.equal(readAiChats("pinned-user")[0].id, newer.id);
    });
  });

  it("restaura contexto sem reenviar chamadas antigas ou metadados do provedor", () => {
    const entries = [
      entry("Exclua a tarefa"),
      {
        ...entry("Tarefa excluída", "assistant"),
        activities: [{ id: "action", name: "record_delete", status: "success" as const }],
      },
    ];
    const context = restoredChatContext(entries);
    assert.equal(context.length, 1);
    assert.equal(context[0].role, "user");
    assert.ok(!Object.hasOwn(context[0], "tool_calls"));
    assert.match(context[0].content ?? "", /NÃO devem ser repetidas/);
    assert.match(context[0].content ?? "", /Tarefa excluída/);
  });

  it("identifica ações interrompidas após recarregar e preserva as concluídas", () => {
    const entries: ChatEntry[] = [
      {
        ...entry("", "assistant"),
        activities: [
          { id: "done", name: "record_update", status: "success" },
          { id: "pending", name: "record_create", status: "running" },
        ],
      },
    ];
    const restored = restoreChatEntries(entries);
    assert.match(restored[0].content, /interrompida/);
    assert.equal(restored[0].activities?.[0].status, "success");
    assert.equal(restored[0].activities?.[1].status, "error");
    assert.equal(restored[0].error, true);
    assert.deepEqual(parseSavedAiChats("broken JSON"), []);
    assert.deepEqual(parseSavedAiChats('[{"id":"invalid"}]'), []);
  });
});
