//* Libraries Imports
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createClient } from "@supabase/supabase-js";

//* Utils Imports
import { chatCursorFilter, chatPageFromRows, fetchChatPage } from "../lib/ai/chat-pagination.ts";
import { mergeRemoteAiChats, readAiChats } from "../lib/ai/chat-store.ts";
import { withLocalStorage } from "./helpers/local-storage.ts";

function row(id: string, updated = "2026-12-20T10:00:00.123456+00:00") {
  return {
    id,
    titulo: "Conversa",
    fixada: false,
    entradas: [],
    created_at: updated,
    updated_at: updated,
  };
}

describe("paginação do histórico", () => {
  it("preserva a precisão do cursor e usa o id para desempatar horários iguais", () => {
    const first = row("00000000-0000-4000-8000-000000000002");
    const last = row("00000000-0000-4000-8000-000000000001");
    const page = chatPageFromRows([first, last], 2);
    assert.equal(page.chats.length, 2);
    assert.deepEqual(page.nextCursor, { updatedAt: last.updated_at, id: last.id, pinned: false });
    assert.equal(
      chatCursorFilter(page.nextCursor!),
      `and(fixada.eq.false,updated_at.lt.${last.updated_at}),and(fixada.eq.false,updated_at.eq.${last.updated_at},id.lt.${last.id})`,
    );
    assert.equal(chatPageFromRows([last], 2).nextCursor, null);
  });

  it("continua das conversas fixadas para as não fixadas", () => {
    const cursor = {
      pinned: true,
      updatedAt: "2026-12-20T10:00:00.123456+00:00",
      id: "00000000-0000-4000-8000-000000000001",
    };
    assert.match(chatCursorFilter(cursor), /^fixada\.eq\.false,/);
    assert.match(chatCursorFilter(cursor), /and\(fixada\.eq\.true,updated_at\.eq\./);
    assert.doesNotMatch(chatCursorFilter({ ...cursor, pinned: false }), /^fixada\.eq\.false,/);
  });

  it("envia uma consulta limitada e filtrada pela conta e pelo cursor", async () => {
    let requested: URL | null = null;
    const client = createClient("https://example.supabase.co", "public-test-key", {
      auth: { persistSession: false },
      global: {
        fetch: async (input) => {
          requested = new URL(String(input));
          return new Response(JSON.stringify([row("00000000-0000-4000-8000-000000000001")]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    });
    const cursor = {
      updatedAt: "2026-12-20T10:00:00.123456+00:00",
      id: "00000000-0000-4000-8000-000000000002",
      pinned: true,
    };
    const page = await fetchChatPage(client, "account-a", cursor);
    assert.equal(page.chats.length, 1);
    assert.ok(requested);
    const url: URL = requested;
    assert.equal(url.searchParams.get("user_id"), "eq.account-a");
    assert.equal(url.searchParams.get("limit"), "20");
    assert.equal(url.searchParams.get("order"), "fixada.desc,updated_at.desc,id.desc");
    assert.equal(url.searchParams.get("or"), `(${chatCursorFilter(cursor)})`);
  });

  it("combina páginas sem duplicar conversas e mantém isolamento por conta", async () => {
    await withLocalStorage(() => {
      const first = chatPageFromRows([row(crypto.randomUUID())], 2).chats;
      const second = chatPageFromRows([row(crypto.randomUUID()), row(first[0].id)], 2).chats;
      mergeRemoteAiChats("a", first);
      mergeRemoteAiChats("a", second);
      assert.equal(readAiChats("a").length, 2);
      assert.equal(readAiChats("b").length, 0);
    });
  });
});
