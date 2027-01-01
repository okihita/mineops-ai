"use client";

import { useEffect, useState } from "react";
import {
  BracesIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  LockIcon,
  RefreshCwIcon,
  ScrollTextIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatReportDate } from "@/lib/handover";
import {
  AUDIT_PAGE_SIZES,
  actionLabel,
  categoryBadgeClass,
  categoryLabel,
  paginationBounds,
  witaDate,
  witaTime,
  witaTimestamp,
  type AuditEvent,
  type AuditListResponse,
  type AuditPageSize,
} from "@/lib/audit-trail";
import { ROLE_LABELS, type UserRole } from "@/lib/rbac";
import { cn } from "@/lib/utils";

function fmt(value: number): string {
  return value.toLocaleString("en-US");
}

function roleLabel(role: string | null): string {
  if (!role) return "System";
  if (role === "system") return "System";
  return ROLE_LABELS[role as UserRole] ?? role.replace(/_/g, " ");
}

async function copyJson(label: string, value: unknown): Promise<void> {
  try {
    await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
    toast.success(`${label} copied`, {
      description: "Paste into an incident note or audit export.",
    });
  } catch {
    toast.error(`Could not copy ${label.toLowerCase()}`, {
      description: "Select the text manually instead.",
    });
  }
}

function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "SYS";
}

function avatarClass(role: string | null): string {
  switch (role) {
    case "ops_planner":
      return "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300";
    case "manager":
      return "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300";
    case "field_supervisor":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300";
    default:
      return "border-border bg-muted text-muted-foreground";
  }
}

