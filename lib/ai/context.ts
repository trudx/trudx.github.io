"use client";

//* Libraries Imports
import { createContext } from "react";

//* Types Imports
import type { AiSettings } from "./types";

export const AiContext = createContext<{
  userId: string | null;
  settings: AiSettings;
  isLoading: boolean;
  saveSettings: (settings: AiSettings) => Promise<void>;
  clearSettings: () => Promise<void>;
  chatHistory: {
    hasMore: boolean;
    isLoading: boolean;
    error: string | null;
    loadMore: () => Promise<void>;
  };
} | null>(null);
