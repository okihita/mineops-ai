"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ClipboardCheckIcon,
  CornerDownLeftIcon,
  FileBarChartIcon,
  FuelIcon,
  GaugeIcon,
  LayersIcon,
  LayoutDashboard,
  ListChecksIcon,
  Loader2Icon,
  RouteIcon,
  ScrollTextIcon,
  SearchIcon,
  SettingsIcon,
  ShipIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TruckIcon,
  WeightIcon,
  WorkflowIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  SEARCH_MIN_QUERY,
  commandPagesForRole,
  filterCommandPages,
  isSearchableQuery,
  normalizeSearchQuery,
  type CommandIconKey,
  type SearchGroupKey,
  type SearchResponse,
} from "@/lib/command-palette";
import { cn } from "@/lib/utils";

const PAGE_ICONS: Record<CommandIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  "field-checks": ClipboardCheckIcon,
  fleet: TruckIcon,
  trips: RouteIcon,
  dispatch: GaugeIcon,
  port: ShipIcon,
  stockpile: LayersIcon,
  weighbridge: WeightIcon,
  fuel: FuelIcon,
  maintenance: WrenchIcon,
  actions: ListChecksIcon,
  intelligence: SparklesIcon,
  reports: FileBarChartIcon,
  audit: ScrollTextIcon,
  workflow: WorkflowIcon,
  governance: ShieldCheckIcon,
  settings: SettingsIcon,
};

const GROUP_ICONS: Record<SearchGroupKey, LucideIcon> = {
  equipment: TruckIcon,
  work_orders: WrenchIcon,
  field_checks: ClipboardCheckIcon,
  tickets: WeightIcon,
  trips: RouteIcon,
  shipments: ShipIcon,
  stockpile: LayersIcon,
  quality: SparklesIcon,
};

interface PaletteEntryBase {
  id: string;
  kind: "page" | "result";
  title: string;
  subtitle: string;
  meta: string;
  href: string;
  icon: LucideIcon;
}

interface PaletteEntry extends PaletteEntryBase {
  groupKey: string;
  groupLabel: string;
  flatIndex: number;
}

interface PaletteGroup {
  key: string;
  label: string;
  items: PaletteEntry[];
}

function resetState(
  setQuery: (value: string) => void,
  setFetched: (value: SearchResponse | null) => void,
  setSearchError: (value: string | null) => void,
  setSelectedIndex: (value: number) => void
): void {
  setQuery("");
  setFetched(null);
  setSearchError(null);
  setSelectedIndex(0);
}