export default function AuditTrailPage() {
  const [qInput, setQInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<AuditPageSize>(20);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [data, setData] = useState<AuditListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (query) params.set("q", query);
        if (category !== "all") params.set("category", category);
        params.set("page", String(page));
        params.set("pageSize", String(pageSize));
        const response = await fetch(`/api/audit?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status === 401) {
            window.dispatchEvent(new Event("mineops:session-expired"));
          }
          let message = "Could not load the audit trail.";
          try {
            const body = (await response.json()) as { error?: string };
            if (body.error) message = body.error;
          } catch {
            // Non-JSON error body; keep generic message.
          }
          throw new Error(message);
        }
        const next = (await response.json()) as AuditListResponse;
        if (!cancelled) setData(next);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the audit trail."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [query, category, page, pageSize, refreshNonce]);

  const stats = data?.stats;
  const bounds = data
    ? paginationBounds(data.total, data.page, data.pageSize)
    : null;
  const hasFilters = Boolean(qInput.trim() || query || category !== "all");
  const activeFilters = Boolean(query || category !== "all");

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setQuery(qInput.trim());
  }

  function clearFilters(): void {
    setQInput("");
    setQuery("");
    setCategory("all");
    setPage(1);
  }

  function exportCsv(): void {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category !== "all") params.set("category", category);
    params.set("format", "csv");
    const link = document.createElement("a");
    link.href = `/api/audit?${params.toString()}`;
    link.download = "";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Reference" },
          { label: "Audit Trail" },
        ]}
      >
        <Badge
          variant="outline"
          className="hidden border-border bg-muted/50 text-[10px] md:inline-flex"
        >
          <LockIcon className="size-3" />
          Read-only
        </Badge>
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Audit Trail
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <ScrollTextIcon className="size-3.5" />
                  Immutable log · read-only
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Search and filter every recorded mutation: dispatch, handover
                sign-off, stockpile, weighbridge, trips, field checks,
                maintenance, fuel, AI evaluation and settings. Entries are
                append-only; this view never edits or deletes audit_log.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            >
              <ShieldCheckIcon className="size-3.5" />
              Provenance · actor snapshotted
            </Badge>
          </div>

          {error ? (
            <Card className="border-red-500/30 bg-red-500/[0.04]">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                <p className="text-red-800 dark:text-red-300">{error}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRefreshNonce((value) => value + 1)}
                >
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {!data && loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[128px] rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-[108px] rounded-xl" />
              <Skeleton className="h-[460px] rounded-xl" />
            </div>
          ) : null}

          {data && stats && bounds ? (
            <>
              <section
                aria-label="Audit summary"
                aria-busy={loading}
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Total events
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(stats.totalEvents)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        events
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {data.categories.length} action categories · append-only
                      log
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      {stats.latestAt
                        ? `Latest event ${formatReportDate(
                            witaDate(stats.latestAt)
                          )} · ${witaTime(stats.latestAt)} WITA`
                        : "No events recorded yet"}
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Events today
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(stats.todayEvents)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        events
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatReportDate(witaDate(data.generatedAt))} · WITA
                      calendar day
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Counts entries since 00:00 WITA
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Actors
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(stats.actors)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        names
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Distinct actor names in audit_log
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Snapshotted per write · seeded rows included
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Filtered results
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {fmt(data.total)}
                        <span className="text-sm font-medium text-muted-foreground">
                          {" "}
                          events
                        </span>
                      </p>
                      <Badge
                        variant="outline"
                        className="border-border bg-muted/50 text-[10px]"
                      >
                        Page {data.page} / {data.totalPages}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {activeFilters
                        ? "Matching current search and category"
                        : "All recorded events · newest first"}
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Showing {bounds.from}–{bounds.to} of {fmt(data.total)}
                    </p>
                  </CardContent>
                </Card>
              </section>

              <Card className="gap-0 py-0!">
                <CardHeader className="border-b border-border/70 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="text-base">
                        Filter audit events
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Search actor, action, entity type or ID, and metadata
                        JSON. Filters apply to the event stream and CSV export.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRefreshNonce((value) => value + 1)}
                      disabled={loading}
                      className="gap-1.5 text-xs"
                    >
                      {loading ? (
                        <Loader2Icon className="animate-spin" />
                      ) : (
                        <RefreshCwIcon />
                      )}
                      Refresh
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-5">
                  <form
                    onSubmit={submitSearch}
                    className="flex flex-col gap-2 lg:flex-row lg:items-center"
                  >
                    <div className="relative min-w-0 flex-1">
                      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={qInput}
                        onChange={(event) => setQInput(event.target.value)}
                        placeholder="Search actor, action, entity type/ID or metadata JSON…"
                        maxLength={120}
                        aria-label="Search audit events"
                        className="h-9 pl-8 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        className="h-9 px-3.5 text-xs"
                        disabled={loading}
                      >
                        <SearchIcon />
                        Search
                      </Button>
                      {hasFilters ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-9 px-3 text-xs"
                          onClick={clearFilters}
                          disabled={loading}
                        >
                          Clear
                        </Button>
                      ) : null}
                      <Select value={category} onValueChange={(value) => {
                        setCategory(value);
                        setPage(1);
                      }}>
                        <SelectTrigger
                          aria-label="Filter by action category"
                          className="h-9 w-[190px] text-xs"
                        >
                          <SelectValue placeholder="All action categories" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">
                            All action categories
                          </SelectItem>
                          {data.categories.map((item) => (
                            <SelectItem key={item} value={item}>
                              {categoryLabel(item)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={String(pageSize)}
                        onValueChange={(value) => {
                          setPageSize(Number(value) as AuditPageSize);
                          setPage(1);
                        }}
                      >
                        <SelectTrigger
                          aria-label="Rows per page"
                          className="h-9 w-[120px] text-xs"
                        >
                          <SelectValue placeholder="20 / page" />
                        </SelectTrigger>
                        <SelectContent>
                          {AUDIT_PAGE_SIZES.map((size) => (
                            <SelectItem key={size} value={String(size)}>
                              {size} / page
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 px-3 text-xs"
                        onClick={exportCsv}
                        title="Download filtered audit events as CSV (up to 1,000 rows)"
                      >
                        <DownloadIcon />
                        Export CSV
                      </Button>
                    </div>
                  </form>
                  {activeFilters ? (
                    <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>Active filters:</span>
                      {query ? (
                        <Badge
                          variant="outline"
                          className="border-border bg-muted/50 text-[10px]"
                        >
                          q: {query}
                        </Badge>
                      ) : null}
                      {category !== "all" ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            categoryBadgeClass(category)
                          )}
                        >
                          {categoryLabel(category)}
                        </Badge>
                      ) : null}
                    </p>
                  ) : null}
                </CardContent>
              </Card>

              <Card className="gap-0 py-0!" aria-busy={loading}>
                <CardHeader className="border-b border-border/70 py-4">
                  <CardTitle className="text-base">Event stream</CardTitle>
                  <CardDescription className="text-xs">
                    Newest first · append-only audit_log · times in WITA (UTC+8)
                  </CardDescription>
                </CardHeader>
                <CardContent
                  className={cn(
                    "p-5 transition-opacity",
                    loading && "opacity-60"
                  )}
                >
                  {data.events.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border/70 px-3 py-10 text-center">
                      <p className="text-xs text-muted-foreground">
                        No audit events match these filters.
                      </p>
                      {hasFilters ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3 text-xs"
                          onClick={clearFilters}
                        >
                          Clear filters
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {data.events.map((event) => (
                        <div
                          key={event.id}
                          className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-start md:justify-between"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <div
                              className={cn(
                                "flex size-8 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                                avatarClass(event.actorRole)
                              )}
                              aria-hidden="true"
                            >
                              {initials(event.actorName)}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs font-semibold">
                                  {actionLabel(event.action)}
                                </p>
                                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  {event.action}
                                </code>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px]",
                                    categoryBadgeClass(event.actionCategory)
                                  )}
                                >
                                  {categoryLabel(event.actionCategory)}
                                </Badge>
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {event.actorName}
                                </span>{" "}
                                · {roleLabel(event.actorRole)}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                Entity{" "}
                                <span className="font-mono text-[10.5px] text-foreground">
                                  {event.entityType}
                                </span>
                                {event.entityId ? (
                                  <>
                                    {" "}
                                    ·{" "}
                                    <span className="font-mono text-[10.5px] text-foreground">
                                      {event.entityId}
                                    </span>
                                  </>
                                ) : null}
                              </p>
                              {Object.keys(event.metadata).length > 0 ? (
                                <p className="line-clamp-2 break-all rounded-md bg-muted/40 px-2 py-1 font-mono text-[10px] leading-relaxed text-muted-foreground">
                                  {JSON.stringify(event.metadata)}
                                </p>
                              ) : (
                                <p className="text-[10.5px] text-muted-foreground">
                                  No metadata snapshot
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-row items-center justify-between gap-3 md:flex-col md:items-end md:gap-2">
                            <div className="text-left md:text-right">
                              <p className="text-[11px] font-medium">
                                {formatReportDate(witaDate(event.createdAt))}
                              </p>
                              <p className="text-[10.5px] tabular-nums text-muted-foreground">
                                {witaTime(event.createdAt)} WITA
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-[10.5px]"
                              onClick={() => setSelectedEvent(event)}
                            >
                              <BracesIcon className="size-3" />
                              Details
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
                {data.events.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-5 py-4">
                    <p className="text-[11.5px] text-muted-foreground">
                      Showing {bounds.from}–{bounds.to} of {fmt(data.total)}{" "}
                      events · page {data.page} of {data.totalPages} ·{" "}
                      {data.pageSize} per page
                    </p>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[10.5px]"
                        disabled={data.page <= 1 || loading}
                        onClick={() =>
                          setPage((value) => Math.max(1, value - 1))
                        }
                      >
                        <ChevronLeftIcon className="size-3" />
                        Prev
                      </Button>
                      <span className="px-1 text-[11px] tabular-nums text-muted-foreground">
                        {data.page} / {data.totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[10.5px]"
                        disabled={data.page >= data.totalPages || loading}
                        onClick={() =>
                          setPage((value) =>
                            Math.min(data.totalPages, value + 1)
                          )
                        }
                      >
                        Next
                        <ChevronRightIcon className="size-3" />
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Append-only evidence: write routes append to{" "}
                <span className="font-medium text-foreground">audit_log</span>{" "}
                with the actor name, role and metadata at write time; this
                viewer only reads. Seeded audit rows document the demo dataset
                and are labelled with the same action categories. Export CSV is
                capped at 1,000 filtered rows; timestamps are shown in WITA
                (UTC+8).
              </p>
            </>
          ) : null}
        </div>
      </div>

      {selectedEvent ? (
        <Dialog
          open={true}
          onOpenChange={(next) => {
            if (!next) setSelectedEvent(null);
          }}
        >
          <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
            <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <BracesIcon className="size-4" />
                  Audit event #{selectedEvent.id}
                </DialogTitle>
                <DialogDescription>
                  {actionLabel(selectedEvent.action)} ·{" "}
                  {witaTimestamp(selectedEvent.createdAt)}
                </DialogDescription>
              </DialogHeader>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    Actor
                  </p>
                  <p className="mt-0.5 font-medium break-words">
                    {selectedEvent.actorName}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {roleLabel(selectedEvent.actorRole)}
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    Action
                  </p>
                  <p className="mt-0.5 font-mono text-[11px]">
                    {selectedEvent.action}
                  </p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1 text-[10px]",
                      categoryBadgeClass(selectedEvent.actionCategory)
                    )}
                  >
                    {categoryLabel(selectedEvent.actionCategory)}
                  </Badge>
                </div>
                <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    Entity
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] break-all">
                    {selectedEvent.entityType}
                    {selectedEvent.entityId ? ` · ${selectedEvent.entityId}` : ""}
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    Recorded at
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium">
                    {witaTimestamp(selectedEvent.createdAt)}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {selectedEvent.createdAt}
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Metadata (JSON)
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[10.5px]"
                    onClick={() =>
                      void copyJson("Metadata JSON", selectedEvent.metadata)
                    }
                  >
                    <CopyIcon className="size-3" />
                    Copy JSON
                  </Button>
                </div>
                <pre className="max-h-[260px] overflow-auto rounded-lg border border-border/70 bg-muted/40 p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap">
                  {Object.keys(selectedEvent.metadata).length > 0
                    ? JSON.stringify(selectedEvent.metadata, null, 2)
                    : "{}"}
                </pre>
              </div>
            </div>
            <div className="shrink-0 border-t border-border px-4 py-3 sm:px-5">
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" size="sm">
                    Close
                  </Button>
                </DialogClose>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
