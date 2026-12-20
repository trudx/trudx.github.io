//* Services Imports
import { supabase } from "@/hooks/supabase";

//* Types Imports
import type { AiSettings } from "./types";
import type { SavedAiChat } from "./chat-store";
import type { ChatCursor } from "./chat-pagination";

//* Utils Imports
import { parseAiSettings } from "./models";
import { fetchChatPage } from "./chat-pagination";

const SETTINGS_TABLE = "ai_configuracoes";
const CHATS_TABLE = "ai_conversas";

// Banco sem `ia-tokens-por-provedor.sql`: a coluna `tokens` não existe (42703 no select, PGRST204 no upsert).
function missingTokensColumn(error: { code?: string } | null) {
  return error?.code === "42703" || error?.code === "PGRST204";
}

/** Configuração da IA salva na conta, ou null quando ainda não existe. */
export async function fetchRemoteAiSettings(userId: string): Promise<AiSettings | null> {
  let { data, error } = await supabase
    .from(SETTINGS_TABLE)
    .select("provider,model,token,tokens")
    .eq("user_id", userId)
    .maybeSingle();
  if (missingTokensColumn(error))
    ({ data, error } = await supabase
      .from(SETTINGS_TABLE)
      .select("provider,model,token")
      .eq("user_id", userId)
      .maybeSingle());
  if (error) throw error;
  if (!data?.token) return null;
  return parseAiSettings(data);
}

export async function pushRemoteAiSettings(userId: string, settings: AiSettings) {
  const row = {
    user_id: userId,
    provider: settings.provider,
    model: settings.model.trim(),
    token: settings.token.trim(),
    updated_at: new Date().toISOString(),
  };
  let { error } = await supabase.from(SETTINGS_TABLE).upsert({ ...row, tokens: settings.tokens });
  if (missingTokensColumn(error)) ({ error } = await supabase.from(SETTINGS_TABLE).upsert(row));
  if (error) throw error;
}

export async function deleteRemoteAiSettings(userId: string) {
  const { error } = await supabase.from(SETTINGS_TABLE).delete().eq("user_id", userId);
  if (error) throw error;
}

export async function fetchRemoteChats(userId: string, cursor: ChatCursor | null = null) {
  return fetchChatPage(supabase, userId, cursor);
}

export async function pushRemoteChat(userId: string, chat: SavedAiChat) {
  const { error } = await supabase.from(CHATS_TABLE).upsert({
    id: chat.id,
    user_id: userId,
    titulo: chat.title,
    fixada: chat.pinned ?? false,
    entradas: chat.entries,
    created_at: chat.createdAt,
    updated_at: chat.updatedAt,
  });
  if (error) throw error;
}

export async function deleteRemoteChat(userId: string, id: string) {
  const { error } = await supabase.from(CHATS_TABLE).delete().eq("user_id", userId).eq("id", id);
  if (error) throw error;
}

export async function setRemoteChatPinned(userId: string, id: string, pinned: boolean) {
  const { data, error } = await supabase
    .from(CHATS_TABLE)
    .update({ fixada: pinned })
    .eq("user_id", userId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Conversa não encontrada.");
}
