"use client";

//* Components Imports
import Button from "@/components/ui/button";
import Popover from "@/components/ui/popover";

//* Libraries Imports
import { useState } from "react";
import { Wallet } from "lucide-react";

//* Types Imports
import type { AiSettings } from "@/lib/ai/types";

//* Utils Imports
import { balanceLinks, fetchAiBalance } from "@/lib/ai/balance";

type AiBalanceProps = { settings: AiSettings };

export function AiBalance({ settings }: AiBalanceProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Clique em atualizar para consultar.");
  const [loading, setLoading] = useState(false);

  async function refresh() {
    if (!settings.token.trim()) {
      setStatus("Configure a chave do provedor.");
      return;
    }
    setLoading(true);
    try {
      const result = await fetchAiBalance(
        settings.provider,
        settings.token,
        AbortSignal.timeout(15000),
      );
      setStatus(
        result === null
          ? "Consulte o saldo no painel do provedor."
          : result.length
            ? result.map((item) => `${item.label}: ${item.value}`).join(" · ")
            : "O provedor não informou saldos.",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível consultar o saldo.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <Popover.PopoverRoot open={open} onOpenChange={setOpen}>
      <Popover.PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Consultar créditos"
            title="Consultar créditos"
          />
        }
      >
        <Wallet className="size-4" />
      </Popover.PopoverTrigger>
      <Popover.PopoverContent align="end" className="w-72 max-w-[calc(100vw-2rem)] space-y-2 p-3">
        <Popover.PopoverTitle>Créditos do provedor</Popover.PopoverTitle>
        <p role="status" className="text-xs text-muted-foreground">
          {status}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void refresh()}
          >
            {loading ? "Consultando…" : "Atualizar"}
          </Button>
          <a
            className="text-xs underline"
            href={balanceLinks[settings.provider]}
            target="_blank"
            rel="noreferrer"
          >
            Abrir cobrança
          </a>
        </div>
      </Popover.PopoverContent>
    </Popover.PopoverRoot>
  );
}
