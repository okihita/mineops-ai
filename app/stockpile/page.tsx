"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  DownloadIcon,
  Loader2Icon,
  RefreshCwIcon,
  ScaleIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import PageHeader from "@/components/page-header";
import { AdjustmentDialog } from "@/components/stockpile/adjustment-dialog";
import { SampleDialog } from "@/components/stockpile/sample-dialog";
import {
  QualityTrendChart,
  StockpileBalanceChart,
} from "@/components/stockpile/stockpile-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  STOCKPILE_WINDOWS,
  assessCoalQuality,
  formatQualitySamplesCsv,
  formatStockpileMovementsCsv,
  type QualitySpecResult,
  type StockpileMovementType,
  type StockpileSnapshot,
  type StockpileWindow,
} from "@/lib/stockpile";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const MOVEMENT_BADGE_CLASS: Record<StockpileMovementType, string> = {
  Opening: "border-border bg-muted/70 text-muted-foreground",
  Receipt:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Load: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Adjustment:
    "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
};

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return DATE_TIME_FORMAT.format(date);
}

function fmt(value: number): string {
  return value.toLocaleString("en-US");
}

function fmtMT2(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtSigned(value: number, digits = 0): string {
  const rounded = digits === 0 ? Math.round(value) : Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  const abs = Math.abs(rounded);
  return `${sign}${digits === 0 ? fmt(abs) : abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function fmtSpecActual(result: QualitySpecResult): string {
  if (result.key === "gar") return `${fmt(result.actual)} kcal/kg`;
  const digits = result.key === "sulphur" ? 2 : 1;
  return `${result.actual.toFixed(digits)}${result.unit}`;
}

function fmtSpecMargin(result: QualitySpecResult): string {
  if (result.key === "gar") return `${fmtSigned(result.margin, 0)} kcal/kg`;
  if (result.key === "sulphur") return `${fmtSigned(result.margin, 2)}%`;
  return `${fmtSigned(result.margin, 1)}%`;
}

function fmtSpecThreshold(result: QualitySpecResult): string {
  if (result.key === "gar") {
    return `≥ ${fmt(result.threshold)} kcal/kg`;
  }
  const digits = result.key === "sulphur" ? 2 : 1;
  return `≤ ${result.threshold.toFixed(digits)}${result.unit}`;
}

async function fetchStockpile(
  windowDays: StockpileWindow,
  signal?: AbortSignal
): Promise<StockpileSnapshot> {
  const response = await fetch(`/api/stockpile?days=${windowDays}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event("mineops:session-expired"));
    }
    let message = "Could not load the stockpile ledger.";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Non-JSON error body; keep generic message.
    }
    throw new Error(message);
  }
  return (await response.json()) as StockpileSnapshot;
}

