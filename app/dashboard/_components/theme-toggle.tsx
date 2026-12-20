"use client";

//* Components Imports
import Switch from "@/components/ui/switch";

//* Libraries Imports
import { useHydrated, useTheme } from "@teispace/next-themes";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const isDark = hydrated && resolvedTheme === "dark";

  return (
    <div className="flex items-center justify-between rounded-md px-2 py-1">
      <div className="flex items-center gap-2 text-foreground/80">
        {isDark ? (
          <Moon className="size-3.5 text-muted-foreground" />
        ) : (
          <Sun className="size-3.5 text-muted-foreground" />
        )}
        <span className="text-xs">Tema escuro</span>
      </div>
      <Switch
        size="sm"
        checked={isDark}
        disabled={!hydrated}
        onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
        aria-label="Alternar tema escuro"
      />
    </div>
  );
}
