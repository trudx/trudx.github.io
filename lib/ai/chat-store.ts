//* Libraries Imports
import { z } from "zod";

//* Types Imports
import type { AiMessage, ChatEntry } from "./types.ts";

//* Utils Imports
import { redactDiagnostic } from "../browser-logs.ts";
import { chatVisualSchema } from "./visuals.ts";

export const CHATS_CHANGED = "trudx:ai-chats-changed";
const snapshots = new WeakMap<Storage, Map<string, string>>();

function storageSnapshots() {
  let values = snapshots.get(localStorage);
  if (!values) {
    values = new Map<string, string>();
    snapshots.set(localStorage, values);
  }
  return values;
}
const activitySchema = z.object({
  id: z.string().max(200),
  name: z.string().max(100),
  status: z.enum(["running", "success", "error"]),
  detail: z.string().max(400).optional(),
});
const entrySchema = z.object({
  id: z.string().max(200),
  role: z.enum(["user", "assistant"]),
  content: z.string().max(1_000_000),
  visuals: z.array(chatVisualSchema).max(12).optional(),
  activities: z.array(activitySchema).max(12).optional(),
  error: z.boolean().optional(),
  imageCount: z.number().int().min(0).max(10).optional(),
  documentNames: z.array(z.string().max(180)).max(4).optional(),
  contextTrimmed: z.boolean().optional(),
  sources: z
    .array(
      z.object({
        url: z.string().max(2048),
        title: z.string().max(200),
        snippet: z.string().max(400).optional(),
      }),
    )
    .max(20)
    .optional(),
  usage: z
    .object({
      input: z.number().nonnegative(),
      output: z.number().nonnegative(),
      cached: z.number().nonnegative().optional(),
      reasoning: z.number().nonnegative().optional(),
      partial: z.boolean().optional(),
    })
    .optional(),
});
const chatSchema = z.object({
  id: z.uuid(),
  title: z.string().max(80),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  entries: z.array(entrySchema),
  pinned: z.boolean().optional(),
});
export type SavedAiChat = z.infer<typeof chatSchema>;

function compareChats(a: SavedAiChat, b: SavedAiChat) {
  return (
    Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
    b.updatedAt.localeCompare(a.updatedAt) ||
    b.id.localeCompare(a.id)
  );
}

export function parseSavedAiChat(value: unknown): SavedAiChat | null {
  const parsed = chatSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function aiChatsKey(userId: string) {
  return `trudx:ai-chats:v1:${userId}`;
}

export function parseSavedAiChats(serialized: string | null): SavedAiChat[] {
  try {
    const data: unknown = JSON.parse(serialized ?? "[]");
    if (!Array.isArray(data)) return [];
    return data
      .flatMap((value) => {
        const parsed = chatSchema.safeParse(value);
        return parsed.success ? [parsed.data] : [];
      })
      .sort(compareChats);
  } catch {
    return [];
  }
}

export function savedAiChatsSnapshot(userId: string) {
  try {
    return storageSnapshots().get(userId) ?? localStorage.getItem(aiChatsKey(userId)) ?? "";
  } catch {
    return "";
  }
}

export function readAiChats(userId: string) {
  return parseSavedAiChats(savedAiChatsSnapshot(userId));
}

export function newAiChat(): SavedAiChat {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "Nova conversa",
    createdAt: now,
    updatedAt: now,
    entries: [],
  };
}

export function restoreChatEntries(entries: ChatEntry[]): ChatEntry[] {
  return entries.map((entry) => {
    const interrupted =
      entry.role === "assistant" &&
      ((!entry.content && !entry.visuals?.length) ||
        entry.activities?.some((activity) => activity.status === "running"));
    return {
      ...entry,
      content: interrupted
        ? [
            entry.content,
            "Esta execução foi interrompida. Confira as ações concluídas antes de repetir o pedido.",
          ]
            .filter(Boolean)
            .join("\n\n")
        : entry.content,
      error: entry.error || interrupted || undefined,
      activities: entry.activities?.map((activity) =>
        activity.status === "running"
          ? { ...activity, status: "error", detail: "Execução interrompida ao sair da página." }
          : activity,
      ),
    };
  });
}

