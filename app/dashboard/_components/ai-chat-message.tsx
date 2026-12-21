"use client";

//* Components Imports
import { AiChatMarkdown } from "./ai-chat-markdown";
import { AiChatVisual } from "./ai-chat-visual";

//* Libraries Imports
import { Check, CircleAlert, Download, FileText, ImageIcon, Loader2 } from "lucide-react";

//* Types Imports
import type { ChatEntry } from "@/lib/ai/types";

//* Utils Imports
import { chatVisualToMarkdown } from "@/lib/ai/visuals";
import { cn } from "@/lib/utils";

//* Assets / Styles Imports
import motion from "./ai-chat-motion.module.css";

const ACTION_LABELS: Record<string, string> = {
  resources_describe: "Consultando recursos disponíveis",
  records_list: "Consultando registros",
  tasks_upsert_batch: "Processando tarefas em lote",
  record_create: "Criando registro",
  record_update: "Atualizando registro",
  financeiro_bulk_update: "Atualizando vários lançamentos",
  task_flags_bulk_update: "Atualizando flags das tarefas",
  record_delete: "Excluindo registro",
  event_create_with_task: "Criando evento e tarefa",
  financeiro_analyze: "Analisando o financeiro",
  financeiro_balances: "Consultando saldos",
  render_chart: "Gerando gráfico",
  render_table: "Montando tabela",
  timer_control: "Consultando ou ajustando cronômetro",
};

