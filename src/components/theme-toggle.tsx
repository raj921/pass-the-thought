"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Runs before first paint, so a dark screen never flashes white. */
export const themeScript = `try{const t=localStorage.theme;if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch{}`;

export function ThemeToggle() {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Switch between light and dark"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        try {
          localStorage.theme = dark ? "dark" : "light";
        } catch {
          // Private windows can refuse storage; the switch still works for this visit.
        }
      }}
    >
      <Moon className="dark:hidden" aria-hidden />
      <Sun className="hidden dark:block" aria-hidden />
    </Button>
  );
}
