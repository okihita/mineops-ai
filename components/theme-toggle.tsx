"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getTheme,
  subscribeTheme,
  THEME_STORAGE_KEY,
  toggleTheme,
  type Theme,
} from "@/lib/theme";

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => "light" as Theme);

  // React Strict Mode resets <html> attributes on its dev remount; re-apply the stored
  // theme before paint so the inline init script's class survives development.
  useLayoutEffect(() => {
    try {
      document.documentElement.classList.toggle(
        "dark",
        window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      );
    } catch {
      // Storage unavailable; the inline init script already applied the DOM state.
    }
  }, []);

  const nextLabel = theme === "light" ? "dark" : "light";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => toggleTheme()}
          aria-label={`Switch to ${nextLabel} mode`}
        >
          {theme === "light" ? <MoonIcon /> : <SunIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        Switch to {nextLabel} mode
      </TooltipContent>
    </Tooltip>
  );
}