export function AiChatMessage({
  entry,
  pending,
  expanded = false,
}: {
  entry: ChatEntry;
  pending: boolean;
  expanded?: boolean;
}) {
  const user = entry.role === "user";

  function handleDownload() {
    const markdown = [entry.content, ...(entry.visuals ?? []).map(chatVisualToMarkdown)]
      .filter(Boolean)
      .join("\n\n");
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "resposta-trudx.md";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const activities = (
    <ul
      className={cn(
        "space-y-1.5 text-xs text-muted-foreground",
        expanded ? "py-1" : "rounded-lg border bg-muted/40 p-2.5",
      )}
      aria-label="Ações do assistente"
    >
      {entry.activities?.map((activity) => (
        <li key={activity.id} className="space-y-1">
          <div className="flex items-center gap-2">
            {activity.status === "running" ? (
              <Loader2 className="size-3.5 shrink-0 motion-safe:animate-spin" />
            ) : activity.status === "success" ? (
              <Check className="size-3.5 shrink-0" />
            ) : (
              <CircleAlert className="size-3.5 shrink-0 text-destructive" />
            )}
            <span className={activity.status === "error" ? "text-destructive" : ""}>
              {ACTION_LABELS[activity.name] ?? "Executando ação"}
              {activity.status === "success"
                ? " · concluído"
                : activity.status === "error"
                  ? " · falhou"
                  : "..."}
            </span>
          </div>
          {activity.detail && <p className="pl-5 text-destructive">{activity.detail}</p>}
        </li>
      ))}
    </ul>
  );

  return (
    <article
      className={cn(
        "min-w-0",
        expanded &&
          user &&
          "max-w-[88%] self-end rounded-[1.4rem] bg-muted/75 px-4 py-2.5 sm:max-w-[75%]",
        expanded && !user && "group space-y-2.5",
        expanded && user && motion.enter,
        !expanded &&
          (user
            ? "ml-8 rounded-xl bg-primary px-3.5 py-3 text-primary-foreground"
            : "mr-3 space-y-3"),
      )}
    >
      <p
        className={cn(
          "mb-1 text-[0.65rem] font-semibold uppercase tracking-wider",
          expanded ? "sr-only" : user ? "opacity-65" : "text-muted-foreground",
        )}
      >
        {user ? "Você" : "Assistente"}
      </p>
      {Boolean(entry.activities?.length) &&
        (expanded && !pending ? (
          <details className="text-xs text-muted-foreground">
            <summary className="w-fit cursor-pointer rounded py-1 hover:text-foreground">
              Detalhes da execução
            </summary>
            {activities}
          </details>
        ) : (
          activities
        ))}
      {entry.images?.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {entry.images.map((url, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- data URL local, sem otimização do Next.
            <img
              key={index}
              src={url}
              alt={`Imagem ${index + 1} enviada`}
              className="size-20 rounded-md border object-cover"
            />
          ))}
        </div>
      ) : entry.imageCount ? (
        <p className="mb-1 flex items-center gap-1.5 text-xs opacity-75">
          <ImageIcon className="size-3.5" />
          {entry.imageCount === 1 ? "1 imagem enviada" : `${entry.imageCount} imagens enviadas`}
        </p>
      ) : null}
      {entry.documentNames?.map((name, index) => (
        <p key={`${name}-${index}`} className="mb-1 flex items-center gap-1.5 text-xs opacity-75">
          <FileText className="size-3.5" />
          {name}
          {!entry.documentsAvailable && " · anexe novamente para consultar"}
        </p>
      ))}
      {entry.visuals?.map((visual, index) => (
        <div key={index} className={expanded ? motion.enter : undefined}>
          <AiChatVisual visual={visual} openLayout={expanded} />
        </div>
      ))}
      {entry.contextTrimmed && (
        <p className="text-xs text-muted-foreground">
          Parte do histórico antigo não foi enviada para reduzir o consumo.
        </p>
      )}
      {entry.content &&
        (user ? (
          <p className="whitespace-pre-wrap break-words text-sm leading-6">{entry.content}</p>
        ) : (
          <div className={cn(expanded && motion.enter, entry.error && "text-destructive")}>
            <AiChatMarkdown content={entry.content} />
          </div>
        ))}
      {!user && Boolean(entry.sources?.length) && (
        <section aria-label="Fontes" className="space-y-2">
          <p className="text-xs font-semibold">Fontes</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {entry.sources?.map((source) => {
              let url: URL;
              try {
                url = new URL(source.url);
              } catch {
                return null;
              }
              if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
                return null;
              return (
                <a
                  key={url.href}
                  href={url.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 rounded-lg border p-2 text-xs hover:bg-muted"
                >
                  <span className="block truncate text-muted-foreground">{url.hostname}</span>
                  <span className="block break-words font-medium">{source.title}</span>
                  {source.snippet && (
                    <span className="mt-1 block break-words text-muted-foreground">
                      {source.snippet}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </section>
      )}
      {!user && entry.usage && (
        <p
          className="text-xs text-muted-foreground"
          title="Uso informado pelo provedor nas chamadas desta resposta"
        >
          Tokens{entry.usage.partial ? " informados (parcial)" : ""}:{" "}
          {entry.usage.input.toLocaleString("pt-BR")} entrada ·{" "}
          {entry.usage.output.toLocaleString("pt-BR")} saída
          {entry.usage.cached !== undefined
            ? ` · ${entry.usage.cached.toLocaleString("pt-BR")} em cache`
            : ""}
          {entry.usage.reasoning !== undefined
            ? ` · ${entry.usage.reasoning.toLocaleString("pt-BR")} raciocínio`
            : ""}
        </p>
      )}
      {!user && !entry.error && !pending && (entry.content || Boolean(entry.visuals?.length)) && (
        <button
          type="button"
          onClick={handleDownload}
          className={cn(
            "inline-flex items-center gap-1.5 rounded px-1 py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2",
            expanded &&
              "opacity-75 transition-opacity sm:opacity-55 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
          )}
        >
          <Download className="size-3.5" aria-hidden="true" /> Baixar .md
        </button>
      )}
      {pending && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {expanded ? (
            <span
              className={cn("inline-flex items-center gap-1", motion.thinking)}
              aria-hidden="true"
            >
              <span className="size-1 rounded-full bg-current" />
              <span className="size-1 rounded-full bg-current" />
              <span className="size-1 rounded-full bg-current" />
            </span>
          ) : (
            <Loader2 className="size-3.5 motion-safe:animate-spin" />
          )}
          {entry.activities?.length ? "Preparando resposta…" : "Pensando…"}
        </p>
      )}
    </article>
  );
}
