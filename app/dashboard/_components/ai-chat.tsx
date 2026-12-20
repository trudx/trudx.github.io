"use client";

//* Components Imports
import { AiChatPanel } from "./ai-chat-panel";

//* Libraries Imports
import { usePathname } from "next/navigation";

//* Hooks Imports
import { useAiSettings } from "@/hooks/use-ai-settings";

//* Types Imports
import type { ReactNode } from "react";

export function AiChat({ children }: { children: ReactNode }) {
  const expanded = usePathname().replace(/\/$/, "") === "/dashboard/assistant";
  const { userId, isLoading } = useAiSettings();
  return (
    <main
      className={
        expanded
          ? "min-h-0 min-w-0 flex-1 overflow-hidden px-2 pt-1 sm:px-5 lg:pt-0"
          : "min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
      }
    >
      {children}
      {isLoading && expanded && <p role="status">Carregando assistente…</p>}
      {!isLoading && userId && <AiChatPanel key={userId} expanded={expanded} />}
    </main>
  );
}
