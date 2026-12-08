"use client";

//* Components Imports
import Button from "@/components/ui/button";
import { Tabs } from "@base-ui/react/tabs";

import {
  McpAgentSummary,
  McpConfirmDialog,
  McpConnectionCard,
  McpLogDetailDialog,
  McpLogsTable,
} from "./_components";
import { CustomMcpPanel } from "./_components/custom-mcp-panel";
import { McpCopyButton } from "./_components/mcp-copy-button";

//* Libraries Imports
import { useState } from "react";
import { Globe, ListTodo, Plug, RefreshCw, Server } from "lucide-react";

//* Hooks Imports
import { useMcpLogs } from "@/hooks/use-mcp-logs";
import { useMcpToken } from "@/hooks/use-mcp-token";

//* Types Imports
import type { McpLogRecord } from "@/lib/mcp-logs";

//* Utils Imports
import env from "@/lib/env";
import { getMcpEndpoint } from "@/lib/mcp-logs";
import { cn } from "@/lib/utils";

const tabClassName =
  "flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent px-2 py-2 text-sm leading-tight font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring aria-selected:border-border aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-sm sm:px-4";

export default function McpPage() {
  return (
    <section className="min-w-0">
      <header className="mb-5 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Plug aria-hidden="true" className="size-5" />
        </span>
        <h1 className="font-display text-xl font-bold text-foreground">Integrações MCP</h1>
      </header>

      <Tabs.Root defaultValue="tasks">
        <div className="border-b pb-4">
          <Tabs.List
            aria-label="Integrações MCP"
            activateOnFocus
            className="grid w-full grid-cols-3 gap-1 rounded-lg border bg-muted/60 p-1 sm:w-fit"
          >
            <Tabs.Tab value="tasks" className={tabClassName}>
              <ListTodo aria-hidden="true" className="size-4 shrink-0" />
              <span>MCP de tarefas</span>
            </Tabs.Tab>
            <Tabs.Tab value="custom" className={tabClassName}>
              <Server aria-hidden="true" className="size-4 shrink-0" />
              <span>MCPs personalizados</span>
            </Tabs.Tab>
            <Tabs.Tab value="traditional" className={tabClassName}>
              <Globe aria-hidden="true" className="hidden size-4 shrink-0 sm:block" />
              <span>IAs tradicionais</span>
            </Tabs.Tab>
          </Tabs.List>
        </div>
        <Tabs.Panel value="tasks" keepMounted className="mt-5 outline-none">
          <TaskMcpPanel />
        </Tabs.Panel>
        <Tabs.Panel value="custom" className="mt-5 outline-none">
          <CustomMcpPanel />
        </Tabs.Panel>
        <Tabs.Panel value="traditional" className="mt-5 outline-none">
          <TraditionalMcpPanel />
        </Tabs.Panel>
      </Tabs.Root>
    </section>
  );
}

function TraditionalMcpPanel() {
  const endpoint = `${getMcpEndpoint(env.NEXT_PUBLIC_SUPABASE_URL)}/oauth`;
  const pluginUrl = process.env.NEXT_PUBLIC_CHATGPT_PLUGIN_URL;

  return (
    <section aria-labelledby="chatgpt-mcp" className="space-y-4 rounded-lg border bg-card p-4">
      <h2 id="chatgpt-mcp" className="text-lg font-semibold">ChatGPT</h2>
      {pluginUrl ? (
        <>
          <p className="text-sm text-muted-foreground">
            Instale o plugin no ChatGPT e entre na sua conta do Trudx para autorizar o acesso
            às tarefas.
          </p>
          <a
            href={pluginUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Abrir plugin no ChatGPT
          </a>
        </>
      ) : process.env.NEXT_PUBLIC_MCP_OAUTH_CLIENT_ID ? (
        <>
          <p className="text-sm text-muted-foreground">
            No ChatGPT, adicione um servidor MCP personalizado com a URL abaixo. Selecione OAuth
            e entre na sua conta do Trudx para autorizar o acesso às tarefas.
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-md border bg-background p-3 text-xs">
              {endpoint}
            </code>
            <McpCopyButton value={endpoint} label="Copiar URL do MCP para ChatGPT" />
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">A conexão OAuth ainda não está configurada.</p>
      )}
    </section>
  );
}

function TaskMcpPanel() {
  const {
    token,
    isLoading: isTokenLoading,
    isSaving,
    regenerateToken,
    revokeToken,
  } = useMcpToken();
  const {
    logs,
    summary,
    filters,
    setFilters,
    hasMore,
    isLoading,
    isLoadingMore,
    isClearing,
    refresh,
    loadMore,
    fetchLogDetail,
    clearLogs,
  } = useMcpLogs();
  const [selectedLog, setSelectedLog] = useState<McpLogRecord | null>(null);
  const [isClearOpen, setIsClearOpen] = useState(false);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Acesso às tarefas</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Conecte uma IA às suas tarefas e acompanhe as chamadas feitas por ela.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          className="h-8 px-3 text-xs font-medium"
          onClick={() => void refresh()}
        >
          <RefreshCw className={cn(isLoading && "animate-spin")} />
          Atualizar logs
        </Button>
      </div>

      <McpConnectionCard
        endpoint={getMcpEndpoint(env.NEXT_PUBLIC_SUPABASE_URL)}
        token={token}
        isLoading={isTokenLoading}
        isSaving={isSaving}
        onRegenerate={regenerateToken}
        onRevoke={revokeToken}
      />

      <McpAgentSummary
        summary={summary}
        selectedAgent={filters.agent}
        onSelectAgent={(agent) => setFilters({ ...filters, agent })}
      />

      <McpLogsTable
        logs={logs}
        summary={summary}
        filters={filters}
        hasMore={hasMore}
        isLoading={isLoading}
        isLoadingMore={isLoadingMore}
        isClearing={isClearing}
        onFiltersChange={setFilters}
        onLoadMore={() => void loadMore()}
        onClear={() => setIsClearOpen(true)}
        onSelectLog={setSelectedLog}
      />

      <McpLogDetailDialog
        log={selectedLog}
        fetchDetail={fetchLogDetail}
        onOpenChange={(open) => !open && setSelectedLog(null)}
      />
      <McpConfirmDialog
        open={isClearOpen}
        title="Apagar todos os logs?"
        description="O histórico de requisições de todas as IAs será apagado. O token continua valendo."
        actionLabel="Apagar logs"
        onOpenChange={setIsClearOpen}
        onConfirm={() => {
          setIsClearOpen(false);
          void clearLogs();
        }}
      />
    </section>
  );
}
