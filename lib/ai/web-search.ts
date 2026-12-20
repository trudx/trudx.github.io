import type { AiProviderId } from "./types.ts";

export type WebSource = { url: string; title: string; snippet?: string };

export function supportsWebSearch(provider: AiProviderId) {
  return provider === "venice" || provider === "openai" || provider === "openrouter";
}

/** Apenas metadados que o provedor identifica como citações/resultados; não visita URLs. */
export function extractWebSources(value: unknown): WebSource[] {
  const result: WebSource[] = [];
  const seen = new Set<string>();
  function visit(item: unknown, depth: number, sourceContext = false) {
    if (depth > 12 || result.length >= 20 || !item || typeof item !== "object") return;
    if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1, sourceContext);
      return;
    }
    const obj = item as Record<string, unknown>;
    const isSource = sourceContext || obj.type === "url_citation";
    if (isSource && typeof obj.url === "string") {
      try {
        const parsed = new URL(obj.url);
        if (
          (parsed.protocol === "https:" || parsed.protocol === "http:") &&
          !parsed.username &&
          !parsed.password &&
          !seen.has(parsed.href)
        ) {
          seen.add(parsed.href);
          const title = typeof obj.title === "string" ? obj.title.slice(0, 200) : parsed.hostname;
          const snippet =
            typeof obj.snippet === "string"
              ? obj.snippet
              : typeof obj.content === "string"
                ? obj.content
                : undefined;
          result.push({
            url: parsed.href.slice(0, 2048),
            title,
            ...(snippet ? { snippet: snippet.slice(0, 400) } : {}),
          });
        }
      } catch {
        /* URL inválida */
      }
    }
    for (const [key, child] of Object.entries(obj)) {
      const nested =
        isSource ||
        [
          "annotations",
          "url_citation",
          "web_search_citations",
          "search_results",
          "sources",
        ].includes(key);
      if (typeof child === "object") visit(child, depth + 1, nested);
    }
  }
  visit(value, 0);
  return result;
}
