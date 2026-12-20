"use client";

//* Components Imports
import Button from "@/components/ui/button";
import DropdownMenu from "@/components/ui/dropdown-menu";

//* Libraries Imports
import { MoreHorizontal, Pin, PinOff, Trash2 } from "lucide-react";

//* Types Imports
import type { SavedAiChat } from "@/lib/ai/chat-store";

type AiHistoryItemProps = {
  chat: SavedAiChat;
  active: boolean;
  disabled: boolean;
  onOpen: () => void;
  onTogglePinned: () => void;
  onDelete: () => void;
};

export function AiHistoryItem({
  chat,
  active,
  disabled,
  onOpen,
  onTogglePinned,
  onDelete,
}: AiHistoryItemProps) {
  return (
    <div className={`flex min-w-0 items-center rounded-md ${active ? "bg-accent" : ""}`}>
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled}
        className="min-w-0 flex-1 justify-start"
        aria-current={active ? "true" : undefined}
        title={chat.title}
        onClick={onOpen}
      >
        {chat.pinned && <Pin className="size-3 shrink-0" aria-label="Fixada" />}
        <span className="truncate">{chat.title}</span>
      </Button>
      <DropdownMenu.DropdownMenuRoot>
        <DropdownMenu.DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label={`Ações de ${chat.title}`}
            />
          }
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenu.DropdownMenuTrigger>
        <DropdownMenu.DropdownMenuContent align="end">
          <DropdownMenu.DropdownMenuItem onClick={onTogglePinned}>
            {chat.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
            {chat.pinned ? "Desafixar conversa" : "Fixar conversa"}
          </DropdownMenu.DropdownMenuItem>
          <DropdownMenu.DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 className="size-4" /> Apagar conversa
          </DropdownMenu.DropdownMenuItem>
        </DropdownMenu.DropdownMenuContent>
      </DropdownMenu.DropdownMenuRoot>
    </div>
  );
}
