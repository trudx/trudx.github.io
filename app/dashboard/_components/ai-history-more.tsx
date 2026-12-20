"use client";

//* Components Imports
import Button from "@/components/ui/button";

//* Libraries Imports
import { useEffect, useRef } from "react";

type AiHistoryMoreProps = {
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
  loadMore: () => Promise<void>;
};

export function AiHistoryMore({ hasMore, isLoading, error, loadMore }: AiHistoryMoreProps) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = sentinel.current;
    if (!target || !hasMore || isLoading || error || typeof IntersectionObserver === "undefined")
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "100px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isLoading, error, loadMore]);

  if (!hasMore && !isLoading && !error) return null;
  return (
    <div ref={sentinel} className="px-2 py-2 text-center text-xs text-muted-foreground">
      {isLoading ? (
        <span role="status">Carregando conversas…</span>
      ) : (
        <Button type="button" variant="ghost" size="sm" onClick={() => void loadMore()}>
          {error ? "Tentar carregar novamente" : "Carregar mais conversas"}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
