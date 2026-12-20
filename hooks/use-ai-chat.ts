"use client";

//* Libraries Imports
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

//* Hooks Imports
import { useAiSettings } from "@/hooks/use-ai-settings";
import { notifyAppDataChanged } from "@/hooks/use-app-data-refresh";

//* Services Imports
import * as api from "@/services/api-service";
import { getAuthenticatedUserId } from "@/services/auth-service";
import { listCustomMcpServers } from "@/services/custom-mcp-service";

//* Types Imports
import type {
  AiMessage,
  AiReasoningEffort,
  AiUsage,
  ChatEntry,
  ToolActivity,
} from "@/lib/ai/types";

//* Utils Imports
import { createInternalMcp, MCP_TOOLS } from "@/lib/ai/mcp";
import { connectCustomMcpServers } from "@/lib/ai/custom-mcp-client";
import { isJsonObject } from "@/lib/ai/custom-mcp-config";
import { HttpError } from "@/lib/http";
import { parseChatVisual, VISUAL_TOOLS } from "@/lib/ai/visuals";
import { runAiTurn } from "@/lib/ai/agent";
import {
  deleteAiChat,
  newAiChat,
  parseSavedAiChats,
  readAiChats,
  restoredChatContext,
  restoreChatEntries,
  saveAiChat,
  setAiChatPinned,
  savedAiChatsSnapshot,
  subscribeAiChats,
} from "@/lib/ai/chat-store";
import { deleteRemoteChat, pushRemoteChat, setRemoteChatPinned } from "@/lib/ai/remote-store";
import { createDiagnosticLogger } from "@/lib/browser-logs";
import { modelAcceptsImages } from "@/lib/ai/models";
import { MAX_CHAT_IMAGES } from "@/lib/ai/images";
import { addAiUsage } from "@/lib/ai/usage";
import { withCurrentTime } from "@/lib/ai/request-context";
import { documentsPrompt, MAX_CHAT_DOCUMENTS, MAX_DOCUMENT_TEXT } from "@/lib/ai/documents";
import type { ChatDocument } from "@/lib/ai/documents";