export default function StockpilePage() {
  const { user } = useAuth();
  const canAdjust = can(user?.role, "port:update");
  const [windowDays, setWindowDays] = useState<StockpileWindow>(30);
  const [snapshot, setSnapshot] = useState<StockpileSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchStockpile(windowDays, controller.signal);
        if (!cancelled) setSnapshot(next);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the stockpile ledger."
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
  }, [windowDays, refreshNonce]);

  const reloadSnapshot = useCallback(async () => {
    try {
      const next = await fetchStockpile(windowDays);
      setSnapshot(next);
      setError(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load the stockpile ledger."
      );
    }
  }, [windowDays]);

  const summary = snapshot?.summary;
  const movements = useMemo(() => snapshot?.movements ?? [], [snapshot]);
  const qualitySamples = useMemo(
    () => snapshot?.qualitySamples ?? [],
    [snapshot]
  );
  const ledgerNewestFirst = useMemo(
    () => movements.slice().reverse(),
    [movements]
  );
  const latestAssessment =
    snapshot?.latestQuality.assessment ??
    (snapshot?.latestQuality.sample
      ? assessCoalQuality(snapshot.latestQuality.sample)
      : null);
  const latestSample = snapshot?.latestQuality.sample ?? null;
  const specs = snapshot?.specs;
  const tolerances = snapshot?.tolerances;

  function downloadCsv(
    filename: string,
    content: string,
    description: string
  ): void {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success("CSV exported", { description });
  }

  function exportLedgerCsv(): void {
    if (!snapshot || ledgerNewestFirst.length === 0) return;
    downloadCsv(
      `mineops-stockpile-ledger-${snapshot.windowDays}d.csv`,
      formatStockpileMovementsCsv(ledgerNewestFirst),
      `${ledgerNewestFirst.length} movements · newest first · ${snapshot.windowDays}-day window`
    );
  }

  function exportSamplesCsv(): void {
    if (!snapshot || qualitySamples.length === 0) return;
    downloadCsv(
      `mineops-quality-samples-${snapshot.windowDays}d.csv`,
      formatQualitySamplesCsv(qualitySamples),
      `${qualitySamples.length} coal quality samples · includes 4-spec compliance flags · ${snapshot.windowDays}-day window`
    );
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Stockpile & Quality" },
        ]}
      >
        <AdjustmentDialog
          currentStockpileMT={summary?.stockpileMT ?? 0}
          canAdjust={canAdjust && summary !== undefined}
          onUpdated={reloadSnapshot}
        />
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Stockpile &amp; Quality
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <ScaleIcon className="size-3.5" />
                  Material reconciliation
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Reconcile crushed coal, weighbridge movement and barge loading
                against the jetty stockpile ledger, then check the latest quality
                sample against illustrative export specs. Adjustments are posted
                transactionally by Planner or Manager and written to the audit
                log.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            >
              <ShieldCheckIcon className="size-3.5" />
              Demo ledger · seeded evidence
            </Badge>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-card/70 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Ledger window
              </span>
              <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5">
                {STOCKPILE_WINDOWS.map((days) => (
                  <Button
                    key={days}
                    type="button"
                    size="sm"
                    variant={windowDays === days ? "default" : "ghost"}
                    aria-pressed={windowDays === days}
                    onClick={() => setWindowDays(days)}
                    className="h-7 px-3 text-xs"
                  >
                    {days} days
                  </Button>
                ))}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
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
              <div className="grid gap-5 lg:grid-cols-[1.08fr_0.92fr]">
                <Skeleton className="h-[340px] rounded-xl" />
                <Skeleton className="h-[340px] rounded-xl" />
              </div>
            </div>
          ) : null}

          {snapshot && summary && specs && tolerances ? (
            <>
              <section
                aria-label="Stockpile summary"
                aria-busy={loading}
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Stockpile on hand
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(summary.stockpileMT)}{" "}
                      <span className="text-sm font-medium text-muted-foreground">
                        MT
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Ledger closing balance · {summary.movementCount}{" "}
                      movement{summary.movementCount === 1 ? "" : "s"} in{" "}
                      {snapshot.windowDays}d
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Opening {fmt(summary.ledgerOpeningMT)} MT → net{" "}
                      {fmtSigned(summary.windowNetMT)} MT → closing{" "}
                      {fmt(summary.ledgerClosingMT)} MT
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Today&rsquo;s net movement
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmtSigned(summary.todayNetMT)} MT
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Crushed in {fmt(summary.crushedMTToday)} MT · loaded out{" "}
                      {fmt(summary.bargeLoadedMTToday)} MT
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Weighed today {fmt(summary.weighedMTToday)} MT across the
                      weighbridge
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Weighbridge check
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {fmtSigned(summary.weighbridgeVarianceMT)}
                        <span className="text-sm font-medium text-muted-foreground">
                          {" "}
                          MT
                        </span>
                      </p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          summary.weighbridgeWithinTolerance
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                        )}
                      >
                        {summary.weighbridgeWithinTolerance
                          ? `Within ±${tolerances.weighbridgePct}%`
                          : `Outside ±${tolerances.weighbridgePct}%`}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Weighed {fmt(summary.weighedMTToday)} vs crushed{" "}
                      {fmt(summary.crushedMTToday)} MT ·{" "}
                      {fmtSigned(summary.weighbridgeVariancePct, 2)}% signed
                      variance
                    </p>
                    <p
                      className={cn(
                        "mt-auto text-[11px]",
                        summary.draftWithinTolerance
                          ? "text-muted-foreground"
                          : "text-red-700 dark:text-red-300"
                      )}
                    >
                      Draft survey variance {summary.draftSurveyVariancePct}% vs{" "}
                      {tolerances.draftSurveyPct}% tolerance ·{" "}
                      {summary.draftWithinTolerance ? "within" : "outside"}
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Quality vs spec
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {latestAssessment
                          ? `${latestAssessment.passed}/${latestAssessment.total}`
                          : "—"}
                      </p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          latestAssessment?.allPass
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                        )}
                      >
                        {latestAssessment
                          ? latestAssessment.allPass
                            ? "Latest pass"
                            : `${latestAssessment.total - latestAssessment.passed} breach`
                          : "No sample"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      GAR {fmt(summary.latestGAR)} · TM{" "}
                      {summary.latestMoisturePct.toFixed(1)}% · Ash{" "}
                      {summary.latestAshPct.toFixed(1)}% · TS{" "}
                      {summary.latestSulphurPct.toFixed(2)}%
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      {latestSample
                        ? `Latest ${latestSample.sampleSource.toLowerCase()} sample · `
                        : "No sample in window · "}
                      {snapshot.qualityBreachCount} historical breach
                      {snapshot.qualityBreachCount === 1 ? "" : "es"} across{" "}
                      {qualitySamples.length} samples
                    </p>
                  </CardContent>
                </Card>
              </section>

              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-heading text-xl font-semibold tracking-tight">
                      Material balance
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Opening + receipts + adjustments − loads = closing. Running
                      balances come straight from the stockpile ledger.
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Balance tied to the port stockpile figure in{" "}
                    <span className="font-medium text-foreground">
                      port_metrics
                    </span>
                  </p>
                </div>

                <div className="grid gap-5 lg:grid-cols-[1.08fr_0.92fr]">
                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <CardTitle className="text-base">
                            Stockpile ledger
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Newest first · {movements.length} movement
                            {movements.length === 1 ? "" : "s"} in{" "}
                            {snapshot.windowDays} days
                          </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <Badge variant="outline" className="text-[10px]">
                            Ledger · {snapshot.windowDays} days
                          </Badge>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={exportLedgerCsv}
                            disabled={ledgerNewestFirst.length === 0}
                            className="gap-1.5 text-[11px]"
                            title="Download the ledger window as CSV with signed tonnes and running balance"
                          >
                            <DownloadIcon className="size-3.5" />
                            Export CSV
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="max-h-[430px] overflow-auto">
                        <Table>
                          <TableHeader className="sticky top-0 z-10 bg-card">
                            <TableRow>
                              <TableHead className="pl-5">When</TableHead>
                              <TableHead>Movement</TableHead>
                              <TableHead className="text-right">
                                Qty MT
                              </TableHead>
                              <TableHead className="pr-5 text-right">
                                Balance MT
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {ledgerNewestFirst.length === 0 ? (
                              <TableRow>
                                <TableCell
                                  colSpan={4}
                                  className="px-5 py-10 text-center text-xs text-muted-foreground"
                                >
                                  No stockpile movements in this window.
                                </TableCell>
                              </TableRow>
                            ) : (
                              ledgerNewestFirst.map((movement) => (
                                <TableRow key={movement.id}>
                                  <TableCell className="pl-5 align-top text-xs whitespace-nowrap text-muted-foreground">
                                    {formatDateTime(movement.occurredAt)}
                                  </TableCell>
                                  <TableCell className="align-top">
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px]",
                                        MOVEMENT_BADGE_CLASS[
                                          movement.movementType
                                        ]
                                      )}
                                    >
                                      {movement.movementType}
                                    </Badge>
                                    <p className="mt-1.5 text-xs font-medium">
                                      {movement.reference}
                                    </p>
                                    <p className="text-[10.5px] leading-snug text-muted-foreground">
                                      {movement.description}
                                    </p>
                                  </TableCell>
                                  <TableCell
                                    className={cn(
                                      "text-right align-top text-xs font-medium tabular-nums",
                                      movement.quantityMT > 0
                                        ? "text-emerald-700 dark:text-emerald-400"
                                        : "text-rose-700 dark:text-rose-400"
                                    )}
                                  >
                                    {fmtSigned(movement.quantityMT, 2)}
                                  </TableCell>
                                  <TableCell className="pr-5 text-right align-top text-xs font-semibold tabular-nums">
                                    {fmtMT2(movement.balanceAfterMT)}
                                  </TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      </div>
                      <div className="border-t border-border/60 px-5 py-2.5 text-[11px] text-muted-foreground">
                        Showing newest first · scroll within the table for older
                        movements
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <CardTitle className="text-base">
                        Balance path
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Running balance across ledger movements ·{" "}
                        {snapshot.windowDays}-day window (event sequence)
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-5">
                      <StockpileBalanceChart movements={movements} />
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-full bg-amber-600" />
                          Ledger balance
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-full bg-violet-600" />
                          Adjustment
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3 border-t border-border/60 pt-4 text-center">
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                            Receipts
                          </p>
                          <p className="mt-1 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                            +{fmt(summary.windowReceiptsMT)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                            Adjustments
                          </p>
                          <p
                            className={cn(
                              "mt-1 text-sm font-semibold tabular-nums",
                              summary.windowAdjustmentsMT >= 0
                                ? "text-violet-700 dark:text-violet-300"
                                : "text-rose-700 dark:text-rose-400"
                            )}
                          >
                            {fmtSigned(summary.windowAdjustmentsMT)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                            Loads
                          </p>
                          <p className="mt-1 text-sm font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                            −{fmt(summary.windowLoadsMT)}
                          </p>
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {fmt(summary.ledgerOpeningMT)} opening +{" "}
                        {fmt(summary.windowReceiptsMT)} receipts{" "}
                        {summary.windowAdjustmentsMT >= 0 ? "+" : "−"}{" "}
                        {fmt(Math.abs(summary.windowAdjustmentsMT))} adjustments
                        − {fmt(summary.windowLoadsMT)} loads ={" "}
                        {fmt(summary.ledgerClosingMT)} MT closing.
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-heading text-xl font-semibold tracking-tight">
                      Coal quality vs export spec
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Latest stockpile sample and historical GAR trend against
                      illustrative contract thresholds — not a real buyer
                      contract.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      GAR ≥ {fmt(specs.garMin)} kcal/kg · TM ≤{" "}
                      {specs.moistureMax.toFixed(1)}% · Ash ≤{" "}
                      {specs.ashMax.toFixed(1)}% · Sulphur ≤{" "}
                      {specs.sulphurMax.toFixed(2)}%
                    </Badge>
                    <SampleDialog
                      canRecord={canAdjust && summary !== undefined}
                      onUpdated={reloadSnapshot}
                    />
                  </div>
                </div>

                <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <CardTitle className="text-base">
                        Spec compliance
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {latestSample
                          ? `${latestSample.sampleSource} sample · ${latestSample.reference} · ${formatDateTime(latestSample.sampledAt)}`
                          : "No quality sample inside this window"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 p-5">
                      {latestAssessment ? (
                        <>
                          {latestAssessment.results.map((result) => (
                            <div
                              key={result.key}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3.5 py-3"
                            >
                              <div className="space-y-0.5">
                                <p className="text-sm font-medium">
                                  {result.label}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  Spec {fmtSpecThreshold(result)} · headroom{" "}
                                  {fmtSpecMargin(result)}
                                </p>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <span className="text-sm font-semibold tabular-nums">
                                  {fmtSpecActual(result)}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px]",
                                    result.pass
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                                  )}
                                >
                                  {result.pass ? (
                                    <>
                                      <CheckCircle2Icon className="size-3" />
                                      Pass
                                    </>
                                  ) : (
                                    <>
                                      <CircleAlertIcon className="size-3" />
                                      Fail
                                    </>
                                  )}
                                </Badge>
                              </div>
                            </div>
                          ))}
                          <p
                            className={cn(
                              "text-[11px] leading-relaxed",
                              latestAssessment.allPass
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-red-700 dark:text-red-300"
                            )}
                          >
                            {latestAssessment.allPass
                              ? "Latest sample meets all four illustrative export specs."
                              : "Latest sample breaches at least one illustrative export spec; review blending before loading."}
                          </p>
                        </>
                      ) : (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                          No quality samples in this window. Choose a wider
                          window to inspect historical samples.
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <CardTitle className="text-base">
                            GAR trend
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Composite samples in the {snapshot.windowDays}-day
                            window against the {fmt(specs.garMin)} GAR floor
                          </CardDescription>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 text-[10px]",
                            snapshot.qualityBreachCount === 0
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                          )}
                        >
                          {snapshot.qualityBreachCount} breach
                          {snapshot.qualityBreachCount === 1 ? "" : "es"}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 p-5">
                      <QualityTrendChart
                        samples={qualitySamples}
                        minGar={specs.garMin}
                      />
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-full bg-amber-600" />
                          GAR sample
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-full bg-red-500" />
                          Below spec
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block h-0 w-4 border-t border-dashed border-red-500/70" />
                          Min {fmt(specs.garMin)} GAR
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {snapshot.qualityBreachCount === 0
                          ? "No samples breached spec inside this window; latest stockpile sample carries " +
                            fmt(summary.latestGAR) +
                            " GAR."
                          : `${snapshot.qualityBreachCount} of ${qualitySamples.length} samples inside this window fell below the GAR floor; the latest sample carries ${fmt(summary.latestGAR)} GAR.`}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <Card className="gap-0 py-0!">
                  <CardHeader className="border-b border-border/70 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <CardTitle className="text-base">
                          Quality samples
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Newest first · {qualitySamples.length} sample
                          {qualitySamples.length === 1 ? "" : "s"} in{" "}
                          {snapshot.windowDays} days · stored in{" "}
                          coal_quality_samples
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Badge variant="outline" className="text-[10px]">
                          {snapshot.qualityBreachCount} breach
                          {snapshot.qualityBreachCount === 1 ? "" : "es"} in window
                        </Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={exportSamplesCsv}
                          disabled={qualitySamples.length === 0}
                          className="gap-1.5 text-[11px]"
                          title="Download coal quality samples with GAR/moisture/ash/sulphur and spec pass counts"
                        >
                          <DownloadIcon className="size-3.5" />
                          Export CSV
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="max-h-[390px] overflow-auto">
                      <Table>
                        <TableHeader className="sticky top-0 z-10 bg-card">
                          <TableRow>
                            <TableHead className="pl-5">Sample</TableHead>
                            <TableHead>When</TableHead>
                            <TableHead>Source</TableHead>
                            <TableHead className="text-right">GAR kcal/kg</TableHead>
                            <TableHead className="text-right">TM %</TableHead>
                            <TableHead className="text-right">Ash %</TableHead>
                            <TableHead className="text-right">Sulphur %</TableHead>
                            <TableHead className="pr-5 text-right">
                              Spec
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {qualitySamples.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={8}
                                className="px-5 py-10 text-center text-xs text-muted-foreground"
                              >
                                No quality samples in this window.
                              </TableCell>
                            </TableRow>
                          ) : (
                            qualitySamples.map((sample) => {
                              const assessment = assessCoalQuality(sample);
                              return (
                                <TableRow key={sample.id}>
                                  <TableCell className="max-w-[280px] pl-5 align-top">
                                    <p className="text-xs font-medium">
                                      {sample.reference}
                                    </p>
                                    <p className="text-[10.5px] leading-snug text-muted-foreground">
                                      {sample.notes || "No remarks"}
                                    </p>
                                  </TableCell>
                                  <TableCell className="align-top text-xs whitespace-nowrap text-muted-foreground">
                                    {formatDateTime(sample.sampledAt)}
                                  </TableCell>
                                  <TableCell className="align-top">
                                    <Badge
                                      variant="outline"
                                      className="text-[10px]"
                                    >
                                      {sample.sampleSource}
                                    </Badge>
                                  </TableCell>
                                  <TableCell
                                    className={cn(
                                      "text-right align-top text-xs tabular-nums",
                                      sample.garKcal < specs.garMin &&
                                        "font-semibold text-red-700 dark:text-red-400"
                                    )}
                                  >
                                    {fmt(sample.garKcal)}
                                  </TableCell>
                                  <TableCell
                                    className={cn(
                                      "text-right align-top text-xs tabular-nums",
                                      sample.moisturePct > specs.moistureMax &&
                                        "font-semibold text-red-700 dark:text-red-400"
                                    )}
                                  >
                                    {sample.moisturePct.toFixed(1)}
                                  </TableCell>
                                  <TableCell
                                    className={cn(
                                      "text-right align-top text-xs tabular-nums",
                                      sample.ashPct > specs.ashMax &&
                                        "font-semibold text-red-700 dark:text-red-400"
                                    )}
                                  >
                                    {sample.ashPct.toFixed(1)}
                                  </TableCell>
                                  <TableCell
                                    className={cn(
                                      "text-right align-top text-xs tabular-nums",
                                      sample.sulphurPct > specs.sulphurMax &&
                                        "font-semibold text-red-700 dark:text-red-400"
                                    )}
                                  >
                                    {sample.sulphurPct.toFixed(2)}
                                  </TableCell>
                                  <TableCell className="pr-5 text-right align-top">
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px]",
                                        assessment.allPass
                                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                          : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                                      )}
                                    >
                                      {assessment.allPass
                                        ? "Pass"
                                        : `${assessment.total - assessment.passed} fail`}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </section>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Ledger movements and quality samples are seeded demo evidence; no
                live weighbridge, survey lab or tug feed is connected. Manual
                adjustments require the{" "}
                <span className="font-medium text-foreground">port:update</span>{" "}
                permission, update{" "}
                <span className="font-medium text-foreground">
                  port_metrics.stockpile_mt
                </span>{" "}
                and the ledger in one transaction, and write{" "}
                <span className="font-medium text-foreground">audit_log</span>.
                Tolerance thresholds and export specs are illustrative (±
                {tolerances.weighbridgePct}% weighbridge, ±
                {tolerances.draftSurveyPct}% draft survey).
              </p>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
