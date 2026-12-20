"use client";

//* Components Imports
import Button from "@/components/ui/button";

//* Libraries Imports
import { useEffect, useState } from "react";
import { Mic, Square } from "lucide-react";

type AiDictationStatusProps = {
  state: "starting" | "listening" | "stopping";
  interim: string;
  onStop: () => void;
};

export function AiDictationStatus({ state, interim, onStop }: AiDictationStatusProps) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2">
      <div className="flex items-center gap-2">
        <span
          className="relative flex size-5 items-center justify-center text-destructive"
          aria-hidden="true"
        >
          {state === "listening" && (
            <span className="absolute size-3 animate-ping rounded-full bg-destructive/30 motion-reduce:animate-none" />
          )}
          <Mic className="relative size-4" />
        </span>
        <span role="status" className="min-w-0 flex-1 text-xs font-medium">
          {state === "listening"
            ? "Ouvindo"
            : state === "starting"
              ? "Conectando microfone"
              : "Finalizando ditado"}{" "}
          · {time}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={state === "stopping"}
          onClick={onStop}
        >
          <Square className="size-3 fill-current" /> Parar
        </Button>
      </div>
      {interim && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {interim}
        </p>
      )}
    </div>
  );
}
