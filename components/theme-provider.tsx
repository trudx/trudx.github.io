"use client";

//* Libraries Imports
import { ThemeProvider as NextThemeProvider } from "@teispace/next-themes";

//* Types Imports
import type { ThemeProviderProps } from "@teispace/next-themes";

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemeProvider
      attribute="class"
      defaultTheme="system"
      storage="local"
      storageKey="theme"
      enableSystem
      {...props}
    >
      {children}
    </NextThemeProvider>
  );
}