export function useAiChat() {
  const { userId, settings } = useAiSettings();
  const [initialChat] = useState(() => (userId ? readAiChats(userId)[0] : null) ?? newAiChat());
  const [chatId, setChatId] = useState(initialChat.id);
  const [createdAt, setCreatedAt] = useState(initialChat.createdAt);
  const [entries, setEntries] = useState<ChatEntry[]>(() =>
    restoreChatEntries(initialChat.entries),
  );
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const initialHistory = useMemo(() => restoredChatContext(initialChat.entries), [initialChat]);
  const history = useRef<AiMessage[]>(initialHistory);
  const documentIds = useRef(new Set<string>());
  const sessionHistories = useRef(
    new Map<string, { messages: AiMessage[]; signature: string; documentIds: Set<string> }>(),
  );
  const subscribe = useCallback(
    (listener: () => void) => (userId ? subscribeAiChats(userId, listener) : () => {}),
    [userId],
  );
  const snapshot = useCallback(() => (userId ? savedAiChatsSnapshot(userId) : ""), [userId]);
  const serializedChats = useSyncExternalStore(subscribe, snapshot, () => "");
  const savedChats = useMemo(() => parseSavedAiChats(serializedChats), [serializedChats]);
  const controller = useRef<AbortController | null>(null);
  const pendingSync = useRef(new Map<string, Promise<void>>());
  const deleting = useRef(new Set<string>());
  const pinning = useRef(new Set<string>());
  const mounted = useRef(true);
  const configuration = useRef(`${settings.provider}:${settings.model}`);
  const dispatch = useMemo(
    () =>
      userId
        ? createInternalMcp({
            api,
            userId,
            getUserId: getAuthenticatedUserId,
            onChanged: notifyAppDataChanged,
          })
        : null,
    [userId],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  useEffect(
    () => () => controller.current?.abort(),
    [settings.provider, settings.model, settings.token],
  );

  useEffect(() => {
    if (!userId || !entries.length) return;
    try {
      saveAiChat(userId, {
        id: chatId,
        createdAt,
        updatedAt: new Date().toISOString(),
        title:
          entries.find((entry) => entry.role === "user" && entry.content)?.content.slice(0, 80) ??
          "Conversa",
        entries,
      });
      // Feedback de uma escrita no armazenamento externo.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStorageError(null);
    } catch {
      setStorageError(
        "Não foi possível salvar o histórico neste navegador. A conversa está apenas na memória desta aba.",
      );
    }
  }, [entries, userId, chatId, createdAt]);

  // Envia a conversa (já com segredos removidos) para a conta; o debounce evita uma escrita por trecho
  // de texto durante a resposta.
  useEffect(() => {
    if (!userId || !entries.length) return;
    const timer = setTimeout(() => {
      const saved = readAiChats(userId).find((chat) => chat.id === chatId);
      if (saved && !deleting.current.has(chatId) && !pinning.current.has(chatId)) {
        const previous = pendingSync.current.get(chatId) ?? Promise.resolve();
        const pending = previous
          .catch(() => {})
          .then(() => {
            if (!deleting.current.has(chatId) && !pinning.current.has(chatId))
              return pushRemoteChat(
                userId,
                readAiChats(userId).find((chat) => chat.id === chatId) ?? saved,
              );
          })
          .catch((error) => {
            console.error("Erro ao sincronizar a conversa com a conta:", error);
            if (mounted.current)
              setStorageError(
                "Não foi possível salvar a conversa na conta. Confira a conexão antes de sair.",
              );
          })
          .finally(() => {
            if (pendingSync.current.get(chatId) === pending) pendingSync.current.delete(chatId);
          });
        pendingSync.current.set(chatId, pending);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [entries, userId, chatId]);

  function updateAssistant(id: string, change: Partial<ChatEntry>) {
    if (mounted.current)
      setEntries((current) =>
        current.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)),
      );
  }

  async function send(
    content: string,
    images: string[] = [],
    documents: ChatDocument[] = [],
    reasoningEffort: AiReasoningEffort = "low",
    webSearch = false,
  ) {
    if (
      controller.current ||
      (!content.trim() && !images.length && !documents.length) ||
      !dispatch ||
      !userId
    )
      return false;
    if (!settings.token.trim()) return false;
    if (
      content.trim().length > 12000 ||
      documents.length > MAX_CHAT_DOCUMENTS ||
      documents.reduce((sum, item) => sum + item.text.length, 0) > MAX_DOCUMENT_TEXT
    )
      return false;
    if (
      images.length > MAX_CHAT_IMAGES ||
      (images.length && modelAcceptsImages(settings) === false)
    )
      return false;
    const log = createDiagnosticLogger();
    const signature = `${settings.provider}:${settings.model}`;
    if (configuration.current !== signature) {
      // Históricos assinados e itens de raciocínio não são portáveis entre provedores/modelos.
      // Imagens também saem: o novo modelo pode não aceitá-las.
      history.current = history.current
        .filter((message) => message.role !== "tool" && message.content)
        .map((message) => ({ role: message.role, content: message.content }));
      configuration.current = signature;
    }
    const abort = new AbortController();
    controller.current = abort;
    setIsRunning(true);
    const assistantId = crypto.randomUUID();
    const userEntryId = crypto.randomUUID();
    if (documents.length) documentIds.current.add(userEntryId);
    setEntries((current) => [
      ...current,
      {
        id: userEntryId,
        role: "user",
        content: content.trim(),
        ...(images.length ? { images, imageCount: images.length } : {}),
        ...(documents.length
          ? { documentNames: documents.map((item) => item.name), documentsAvailable: true }
          : {}),
      },
      { id: assistantId, role: "assistant", content: "", activities: [] },
    ]);
    history.current.push({
      role: "user",
      content: withCurrentTime(
        `${content.trim() || (documents.length ? "Analise os documentos anexados." : "")}${documentsPrompt(documents)}`,
      ),
      ...(images.length ? { images } : {}),
    });
    let lastText = "";
    const usageState: { total: AiUsage | null; missing: boolean } = { total: null, missing: false };
    let custom: Awaited<ReturnType<typeof connectCustomMcpServers>> | undefined;
    try {
      try {
        const servers = await listCustomMcpServers(userId);
        abort.signal.throwIfAborted();
        if ((await getAuthenticatedUserId()) !== userId) throw new Error("Sua conta mudou.");
        custom = await connectCustomMcpServers(servers, abort.signal);
        if (custom.failures && !abort.signal.aborted)
          log({
            level: "warn",
            source: "ai.tool",
            message: `Falha ao conectar a ${custom.failures} servidor(es) MCP personalizado(s).`,
          });
      } catch (error) {
        if (abort.signal.aborted) throw error;
        if (!(error instanceof HttpError && error.code === "PGRST205"))
          log({
            level: "warn",
            source: "ai.tool",
            message: "Não foi possível carregar os MCPs personalizados.",
          });
      }
      await runAiTurn({
        settings: { ...settings, reasoningEffort, promptCacheKey: chatId, webSearch },
        messages: history.current,
        tools: [...MCP_TOOLS, ...VISUAL_TOOLS, ...(custom?.tools ?? [])],
        dispatch: async (request) => {
          if (
            isJsonObject(request) &&
            request.method === "tools/call" &&
            isJsonObject(request.params)
          ) {
            const { name, arguments: args } = request.params;
            if (name === "render_chart" || name === "render_table") {
              const visual = parseChatVisual(name, args);
              if (visual && mounted.current && !abort.signal.aborted) {
                setEntries((current) =>
                  current.map((entry) =>
                    entry.id === assistantId
                      ? { ...entry, visuals: [...(entry.visuals ?? []), visual] }
                      : entry,
                  ),
                );
              }
              return {
                jsonrpc: "2.0",
                id: request.id,
                result: {
                  isError: !visual,
                  content: [
                    {
                      type: "text",
                      text: visual
                        ? "Visualização exibida no chat."
                        : "Dados inválidos para a visualização. Confira o formato e tente novamente.",
                    },
                  ],
                },
              };
            }
            if (typeof name === "string" && isJsonObject(args)) {
              const call = custom?.call(name, args);
              if (call) return { jsonrpc: "2.0", id: request.id, result: await call };
            }
          }
          return dispatch(request);
        },
        signal: abort.signal,
        assertSession: async () => {
          if ((await getAuthenticatedUserId()) !== userId)
            throw new Error("Sua conta mudou. Abra uma nova conversa.");
        },
        onSources: (sources) => {
          if (mounted.current)
            setEntries((current) =>
              current.map((entry) =>
                entry.id === assistantId
                  ? {
                      ...entry,
                      sources: [
                        ...new Map(
                          [...(entry.sources ?? []), ...sources].map((source) => [
                            source.url,
                            source,
                          ]),
                        ).values(),
                      ].slice(0, 20),
                    }
                  : entry,
              ),
            );
        },
        onContextTrimmed: () => updateAssistant(assistantId, { contextTrimmed: true }),
        onUsage: (usage) => {
          if (!usage) {
            usageState.missing = true;
            if (usageState.total) usageState.total = { ...usageState.total, partial: true };
          } else {
            usageState.total = addAiUsage(usageState.total, usage);
            if (usageState.missing) usageState.total.partial = true;
          }
          if (usageState.total) updateAssistant(assistantId, { usage: usageState.total });
        },
        onText: (text) => {
          lastText = text;
          updateAssistant(assistantId, { content: text });
        },
        onActivity: (activity: ToolActivity) => {
          if (!mounted.current) return;
          if (activity.status !== "running")
            log({
              level: activity.status === "error" ? "error" : "info",
              source: "ai.tool",
              message: `${activity.name}: ${activity.status}`,
              details: activity.detail,
            });
          setEntries((current) =>
            current.map((entry) => {
              if (entry.id !== assistantId) return entry;
              const activities = [...(entry.activities ?? [])];
              const index = activities.findIndex((item) => item.id === activity.id);
              if (index === -1) activities.push(activity);
              else activities[index] = activity;
              return { ...entry, activities };
            }),
          );
        },
      });
    } catch (error) {
      log({
        level: "error",
        source: "ai.chat",
        message: abort.signal.aborted ? "Conversa interrompida" : "Falha ao executar conversa",
        details: error,
      });
      const message = abort.signal.aborted
        ? "Execução interrompida. As ações já concluídas continuam salvas."
        : error instanceof Error && error.name === "TimeoutError"
          ? "O provedor demorou demais para responder. Confira as ações realizadas antes de tentar novamente."
          : error instanceof TypeError
            ? "Ocorreu um erro interno ao processar a conversa. Abra os logs do navegador para ver a origem; isso não confirma uma falha de conexão."
            : error instanceof Error
              ? error.message
              : "Não foi possível concluir a mensagem.";
      updateAssistant(assistantId, {
        content: [lastText, message].filter(Boolean).join("\n\n"),
        error: !abort.signal.aborted,
        ...(usageState.total ? { usage: { ...usageState.total, partial: true } } : {}),
      });
    } finally {
      custom?.close();
      if (controller.current === abort) controller.current = null;
      if (mounted.current) setIsRunning(false);
    }
    return true;
  }

  async function deleteConversation(id: string) {
    if (controller.current || !userId || pinning.current.has(id)) return;
    deleting.current.add(id);
    try {
      await pendingSync.current.get(id);
      await deleteRemoteChat(userId, id);
      deleteAiChat(userId, id);
      if (id === chatId) newConversation();
      sessionHistories.current.delete(id);
      setStorageError(null);
    } catch {
      setStorageError("Não foi possível excluir a conversa da conta.");
    } finally {
      deleting.current.delete(id);
    }
  }

  function clearConversation() {
    void deleteConversation(chatId);
  }

  async function togglePinned(id: string) {
    if (!userId || controller.current || deleting.current.has(id) || pinning.current.has(id))
      return;
    const chat = readAiChats(userId).find((item) => item.id === id);
    if (!chat) return;
    pinning.current.add(id);
    try {
      await pendingSync.current.get(id);
      await pushRemoteChat(userId, readAiChats(userId).find((item) => item.id === id) ?? chat);
      await setRemoteChatPinned(userId, id, !chat.pinned);
      setAiChatPinned(userId, id, !chat.pinned);
      setStorageError(null);
    } catch {
      setStorageError("Não foi possível atualizar a fixação da conversa.");
    } finally {
      pinning.current.delete(id);
    }
  }

  function rememberConversation() {
    sessionHistories.current.set(chatId, {
      messages: history.current,
      signature: configuration.current,
      documentIds: new Set(documentIds.current),
    });
  }

  function newConversation() {
    if (controller.current) return;
    rememberConversation();
    const chat = newAiChat();
    setChatId(chat.id);
    setCreatedAt(chat.createdAt);
    setEntries([]);
    setStorageError(null);
    history.current = [];
    documentIds.current = new Set();
    configuration.current = `${settings.provider}:${settings.model}`;
  }

  function openConversation(id: string) {
    if (controller.current) return;
    const chat = savedChats.find((current) => current.id === id);
    if (!chat || id === chatId) return;
    rememberConversation();
    const cached = sessionHistories.current.get(id);
    documentIds.current = new Set(cached?.documentIds ?? []);
    setChatId(chat.id);
    setCreatedAt(chat.createdAt);
    setEntries(
      restoreChatEntries(chat.entries).map((entry) =>
        entry.documentNames?.length
          ? { ...entry, documentsAvailable: documentIds.current.has(entry.id) }
          : entry,
      ),
    );
    setStorageError(null);
    history.current = cached?.messages ?? restoredChatContext(chat.entries);
    configuration.current = cached?.signature ?? `${settings.provider}:${settings.model}`;
  }

  return {
    entries,
    isRunning,
    send,
    stop: () => controller.current?.abort(),
    clearConversation,
    deleteConversation,
    togglePinned,
    newConversation,
    openConversation,
    savedChats,
    chatId,
    storageError,
  };
}
