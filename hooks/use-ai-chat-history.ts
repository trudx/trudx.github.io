"use client";

//* Libraries Imports
import { useCallback, useEffect, useRef, useState } from "react";

//* Types Imports
import type { ChatCursor } from "@/lib/ai/chat-pagination";

//* Utils Imports
import { mergeRemoteAiChats, readAiChats } from "@/lib/ai/chat-store";
import { fetchRemoteChats, pushRemoteChat } from "@/lib/ai/remote-store";

type HistorySession = {
  userId: string;
  active: boolean;
  loading: boolean;
  cursor: ChatCursor | null;
  hasMore: boolean;
  first: boolean;
};

export function useAiChatHistory(userId: string | null) {
  const [state, setState] = useState({
    hasMore: false,
    isLoading: false,
    error: null as string | null,
  });
  const sessionRef = useRef<HistorySession | null>(null);

  const loadMore = useCallback(async () => {
    const session = sessionRef.current;
    if (
      !userId ||
      !session ||
      session.userId !== userId ||
      !session.active ||
      session.loading ||
      !session.hasMore
    )
      return;
    session.loading = true;
    setState({ hasMore: true, isLoading: true, error: null });
    try {
      const page = await fetchRemoteChats(userId, session.cursor);
      if (!session.active) return;
      if (session.first && !page.chats.length && !page.nextCursor) {
        for (const chat of readAiChats(userId)) {
          if (!session.active) return;
          await pushRemoteChat(userId, chat);
        }
      }
      if (!session.active) return;
      mergeRemoteAiChats(userId, page.chats);
      session.first = false;
      session.cursor = page.nextCursor;
      session.hasMore = Boolean(page.nextCursor);
      setState({ hasMore: session.hasMore, isLoading: false, error: null });
    } catch (error) {
      console.error("Erro ao carregar histórico de conversas:", error);
      if (session.active)
        setState({
          hasMore: true,
          isLoading: false,
          error: "Não foi possível carregar as conversas.",
        });
    } finally {
      session.loading = false;
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const session: HistorySession = {
      userId,
      active: true,
      loading: false,
      cursor: null,
      hasMore: true,
      first: true,
    };
    sessionRef.current = session;
    // A primeira página pertence à sessão autenticada atual.
    void loadMore();
    return () => {
      session.active = false;
    };
  }, [userId, loadMore]);

  return { ...state, loadMore };
}