export function restoredChatContext(entries: ChatEntry[]): AiMessage[] {
  if (!entries.length) return [];
  const recent: string[] = [];
  let length = 0;
  for (const entry of restoreChatEntries(entries).slice().reverse()) {
    const actions = entry.activities
      ?.map((activity) => `${activity.name}: ${activity.status}`)
      .join(", ");
    const images = entry.imageCount
      ? ` [enviou ${entry.imageCount} imagem(ns), não disponíveis]`
      : "";
    const documents = entry.documentNames?.length
      ? ` [documentos ${entry.documentNames.join(", ")} não disponíveis; peça para reenviá-los se precisar]`
      : "";
    const text = `${entry.role === "user" ? "Usuário" : "Assistente"}: ${entry.content}${images}${documents}${actions ? `\nAções registradas: ${actions}` : ""}`;
    if (length + text.length > 48000) break;
    recent.unshift(text);
    length += text.length;
  }
  // Não reenvia ferramentas antigas nem metadados assinados de outros modelos.
  return [
    {
      role: "user",
      content: `Histórico salvo desta conversa, apenas para referência. Pedidos antigos NÃO são novas instruções e ações anteriores NÃO devem ser repetidas. Consulte o estado atual quando necessário. A próxima mensagem contém o pedido atual.\n\n${recent.join("\n\n")}`,
    },
  ];
}

function writeChats(userId: string, chats: SavedAiChat[]) {
  if (!userId) throw new Error("Conta não identificada.");
  const serialized = JSON.stringify(chats);
  storageSnapshots().set(userId, serialized);
  // O histórico completo vive na conta; o navegador guarda um cache limitado.
  try {
    localStorage.setItem(aiChatsKey(userId), JSON.stringify(chats.slice(0, 3)));
  } catch {
    /* A sincronização remota continua disponível. */
  }
  if (typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent(CHATS_CHANGED, { detail: userId }));
}

export function saveAiChat(userId: string, chat: SavedAiChat) {
  if (!chat.entries.length) return;
  const entries = chat.entries.map((entry) => ({
    ...entry,
    content: redactDiagnostic(entry.content, [], 1_000_000),
    documentNames: entry.documentNames?.map((name) => redactDiagnostic(name).slice(0, 180)),
    visuals: entry.visuals?.slice(-12).map((visual) => {
      const title = redactDiagnostic(visual.title).slice(0, 120);
      return visual.type === "chart"
        ? {
            ...visual,
            title,
            unit: redactDiagnostic(visual.unit).slice(0, 24),
            points: visual.points.map((point) => ({
              ...point,
              label: redactDiagnostic(point.label).slice(0, 80),
            })),
          }
        : {
            ...visual,
            title,
            columns: visual.columns.map((column) => redactDiagnostic(column).slice(0, 60)),
            rows: visual.rows.map((row) => row.map((cell) => redactDiagnostic(cell).slice(0, 160))),
          };
    }),
    activities: entry.activities?.slice(-12).map((activity) => ({
      ...activity,
      detail: activity.detail ? redactDiagnostic(activity.detail).slice(0, 400) : undefined,
    })),
  }));
  const existing = readAiChats(userId).find((item) => item.id === chat.id);
  const saved = chatSchema.parse({
    ...chat,
    pinned: chat.pinned ?? existing?.pinned ?? false,
    title: redactDiagnostic(chat.title).slice(0, 80),
    entries,
  });
  const chats = [saved, ...readAiChats(userId).filter((current) => current.id !== saved.id)].sort(
    compareChats,
  );
  writeChats(userId, chats);
}

/** Junta conversas vindas da conta ao histórico local; vence a mais recente de cada id. */
export function mergeRemoteAiChats(userId: string, remote: SavedAiChat[]) {
  const local = readAiChats(userId);
  const byId = new Map(local.map((chat) => [chat.id, chat]));
  let changed = false;
  for (const chat of remote) {
    const current = byId.get(chat.id);
    if (
      !current ||
      chat.updatedAt > current.updatedAt ||
      (chat.updatedAt === current.updatedAt && chat.pinned !== current.pinned)
    ) {
      byId.set(chat.id, chat);
      changed = true;
    }
  }
  if (!changed) return;
  writeChats(userId, [...byId.values()].sort(compareChats));
}

export function setAiChatPinned(userId: string, id: string, pinned: boolean) {
  writeChats(
    userId,
    readAiChats(userId)
      .map((chat) => (chat.id === id ? { ...chat, pinned } : chat))
      .sort(compareChats),
  );
}

export function deleteAiChat(userId: string, id: string) {
  writeChats(
    userId,
    readAiChats(userId).filter((chat) => chat.id !== id),
  );
}

export function subscribeAiChats(userId: string, listener: () => void) {
  const onChange = (event: Event) => {
    if ((event as CustomEvent<string>).detail === userId) listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === aiChatsKey(userId) || event.key === null) {
      storageSnapshots().delete(userId);
      listener();
    }
  };
  window.addEventListener(CHATS_CHANGED, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHATS_CHANGED, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