export default function CommandPalette() {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [fetched, setFetched] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (open) {
        resetState(setQuery, setFetched, setSearchError, setSelectedIndex);
        setOpen(false);
      } else {
        resetState(setQuery, setFetched, setSearchError, setSelectedIndex);
        setOpen(true);
      }
    };
    const handleOpenEvent = () => {
      resetState(setQuery, setFetched, setSearchError, setSelectedIndex);
      setOpen(true);
    };
    window.addEventListener("keydown", handleShortcut, true);
    window.addEventListener("mineops:open-search", handleOpenEvent);
    return () => {
      window.removeEventListener("keydown", handleShortcut, true);
      window.removeEventListener("mineops:open-search", handleOpenEvent);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeSearchQuery(query);
    if (!isSearchableQuery(normalized)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      async function search() {
        setSearching(true);
        setSearchError(null);
        try {
          const response = await fetch(
            `/api/search?q=${encodeURIComponent(normalized)}`,
            { cache: "no-store", signal: controller.signal }
          );
          if (!response.ok) {
            if (response.status === 401) {
              window.dispatchEvent(new Event("mineops:session-expired"));
            }
            let message = "Search could not be completed.";
            try {
              const body = (await response.json()) as { error?: string };
              if (body.error) message = body.error;
            } catch {
              // Non-JSON error body; keep generic message.
            }
            throw new Error(message);
          }
          const next = (await response.json()) as SearchResponse;
          if (!controller.signal.aborted) {
            setFetched(next);
          }
        } catch (error) {
          if (controller.signal.aborted) return;
          setSearchError(
            error instanceof Error
              ? error.message
              : "Search could not be completed."
          );
        } finally {
          if (!controller.signal.aborted) setSearching(false);
        }
      }
      void search();
    }, 130);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const pages = useMemo(() => commandPagesForRole(user?.role), [user?.role]);
  const normalized = normalizeSearchQuery(query);
  const searchable = isSearchableQuery(normalized);
  const pageMatches = filterCommandPages(query, pages);
  const apiGroups =
    searchable && fetched && fetched.q === normalized ? fetched.groups : [];
  const activeSearching = searching && searchable;
  const activeError = searchable ? searchError : null;

  const groupViews: Array<{
    key: string;
    label: string;
    items: PaletteEntryBase[];
  }> = [];
  if (pageMatches.length > 0) {
    groupViews.push({
      key: "pages",
      label: normalized ? "Pages" : "Jump to",
      items: pageMatches.map((page) => ({
        id: `page:${page.id}`,
        kind: "page" as const,
        title: page.title,
        subtitle: page.description,
        meta: page.group,
        href: page.href,
        icon: PAGE_ICONS[page.icon],
      })),
    });
  }
  for (const group of apiGroups) {
    groupViews.push({
      key: group.key,
      label: group.label,
      items: group.items.map((item) => ({
        id: item.id,
        kind: "result" as const,
        title: item.title,
        subtitle: item.subtitle,
        meta: item.meta,
        href: item.href,
        icon: GROUP_ICONS[item.group],
      })),
    });
  }

  const entries: PaletteEntry[] = [];
  const renderedGroups: PaletteGroup[] = groupViews.map((group) => ({
    key: group.key,
    label: group.label,
    items: group.items.map((item) => {
      const entry: PaletteEntry = {
        ...item,
        groupKey: group.key,
        groupLabel: group.label,
        flatIndex: entries.length,
      };
      entries.push(entry);
      return entry;
    }),
  }));
  const activeIndex = Math.min(
    selectedIndex,
    Math.max(0, entries.length - 1)
  );
  const totalResults =
    searchable && fetched && fetched.q === normalized ? fetched.total : null;

  function go(entry: PaletteEntry): void {
    resetState(setQuery, setFetched, setSearchError, setSelectedIndex);
    setOpen(false);
    router.push(entry.href);
  }

  function handleOpenChange(next: boolean): void {
    if (!next) {
      resetState(setQuery, setFetched, setSearchError, setSelectedIndex);
    }
    setOpen(next);
  }

  function handleInputKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>
  ): void {
    if (entries.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex(activeIndex >= entries.length - 1 ? 0 : activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex(activeIndex <= 0 ? entries.length - 1 : activeIndex - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = entries[activeIndex];
      if (entry) go(entry);
    }
  }

  const showEmpty =
    !activeSearching &&
    !activeError &&
    renderedGroups.length === 0 &&
    (normalized.length >= SEARCH_MIN_QUERY
      ? fetched?.q === normalized
      : normalized.length > 0);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[10vh] flex max-h-[80svh] w-[calc(100%-1rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search MineOps AI</DialogTitle>
          <DialogDescription>
            Search pages, equipment, work orders, field checks, weighbridge
            tickets, trips, shipments, stockpile movements and coal quality
            samples, then jump to the workspace.
          </DialogDescription>
        </DialogHeader>

        <div className="flex shrink-0 items-center gap-2 border-b border-border/70 px-3.5 py-3">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search pages, DT-104, WB-270101-001, WO-2041, CR-1001, BGE-3002…"
            aria-label="Search MineOps AI"
            className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          {activeSearching ? (
            <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" />
          ) : null}
          <kbd className="hidden shrink-0 rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
            Esc
          </kbd>
        </div>

        <ScrollArea
          type="always"
          className="min-h-0 flex-1"
          role="listbox"
          aria-label="Search results"
        >
          <div className="px-2 py-2 pb-4">
          {activeError ? (
            <div className="mx-1 my-2 rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-3 text-xs text-red-800 dark:text-red-300">
              {activeError}
            </div>
          ) : null}

          {renderedGroups.map((group) => (
            <div key={group.key} className="mb-1.5">
              <p className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((entry) => {
                  const Icon = entry.icon;
                  const active = entry.flatIndex === activeIndex;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setSelectedIndex(entry.flatIndex)}
                      onClick={() => go(entry)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                        active
                          ? "bg-amber-500/10 text-foreground"
                          : "hover:bg-muted/50"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border",
                          active
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                            : "border-border/70 bg-muted/40 text-muted-foreground"
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="truncate text-xs font-semibold">
                            {entry.title}
                          </span>
                          {entry.meta ? (
                            <span className="text-[10px] text-muted-foreground">
                              {entry.meta}
                            </span>
                          ) : null}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {entry.subtitle}
                        </span>
                      </span>
                      {active ? (
                        <CornerDownLeftIcon className="mt-1 size-3 shrink-0 text-muted-foreground" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {activeSearching && renderedGroups.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-3 py-9 text-xs text-muted-foreground">
              <Loader2Icon className="size-3.5 animate-spin" />
              Searching records…
            </div>
          ) : null}

          {showEmpty ? (
            <div className="px-3 py-9 text-center">
              <p className="text-xs font-medium">
                {searchable
                  ? `No results for “${normalized}”`
                  : "Keep typing to search records"}
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-[11px] leading-relaxed text-muted-foreground">
                {searchable
                  ? "Try a unit like DT-104, ticket WB-270101-001, work order WO-2041, trip code, barge BGE-3002, stockpile reference CR-1001 or a page name like Handover."
                  : "Search starts at 2 characters. Page names still match immediately."}
              </p>
            </div>
          ) : null}
          </div>
        </ScrollArea>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted px-3.5 py-2 text-[11px] text-muted-foreground">
          <span className="hidden flex-wrap items-center gap-x-3 gap-y-1 sm:flex">
            {entries.length > 1 ? (
              <span className="inline-flex items-center gap-1">
                <ArrowUpIcon className="size-3" />
                <ArrowDownIcon className="size-3" />
                navigate
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <CornerDownLeftIcon className="size-3" />
              open
            </span>
            <span>Esc close</span>
          </span>
          <span className="sm:hidden">Tap a result to open</span>
          <span>
            {!searchable
              ? "Pages · type 2+ characters to search records"
              : activeSearching
                ? "Searching…"
                : totalResults !== null
                  ? `${totalResults} result${totalResults === 1 ? "" : "s"}`
                  : "Type to search records"}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
