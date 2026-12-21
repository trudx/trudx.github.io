//* Types Imports
import type { ChatVisual } from "./visuals.ts";

export type AiProviderId = "openrouter" | "openai" | "gemini" | "deepseek" | "venice";

export type AiSettings = {
  provider: AiProviderId;
  model: string;
  /** Token do provedor ativo; o mesmo valor de `tokens[provider]`. */
  token: string;
  /** Tokens salvos por provedor, para trocar de provedor sem colar a chave de novo. */
  tokens: Partial<Record<AiProviderId, string>>;
  reasoningEffort?: AiReasoningEffort;
  /** Identificador aleatório da conversa para afinidade de cache do provedor. */
  promptCacheKey?: string;
  webSearch?: boolean;
  /** Limite de tokens por turno; zero desativa o limite. Preferência deste navegador. */
  turnTokenLimit?: number;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  [key: string]: unknown;
};

export type AiMessage = {
  role: "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  /** Imagens da mensagem do usuário como data URL; não são salvas no histórico. */
  images?: string[];
  [key: string]: unknown;
};

export type McpTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint: boolean; destructiveHint?: boolean };
};

export type ToolActivity = {
  id: string;
  name: string;
  status: "running" | "success" | "error";
  detail?: string;
};

export type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  content: string;
  activities?: ToolActivity[];
  visuals?: ChatVisual[];
  error?: boolean;
  /** Só existe na sessão atual; o histórico salvo guarda apenas `imageCount`. */
  images?: string[];
  imageCount?: number;
  /** Nomes dos documentos; o conteúdo não é salvo na conta. */
  documentNames?: string[];
  /** Só existe na memória enquanto o conteúdo do documento está disponível. */
  documentsAvailable?: boolean;
  usage?: AiUsage;
  contextTrimmed?: boolean;
  sources?: import("./web-search.ts").WebSource[];
};

export type AiUsage = {
  input: number;
  output: number;
  cached?: number;
  reasoning?: number;
  partial?: boolean;
};
export type AiReasoningEffort = "low" | "high" | "max";
