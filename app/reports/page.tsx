"use client";

import { useMemo, useState, useEffect } from "react";
import {
  CalendarDaysIcon,
  ClipboardCopyIcon,
  FileBarChartIcon,
  Loader2Icon,
  PrinterIcon,
  RefreshCwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
import { useOps } from "@/components/ops-provider";
import HandoverSheet from "@/components/reports/handover-sheet";
import { HandoverSignoff } from "@/components/reports/handover-signoff";
import {
  FuelTrendChart,
  ProductionTrendChart,
} from "@/components/reports/performance-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SHIFTS, type ShiftId } from "@/lib/fleet-data";
import {
  FUEL_LIMIT_L_PER_MT,
  formatHandoverText,
  type HandoverReport,
  type PerformanceReport,
  type PerformanceShiftFilter,
  type PerformanceWindow,
} from "@/lib/reporting";
import { cn } from "@/lib/utils";

interface ReportsResponse {
  generatedAt: string;
  filters: {
    windowDays: PerformanceWindow;
    shift: PerformanceShiftFilter;
    handoverShift: ShiftId;
  };
  performance: PerformanceReport;
  handover: HandoverReport;
}

function fmtNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function csvCell(value: string | number): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadDailyCsv(
  performance: PerformanceReport,
  windowDays: PerformanceWindow,
  shiftFilter: PerformanceShiftFilter
) {
  const header = [
    "date",
    "coal_mt",
    "target_mt",
    "attainment_pct",
    "day_coal_mt",
    "night_coal_mt",
    "fuel_liters",
    "fuel_l_per_mt",
    "avg_cycle_min",
    "availability_pct",
    "anomaly_count",
    "rainfall_mm",
    "downtime_min",
    "diesel_cost_idr",
  ];
  const lines = [
    header.join(","),
    ...performance.daily.map((day) =>
      [
        day.date,
        day.coalMT,
        day.targetMT,
        day.attainmentPct,
        day.dayCoalMT,
        day.nightCoalMT,
        day.fuelLiters,
        day.fuelPerMT,
        day.avgCycleMinutes,
        day.availabilityPct,
        day.anomalyCount,
        day.rainfallMM,
        day.downtimeMinutes,
        day.dieselCostIDR,
      ]
        .map(csvCell)
        .join(",")
    ),
  ];
  const blob = new Blob([`${lines.join("\n")}\n`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mineops-performance-${windowDays}d-${shiftFilter}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { shift } = useOps();
  const [windowDays, setWindowDays] = useState<PerformanceWindow>(7);
  const [perfShift, setPerfShift] = useState<PerformanceShiftFilter>("all");
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          window: String(windowDays),
          shift: perfShift,
          handoverShift: shift.id,
        });
        const response = await fetch(`/api/reports?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status === 401) {
            window.dispatchEvent(new Event("mineops:session-expired"));
          }
          let message = "Could not build the report.";
          try {
            const body = (await response.json()) as { error?: string };
            if (body.error) message = body.error;
          } catch {
            // Non-JSON error body; keep the generic message.
          }
          throw new Error(message);
        }
        const json = (await response.json()) as ReportsResponse;
        if (!cancelled) setData(json);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not build the report."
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
  }, [windowDays, perfShift, shift.id, refreshNonce]);

  const performance = data?.performance;
  const handover = data?.handover;
  const summary = performance?.summary;
  const tableRows = useMemo(
    () => (performance ? performance.daily.slice().reverse() : []),
    [performance]
  );

  const windowLabel = windowDays === 7 ? "Last 7 days" : "Last 30 days";
  const shiftFilterLabel =
    perfShift === "all" ? "Both shifts" : SHIFTS[perfShift].label;

  const deltaTone =
    summary && summary.deltaAttainmentPts !== null
      ? summary.deltaAttainmentPts >= 0
        ? "text-emerald-700 dark:text-emerald-400"
        : "text-red-700 dark:text-red-400"
      : "text-muted-foreground";
  const deltaText =
    summary && summary.previousWindowAttainmentPct !== null && summary.deltaAttainmentPts !== null
      ? `${summary.deltaAttainmentPts >= 0 ? "+" : ""}${summary.deltaAttainmentPts} pts vs prior ${windowDays} days (${summary.previousWindowAttainmentPct}%)`
      : `No prior ${windowDays}-day window to compare`;

  async function copyHandover() {
    if (!handover) return;
    try {
      await navigator.clipboard.writeText(formatHandoverText(handover));
      toast.success("Handover copied", {
        description: "Ready to paste into WhatsApp, email or the shift log.",
      });
    } catch {
      toast.error("Could not copy handover", {
        description: "Use Print / Save PDF instead.",
      });
    }
  }

  function printHandover() {
    if (!handover) return;
    window.print();
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Reports & Handover" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>

      <div data-report-page className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8">
          <div
            data-report-screen
            className="flex flex-wrap items-start justify-between gap-5"
          >
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Reports &amp; Handover
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <FileBarChartIcon className="size-3.5" />
                  Reporting workspace
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Read 7 or 30 days of shift KPIs against plan, then hand over the
                active shift with a print-ready, deterministic report. No
                numbers are invented; the workspace is read-only except the
                handover sign-off section, which writes an immutable snapshot
                and audit_log entry.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyHandover()}
                disabled={!handover}
              >
                <ClipboardCopyIcon />
                Copy handover
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={printHandover}
                disabled={!handover}
              >
                <PrinterIcon />
                Print / Save PDF
              </Button>
            </div>
          </div>

          <div
            data-report-screen
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-card/70 px-4 py-3.5"
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  <CalendarDaysIcon className="size-3.5" />
                  Window
                </span>
                <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5">
                  {([7, 30] as const).map((days) => (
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
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Performance rows
                </span>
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
                      variant={perfShift === value ? "default" : "ghost"}
                      aria-pressed={perfShift === value}
                      onClick={() => setPerfShift(value)}
                      className="h-7 px-3 text-xs"
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] text-muted-foreground">
                Handover shift:{" "}
                <span className="font-medium text-foreground">
                  {shift.label}
                </span>
              </span>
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
          </div>

          {error ? (
            <Card
              data-report-screen
              className="border-red-500/30 bg-red-500/[0.04]"
            >
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                <p className="text-red-800 dark:text-red-300">{error}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRefreshNonce((value) => value + 1)}
                >
                  Retry report
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {!performance && loading ? (
            <div data-report-screen className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[118px] rounded-xl" />
                ))}
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <Skeleton className="h-[310px] rounded-xl" />
                <Skeleton className="h-[310px] rounded-xl" />
              </div>
              <Skeleton className="h-[220px] rounded-xl" />
            </div>
          ) : null}

          {performance && summary && handover ? (
            <>
              <div
                data-report-screen
                aria-busy={loading}
                className="space-y-8"
              >
                <section
                  aria-label="Performance summary"
                  className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                >
                  <Card className="gap-0 py-0!">
                    <CardContent className="space-y-3 p-5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Coal hauled
                      </p>
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {fmtNumber(summary.coalMT)}{" "}
                        <span className="text-sm font-medium text-muted-foreground">
                          MT
                        </span>
                      </p>
                      <Progress
                        value={Math.min(100, summary.attainmentPct)}
                        className="h-1.5"
                      />
                      <p className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
                        <span className="whitespace-nowrap">
                          {summary.attainmentPct}% of{" "}
                          {fmtNumber(summary.targetMT)} MT target
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">
                          {summary.gapMT > 0
                            ? `gap ${fmtNumber(summary.gapMT)} MT`
                            : `surplus ${fmtNumber(summary.surplusMT)} MT`}
                        </span>
                      </p>
                      <p
                        className={cn(
                          "flex items-center gap-1 text-[11px] font-medium",
                          deltaTone
                        )}
                      >
                        {summary.deltaAttainmentPts !== null &&
                        summary.deltaAttainmentPts >= 0 ? (
                          <TrendingUpIcon className="size-3.5" />
                        ) : (
                          <TrendingDownIcon className="size-3.5" />
                        )}
                        {deltaText}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardContent className="space-y-3 p-5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Target met
                      </p>
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {summary.targetMetShifts}
                        <span className="text-lg font-medium text-muted-foreground">
                          /{summary.shiftCount}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        shift records at or above target
                      </p>
                      {summary.bestDay && summary.worstDay ? (
                        <div className="space-y-1 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                          <p>
                            Best day{" "}
                            <span className="font-medium text-foreground">
                              {summary.bestDay.label}
                            </span>{" "}
                            · {summary.bestDay.attainmentPct}%
                          </p>
                          <p>
                            Lowest{" "}
                            <span className="font-medium text-foreground">
                              {summary.worstDay.label}
                            </span>{" "}
                            · {summary.worstDay.attainmentPct}%
                          </p>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardContent className="space-y-3 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Fuel efficiency
                        </p>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            summary.avgFuelLMT > FUEL_LIMIT_L_PER_MT
                              ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                              : summary.daysAboveFuelLimit > 0
                                ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          limit {FUEL_LIMIT_L_PER_MT} L/MT
                        </Badge>
                      </div>
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {summary.avgFuelLMT.toFixed(2)}{" "}
                        <span className="text-sm font-medium text-muted-foreground">
                          L/MT
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        tonne-weighted across{" "}
                        {fmtNumber(summary.coalMT)} MT
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {summary.daysAboveFuelLimit} of {performance.daily.length}{" "}
                        day{performance.daily.length === 1 ? "" : "s"} above the
                        limit ·{" "}
                        {summary.daysWithRain} rain day
                        {summary.daysWithRain === 1 ? "" : "s"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardContent className="space-y-3 p-5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Fleet availability
                      </p>
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {summary.availabilityPct}
                        <span className="text-lg font-medium text-muted-foreground">
                          %
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        average across {summary.shiftCount} shift record
                        {summary.shiftCount === 1 ? "" : "s"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Avg cycle {summary.avgCycleMinutes} min vs 45 min target ·{" "}
                        {summary.anomalies} anomalies ·{" "}
                        {fmtNumber(summary.downtimeMinutes)} downtime min
                      </p>
                    </CardContent>
                  </Card>
                </section>

                <section className="grid gap-5 lg:grid-cols-2">
                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <CardTitle className="text-base">
                            Production vs target
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Daily coal tonnes (orange) against shift targets
                            (grey)
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          {windowLabel} · {shiftFilterLabel}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 px-5 pt-5 pb-5">
                      <ProductionTrendChart daily={performance.daily} />
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-sm bg-amber-500" />
                          Actual coal MT
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-sm bg-muted-foreground/25" />
                          Target MT
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <CardTitle className="text-base">
                            Fuel burn vs limit
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Daily average litres per tonne against the 0.66 L/MT
                            flag limit
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          {summary.avgFuelLMT.toFixed(2)} avg L/MT
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 px-5 pt-5 pb-5">
                      <FuelTrendChart daily={performance.daily} />
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-full bg-amber-500" />
                          Within limit
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block size-2.5 rounded-full bg-red-500" />
                          Above limit
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block h-0 w-4 border-t border-dashed border-red-500/70" />
                          Limit 0.66 L/MT
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </section>

                <section className="grid gap-5 lg:grid-cols-[0.82fr_1.18fr]">
                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <CardTitle className="text-base">
                        Shift lane comparison
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Same window, split by day and night roster
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-5">
                      {performance.shifts.map((lane) => (
                        <div
                          key={lane.shiftId}
                          className="space-y-3 rounded-lg border border-border/70 bg-background/60 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold">{lane.label}</p>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px]",
                                lane.attainmentPct >= 100
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                              )}
                            >
                              {lane.attainmentPct}% attainment
                            </Badge>
                          </div>
                          <Progress
                            value={Math.min(100, lane.attainmentPct)}
                            className="h-1.5"
                          />
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                            <p>
                              Coal (MT){" "}
                              <span className="font-medium text-foreground">
                                {fmtNumber(lane.coalMT)} /{" "}
                                {fmtNumber(lane.targetMT)}
                              </span>
                            </p>
                            <p>
                              Fuel{" "}
                              <span className="font-medium text-foreground">
                                {lane.avgFuelLMT.toFixed(2)} L/MT
                              </span>
                            </p>
                            <p>
                              Cycle{" "}
                              <span className="font-medium text-foreground">
                                {lane.avgCycleMinutes} min
                              </span>
                            </p>
                            <p>
                              Availability{" "}
                              <span className="font-medium text-foreground">
                                {lane.availabilityPct}%
                              </span>
                            </p>
                            <p>
                              Target met{" "}
                              <span className="font-medium text-foreground">
                                {lane.targetMetShifts}/{lane.shiftCount} shifts
                              </span>
                            </p>
                            <p>
                              Rain avg{" "}
                              <span className="font-medium text-foreground">
                                {lane.avgRainfallMM} mm
                              </span>
                            </p>
                          </div>
                        </div>
                      ))}
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Fuel is total litres divided by coal tonnes in the
                        selected rows; average cycle is weighted by tonnes;
                        availability is active ÷ total units. No rows are
                        excluded for rain or downtime.
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <CardTitle className="text-base">
                            Daily performance log
                          </CardTitle>
                          <CardDescription className="text-xs">
                            {performance.daily.length} daily aggregate
                            {performance.daily.length === 1 ? "" : "s"} ·
                            newest first · from {performance.windowStart} to{" "}
                            {performance.windowEnd}
                          </CardDescription>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            downloadDailyCsv(performance, windowDays, perfShift)
                          }
                          disabled={performance.daily.length === 0}
                          className="text-xs"
                        >
                          Export CSV
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="max-h-[420px] overflow-auto">
                        <Table>
                          <TableHeader className="sticky top-0 z-10 bg-card">
                            <TableRow>
                              <TableHead className="pl-5">Date</TableHead>
                              <TableHead className="text-right">
                                Coal MT
                              </TableHead>
                              <TableHead className="text-right">
                                Target
                              </TableHead>
                              <TableHead className="text-right">
                                Attain.
                              </TableHead>
                              <TableHead className="text-right">L/MT</TableHead>
                              <TableHead className="text-right">
                                Cycle
                              </TableHead>
                              <TableHead className="pr-5 text-right">
                                Avail.
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {tableRows.map((day) => (
                              <TableRow key={day.date}>
                                <TableCell className="pl-5 text-xs font-medium">
                                  {day.label}
                                  <span className="ml-2 text-[10px] font-normal text-muted-foreground">
                                    {day.date.slice(5)}
                                  </span>
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {fmtNumber(day.coalMT)}
                                </TableCell>
                                <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                                  {fmtNumber(day.targetMT)}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    "text-right text-xs font-medium tabular-nums",
                                    day.attainmentPct >= 100
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-amber-800 dark:text-amber-300"
                                  )}
                                >
                                  {day.attainmentPct}%
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    "text-right text-xs tabular-nums",
                                    day.fuelPerMT > FUEL_LIMIT_L_PER_MT
                                      ? "font-medium text-red-700 dark:text-red-400"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  {day.fuelPerMT.toFixed(2)}
                                </TableCell>
                                <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                                  {day.avgCycleMinutes} min
                                </TableCell>
                                <TableCell className="pr-5 text-right text-xs text-muted-foreground tabular-nums">
                                  {day.availabilityPct}%
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                </section>
              </div>

              <HandoverSignoff
                key={shift.id}
                shiftId={shift.id}
                shiftLabel={shift.label}
              />

              <div
                data-report-screen
                className="flex flex-wrap items-end justify-between gap-3 pt-2"
              >
                <div className="space-y-1">
                  <h2 className="font-heading text-xl font-semibold tracking-tight">
                    Shift handover
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Built from the live{" "}
                    <span className="font-medium text-foreground">
                      {shift.label}
                    </span>{" "}
                    snapshot for{" "}
                    <span className="font-medium text-foreground">
                      {handover.preparedBy.name}
                    </span>
                    . Print / Save PDF outputs an A4 handover; the digital
                    sign-off above stores the locked snapshot in Postgres and
                    audit_log.
                  </p>
                </div>
                <Badge variant="outline" className="gap-1.5 text-[10px]">
                  <PrinterIcon className="size-3" />
                  Print-ready · A4
                </Badge>
              </div>

              <HandoverSheet report={handover} />
            </>
          ) : null}

        </div>
      </div>
    </>
  );
}
