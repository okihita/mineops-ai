"use client";

import { SearchIcon } from "lucide-react";

export default function CommandPaletteTrigger() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("mineops:open-search"))}
      aria-label="Search MineOps AI"
      title="Search pages and records (⌘K)"
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 bg-background/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <SearchIcon className="size-3.5" />
      <span className="hidden lg:inline">Search</span>
      <kbd className="hidden items-center rounded border border-border/70 bg-muted/50 px-1 font-mono text-[10px] leading-4 md:inline-flex">
        ⌘K
      </kbd>
    </button>
  );
}
