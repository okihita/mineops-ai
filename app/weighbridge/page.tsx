"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  WeightIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useOps } from "@/components/ops-provider";
import PageHeader from "@/components/page-header";
import UrlFilterSync from "@/components/url-filter-sync";
import { ImportCsvDialog } from "@/components/weighbridge/import-dialog";
import { TicketDialog } from "@/components/weighbridge/ticket-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/rbac";
import type {
  WeighbridgeSnapshot,
  WeighbridgeSource,
} from "@/lib/weighbridge";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

const DATE_TIME_WITA = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Makassar",
});

const SOURCE_BADGE_CLASS: Record<WeighbridgeSource, string> = {
  import:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  manual:
    "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  seed: "border-border bg-muted/70 text-muted-foreground",
};

const SOURCE_LABELS: Record<WeighbridgeSource, string> = {
  import: "Import",
  manual: "Manual",
  seed: "Seed",
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return DATE_TIME_WITA.format(date);
}

function fmt(value: number): string {
  return value.toLocaleString("en-US");
}

function fmt2(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtSigned(value: number, digits = 0): string {
  const rounded =
    digits === 0 ? Math.round(value) : Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  const abs = Math.abs(rounded);
  return `${sign}${
    digits === 0
      ? fmt(abs)
      : abs.toLocaleString("en-US", {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        })
  }`;
}

async function fetchWeighbridge(
  signal?: AbortSignal
): Promise<WeighbridgeSnapshot> {
  const response = await fetch("/api/weighbridge", {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event("mineops:session-expired"));
    }
    let message = "Could not load the weighbridge register.";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Non-JSON error body; keep generic message.
    }
    throw new Error(message);
  }
  return (await response.json()) as WeighbridgeSnapshot;
}

