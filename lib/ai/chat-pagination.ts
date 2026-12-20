//* Types Imports
import type { SavedAiChat } from "./chat-store.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

//* Utils Imports
import { parseSavedAiChat } from "./chat-store.ts";

export type ChatCursor = { updatedAt: string; id: string; pinned: boolean };
export type ChatRow = {
  id: string;
  titulo: string;
  fixada: boolean;
  entradas: unknown;
  created_at: string;
  updated_at: string;
};

export function chatCursorFilter(cursor: ChatCursor) {
  const within = `and(fixada.eq.${cursor.pinned},updated_at.lt.${cursor.updatedAt}),and(fixada.eq.${cursor.pinned},updated_at.eq.${cursor.updatedAt},id.lt.${cursor.id})`;
  return cursor.pinned ? `fixada.eq.false,${within}` : within;
}

export function chatPageFromRows(
  rows: ChatRow[],
  pageSize: number,
): {
  chats: SavedAiChat[];
  nextCursor: ChatCursor | null;
} {
  const chats = rows.flatMap((row) => {
    const chat = parseSavedAiChat({
      id: row.id,
      title: row.titulo,
      pinned: row.fixada ?? false,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      entries: row.entradas,
    });
    return chat ? [chat] : [];
  });
  const last = rows.at(-1);
  return {
    chats,
    nextCursor:
      rows.length === pageSize && last
        ? { updatedAt: last.updated_at, id: last.id, pinned: last.fixada ?? false }
        : null,
  };
}

export async function fetchChatPage(
  client: SupabaseClient,
  userId: string,
  cursor: ChatCursor | null = null,
) {
  const pageSize = 20;
  let query = client
    .from("ai_conversas")
    .select("id,titulo,fixada,entradas,created_at,updated_at")
    .eq("user_id", userId)
    .order("fixada", { ascending: false })
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize);
  if (cursor) query = query.or(chatCursorFilter(cursor));
  const { data, error } = await query;
  if (error) throw error;
  return chatPageFromRows((data ?? []) as ChatRow[], pageSize);
}
