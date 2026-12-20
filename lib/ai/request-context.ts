//* Types Imports
import type { AiMessage } from "./types.ts";

const MAX_HISTORY_CHARS = 120_000;

/** Mantém cada turno completo, inclusive todas as chamadas e resultados de ferramentas. */
export function requestContext(messages: AiMessage[]) {
  const starts: number[] = [];
  messages.forEach((message, index) => {
    if (message.role === "user") starts.push(index);
  });
  if (!starts.length) return { messages: messages.slice(), trimmed: false };
  let start = starts[starts.length - 1];
  let size = JSON.stringify(messages.slice(start)).length;
  for (let index = starts.length - 2; index >= 0; index--) {
    const previous = starts[index];
    const length = JSON.stringify(messages.slice(previous, start)).length;
    if (size + length > MAX_HISTORY_CHARS) break;
    size += length;
    start = previous;
  }
  const selected = messages.slice(start);
  if (start > 0) {
    const lastUser = selected.findLastIndex((message) => message.role === "user");
    if (lastUser >= 0) {
      const message = selected[lastUser];
      selected[lastUser] = {
        ...message,
        content: `${message.content ?? ""}\n\n[Parte do histórico anterior não foi enviada. Se precisar dela, peça os detalhes ou os anexos novamente.]`,
      };
    }
  }
  return { messages: selected, trimmed: start > 0 };
}

export function withCurrentTime(content: string, now = new Date()) {
  const date = now.toLocaleString("pt-BR");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${content}\n\n[Data e hora local: ${date}. Fuso: ${zone}.]`;
}
