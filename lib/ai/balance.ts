//* Types Imports
import type { AiProviderId } from "./types.ts";

const endpoints: Partial<Record<AiProviderId, string>> = {
  venice: "https://api.venice.ai/api/v1/api_keys/rate_limits",
  openrouter: "https://openrouter.ai/api/v1/credits",
  deepseek: "https://api.deepseek.com/user/balance",
};

export const balanceLinks: Record<AiProviderId, string> = {
  venice: "https://venice.ai/settings/api",
  openrouter: "https://openrouter.ai/settings/credits",
  deepseek: "https://platform.deepseek.com/usage",
  openai: "https://platform.openai.com/settings/organization/billing/overview",
  gemini: "https://aistudio.google.com/billing",
};

type Balance = { label: string; value: string };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function fetchAiBalance(
  provider: AiProviderId,
  token: string,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Balance[] | null> {
  const endpoint = endpoints[provider];
  if (!endpoint) return null;
  const response = await fetcher(endpoint, {
    headers: { Authorization: `Bearer ${token.trim()}` },
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok)
    throw new Error(
      response.status === 401 || response.status === 403
        ? "A chave não tem acesso ao saldo."
        : "Não foi possível consultar o saldo.",
    );
  const value = record(await response.json());
  const data = record(value.data);
  const format = (n: number) =>
    new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 }).format(n);
  if (provider === "venice") {
    const balances = record(data.balances);
    return Object.entries(balances)
      .filter(([, amount]) => typeof amount === "number" && Number.isFinite(amount))
      .map(([label, amount]) => ({ label, value: format(amount as number) }));
  }
  if (provider === "openrouter") {
    if (typeof data.total_credits !== "number" || typeof data.total_usage !== "number")
      throw new Error("O provedor retornou um saldo inválido.");
    return [{ label: "USD", value: format(data.total_credits - data.total_usage) }];
  }
  if (!Array.isArray(value.balance_infos))
    throw new Error("O provedor retornou um saldo inválido.");
  return value.balance_infos.flatMap((item): Balance[] => {
    const balance = record(item);
    const amount = typeof balance.total_balance === "string" ? Number(balance.total_balance) : NaN;
    return typeof balance.currency === "string" && Number.isFinite(amount)
      ? [{ label: balance.currency, value: format(amount) }]
      : [];
  });
}