export default function WeighbridgePage() {
  const { user } = useAuth();
  const { shift } = useOps();
  const canImport = can(user?.role, "port:update");
  const canLog = can(user?.role, "trip:create");
  const [snapshot, setSnapshot] = useState<WeighbridgeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [shiftFilter, setShiftFilter] = useState<"all" | "day" | "night">(
    "all"
  );
  const [sourceFilter, setSourceFilter] = useState<
    "all" | "import" | "manual"
  >("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchWeighbridge(controller.signal);
        if (!cancelled) setSnapshot(next);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the weighbridge register."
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
  }, [refreshNonce]);

  const reloadSnapshot = useCallback(async () => {
    try {
      const next = await fetchWeighbridge();
      setSnapshot(next);
      setError(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load the weighbridge register."
      );
    }
  }, []);

  const handleChanged = useCallback(async () => {
    setPage(1);
    await reloadSnapshot();
  }, [reloadSnapshot]);

  const tickets = snapshot?.tickets ?? [];
  const batches = snapshot?.batches ?? [];
  const summary = snapshot?.summary;
  const latestBatch = snapshot?.latestBatch ?? null;
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = tickets.filter((ticket) => {
    if (shiftFilter !== "all" && ticket.shiftId !== shiftFilter) return false;
    if (sourceFilter !== "all" && ticket.source !== sourceFilter) return false;
    if (!normalizedQuery) return true;
    return [
      ticket.ticketNo,
      ticket.unitId,
      ticket.route,
      ticket.destination,
      ticket.batchFilename ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE);
  const filtersActive =
    shiftFilter !== "all" ||
    sourceFilter !== "all" ||
    normalizedQuery.length > 0;

  function clearFilters(): void {
    setShiftFilter("all");
    setSourceFilter("all");
    setQuery("");
    setPage(1);
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Weighbridge Tickets" },
        ]}
      >
        <div className="flex flex-wrap items-center gap-2">
          <ImportCsvDialog
            existingTicketNos={tickets.map((ticket) => ticket.ticketNo)}
            canImport={canImport}
            onImported={handleChanged}
          />
          <TicketDialog
            canLog={canLog}
            defaultShift={shift.id}
            onCreated={handleChanged}
          />
        </div>
      </PageHeader>
      <UrlFilterSync param="q" onApply={setQuery} />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Weighbridge Tickets
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <WeightIcon className="size-3.5" />
                  Register &amp; CSV intake
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                A ticket-level weighbridge register linking truck, route, shift
                and ticket number to the port stockpile snapshot. CSV batches are
                validated, previewed and committed atomically; manual tickets and
                imports are role-gated and written to the audit log. No live
                weighbridge hardware feed is connected.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            >
              <ShieldCheckIcon className="size-3.5" />
              Demo register · seeded batch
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

          {!snapshot && loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[128px] rounded-xl" />
                ))}
              </div>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
                <Skeleton className="h-[560px] rounded-xl" />
                <Skeleton className="h-[560px] rounded-xl" />
              </div>
            </div>
          ) : null}

          {snapshot && summary && snapshot.tolerancePct ? (
            <>
              <section
                aria-label="Weighbridge summary"
                aria-busy={loading}
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Tickets in register
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(summary.ticketCount)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        tickets
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Net {fmt2(summary.netMT)} MT across {summary.truckCount}{" "}
                      dump truck{summary.truckCount === 1 ? "" : "s"}
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Gross {fmt2(summary.grossMT)} MT · tare{" "}
                      {fmt2(summary.tareMT)} MT in the register
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Net tonnage ticketed
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt2(summary.netMT)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        MT
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Avg{" "}
                      {summary.avgNetMT.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{" "}
                      MT per ticket · Day {summary.dayCount} / Night{" "}
                      {summary.nightCount}
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      {tickets[0]
                        ? `Latest ticket ${formatDateTime(tickets[0].occurredAt)}`
                        : "No ticket has been weighed yet"}
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Port weighed today
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {fmt(summary.portWeighedMT)}
                        <span className="text-sm font-medium text-muted-foreground">
                          {" "}
                          MT
                        </span>
                      </p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          summary.portWithinTolerance
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                        )}
                      >
                        {summary.portWithinTolerance
                          ? `Within ±${snapshot.tolerancePct}%`
                          : `Outside ±${snapshot.tolerancePct}%`}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Crushed {fmt(summary.crushedMTToday)} MT · variance{" "}
                      {fmtSigned(summary.portVarianceMT)} MT (
                      {fmtSigned(summary.portVariancePct, 2)}%)
                    </p>
                    <p
                      className={cn(
                        "mt-auto text-[11px]",
                        summary.ticketVsPortMT === 0
                          ? "text-muted-foreground"
                          : "text-amber-800 dark:text-amber-300"
                      )}
                    >
                      Register vs port snapshot:{" "}
                      {fmtSigned(summary.ticketVsPortMT)} MT
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Import batches
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(summary.batchCount)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        batch{summary.batchCount === 1 ? "" : "es"}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {latestBatch
                        ? `${latestBatch.rowCount} rows · ${fmt2(latestBatch.totalNetMT)} MT net`
                        : "No CSV batch imported yet"}
                    </p>
                    <p className="mt-auto truncate text-[11px] text-muted-foreground">
                      {latestBatch
                        ? `${latestBatch.filename} · ${latestBatch.createdByName ?? "System"}`
                        : `Manual tickets logged: ${summary.manualCount}`}
                    </p>
                  </CardContent>
                </Card>
              </section>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
                <Card className="gap-0 py-0!">
                  <CardHeader className="border-b border-border/70 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <CardTitle className="text-base">
                          Ticket register
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Newest first · {filtered.length} of{" "}
                          {tickets.length} tickets match the filters
                        </CardDescription>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => reloadSnapshot()}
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

                  <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3">
                    <div className="relative w-full sm:w-64">
                      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={query}
                        onChange={(event) => {
                          setQuery(event.target.value);
                          setPage(1);
                        }}
                        placeholder="Search ticket, truck or route"
                        className="h-8 w-full pl-8 text-xs"
                        aria-label="Search weighbridge tickets"
                      />
                    </div>
                    <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5">
                      {(
                        [
                          ["all", "All shifts"],
                          ["day", "Day"],
                          ["night", "Night"],
                        ] as const
                      ).map(([value, label]) => (
                        <Button
                          key={value}
                          type="button"
                          size="sm"
                          variant={shiftFilter === value ? "default" : "ghost"}
                          aria-pressed={shiftFilter === value}
                          onClick={() => {
                            setShiftFilter(value);
                            setPage(1);
                          }}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                    <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5">
                      {(
                        [
                          ["all", "All sources"],
                          ["import", "Import"],
                          ["manual", "Manual"],
                        ] as const
                      ).map(([value, label]) => (
                        <Button
                          key={value}
                          type="button"
                          size="sm"
                          variant={sourceFilter === value ? "default" : "ghost"}
                          aria-pressed={sourceFilter === value}
                          onClick={() => {
                            setSourceFilter(value);
                            setPage(1);
                          }}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                    {filtersActive ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={clearFilters}
                        className="h-7 px-2 text-[11px]"
                      >
                        Clear
                      </Button>
                    ) : null}
                  </div>

                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <Table className="min-w-[700px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="pl-3">Ticket</TableHead>
                            <TableHead>Weighed at</TableHead>
                            <TableHead>Shift</TableHead>
                            <TableHead>Truck</TableHead>
                            <TableHead>Route / destination</TableHead>
                            <TableHead className="text-right">
                              Gross MT
                            </TableHead>
                            <TableHead className="text-right">
                              Tare MT
                            </TableHead>
                            <TableHead className="text-right">
                              Net MT
                            </TableHead>
                            <TableHead className="pr-3">Source</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pageRows.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={9}
                                className="px-5 py-12 text-center"
                              >
                                <p className="text-sm text-muted-foreground">
                                  No weighbridge tickets match these filters.
                                </p>
                                {filtersActive ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={clearFilters}
                                    className="mt-3"
                                  >
                                    Clear filters
                                  </Button>
                                ) : null}
                              </TableCell>
                            </TableRow>
                          ) : (
                            pageRows.map((ticket) => (
                              <TableRow key={ticket.id}>
                                <TableCell className="pl-3 align-top text-xs font-semibold whitespace-nowrap">
                                  {ticket.ticketNo}
                                </TableCell>
                                <TableCell className="align-top text-xs whitespace-nowrap text-muted-foreground">
                                  {formatDateTime(ticket.occurredAt)}
                                </TableCell>
                                <TableCell className="align-top">
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "text-[10px]",
                                      ticket.shiftId === "day"
                                        ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                        : "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300"
                                    )}
                                  >
                                    {ticket.shiftId === "day" ? "Day" : "Night"}
                                  </Badge>
                                </TableCell>
                                <TableCell className="align-top text-xs font-medium whitespace-nowrap">
                                  {ticket.unitId}
                                </TableCell>
                                <TableCell className="max-w-[230px] align-top text-xs">
                                  <p className="truncate">{ticket.route.replace("->", "→")}</p>
                                  <p className="text-[10.5px] text-muted-foreground">
                                    → {ticket.destination}
                                  </p>
                                </TableCell>
                                <TableCell className="text-right align-top text-xs tabular-nums">
                                  {fmt2(ticket.grossMT)}
                                </TableCell>
                                <TableCell className="text-right align-top text-xs tabular-nums text-muted-foreground">
                                  {fmt2(ticket.tareMT)}
                                </TableCell>
                                <TableCell className="text-right align-top text-xs font-semibold tabular-nums">
                                  {fmt2(ticket.netMT)}
                                </TableCell>
                                <TableCell className="pr-3 align-top">
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "text-[10px]",
                                      SOURCE_BADGE_CLASS[ticket.source]
                                    )}
                                  >
                                    {SOURCE_LABELS[ticket.source]}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-4 py-3 text-[11px] text-muted-foreground">
                      <span>
                        Showing{" "}
                        {filtered.length === 0
                          ? "0"
                          : `${pageStart + 1}–${Math.min(pageStart + PAGE_SIZE, filtered.length)}`}{" "}
                        of {filtered.length} filtered tickets
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          disabled={currentPage <= 1}
                          onClick={() =>
                            setPage((value) => Math.max(1, value - 1))
                          }
                        >
                          <ChevronLeftIcon />
                          Prev
                        </Button>
                        <span className="px-1 tabular-nums">
                          Page {currentPage} / {totalPages}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          disabled={currentPage >= totalPages}
                          onClick={() =>
                            setPage((value) =>
                              Math.min(totalPages, value + 1)
                            )
                          }
                        >
                          Next
                          <ChevronRightIcon />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="flex flex-col gap-5">
                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <CardTitle className="text-base">
                            Import batches
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Atomic CSV commits · newest first
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          {batches.length} total
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      {batches.length === 0 ? (
                        <p className="px-5 py-6 text-xs text-muted-foreground">
                          No CSV batches have been imported yet. Manual tickets
                          are stored without a batch.
                        </p>
                      ) : (
                        <ul>
                          {batches.slice(0, 5).map((batch) => (
                            <li
                              key={batch.id}
                              className="border-b border-border/60 px-5 py-3.5 last:border-b-0"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="min-w-0 truncate text-xs font-medium">
                                  {batch.filename}
                                </p>
                                <Badge
                                  variant="outline"
                                  className="shrink-0 text-[10px]"
                                >
                                  #{batch.id}
                                </Badge>
                              </div>
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                {batch.rowCount} rows ·{" "}
                                {fmt2(batch.totalNetMT)} MT net
                              </p>
                              <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                                {batch.createdByName ?? "System"} ·{" "}
                                {formatDateTime(batch.createdAt)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                      {batches.length > 5 ? (
                        <p className="border-t border-border/60 px-5 py-2.5 text-[11px] text-muted-foreground">
                          Showing latest 5 of {batches.length} batches
                        </p>
                      ) : null}
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <CardTitle className="text-base">
                        Intake &amp; roles
                      </CardTitle>
                      <CardDescription className="text-xs">
                        How the register stays trustworthy
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3.5 p-5">
                      <div className="flex gap-2.5">
                        <FileSpreadsheetIcon className="mt-0.5 size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          <span className="font-medium text-foreground">
                            CSV import
                          </span>{" "}
                          needs Ops Planner or Manager (
                          <span className="font-mono text-[10.5px]">
                            port:update
                          </span>
                          ). Headers, 500-row limit, DT-### units, WITA/ISO
                          times, weights, destinations and duplicate ticket
                          numbers are validated in the browser and again on the
                          server; commit is all-or-nothing.
                        </p>
                      </div>
                      <div className="flex gap-2.5">
                        <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          <span className="font-medium text-foreground">
                            Manual ticket
                          </span>{" "}
                          needs{" "}
                          <span className="font-mono text-[10.5px]">
                            trip:create
                          </span>{" "}
                          (all three demo roles).{" "}
                          <span className="font-mono text-[10.5px]">
                            ticket_no
                          </span>{" "}
                          is unique; a duplicate is rejected.
                        </p>
                      </div>
                      <div className="flex gap-2.5">
                        <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          <span className="font-medium text-foreground">
                            Provenance &amp; limits
                          </span>
                          : each batch writes{" "}
                          <span className="font-mono text-[10.5px]">
                            weighbridge_import_batches
                          </span>
                          ,{" "}
                          <span className="font-mono text-[10.5px]">
                            weighbridge_tickets
                          </span>{" "}
                          and{" "}
                          <span className="font-mono text-[10.5px]">
                            audit_log
                          </span>{" "}
                          atomically. No live weighbridge hardware feed is
                          connected; the seeded demo batch is 72 tickets /
                          3,895 MT net.
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The seeded weighbridge batch is fictional demo evidence, not a
                live hardware feed. CSV import and manual entry validate ticket
                numbers, dump-truck units, destinations, weights and duplicate
                constraints server-side; imports cap at 500 rows and commit in
                one transaction with an{" "}
                <span className="font-medium text-foreground">audit_log</span>{" "}
                entry. Times are shown in WITA (UTC+8).
              </p>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
