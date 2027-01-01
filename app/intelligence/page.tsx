"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BrainCircuitIcon,
  CircleCheckIcon,
  CopyIcon,
  FuelIcon,
  GaugeIcon,
  InfoIcon,
  Loader2Icon,
  RouteIcon,
  SaveIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TargetIcon,
  TriangleAlertIcon,
  WrenchIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ShiftId } from "@/lib/fleet-data";
import type {
  OpsIntelligence,
  RecoveryRecommendation,
  RiskBand,
  RouteEfficiency,
  UnitRiskAssessment,
} from "@/lib/ops-intelligence";
import { cn } from "@/lib/utils";

interface IntelligenceResponse {
  shiftId: ShiftId;
  generatedAt: string;
  intelligence: OpsIntelligence;
  logged?: boolean;
}

const BAND_BADGE: Record<RiskBand, string> = {
  Critical:
    "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Watch: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Normal: "border-border bg-muted text-muted-foreground",
};

const BAND_BAR: Record<RiskBand, string> = {
  Critical: "bg-red-600",
  High: "bg-amber-500",
  Watch: "bg-sky-500",
  Normal: "bg-emerald-600/60",
};

const ROUTE_BADGE: Record<RouteEfficiency["status"], string> = {
  Balanced:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Watch: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  "Fuel risk":
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Bottleneck:
    "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
};

const RECOMMENDATION_BADGE: Record<
  RecoveryRecommendation["urgency"],
  string
> = {
  Now: "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
  "24h":
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  "This shift":
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  "This week": "border-border bg-muted text-muted-foreground",
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
}

function prettyRoute(route: string): string {
  return route.replace(/ -> /g, " → ");
}

function formatMillions(value: number, digits = 2): string {
  return `Rp ${(value / 1_000_000).toFixed(digits)}M`;
}

function RiskCard({ risk }: { risk: UnitRiskAssessment }) {
  return (
    <Card
      className={cn(
        "gap-0 py-0!",
        risk.band === "Critical" && "border-red-500/35",
        risk.band === "High" && "border-amber-500/35"
      )}
    >
      <CardHeader className="border-b py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              {risk.unitId}
              <Badge variant="outline" className={cn("text-[10px]", BAND_BADGE[risk.band])}>
                {risk.band}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              {risk.model} · {risk.type} ·{" "}
              <span className="whitespace-nowrap">{prettyRoute(risk.route)}</span>
            </CardDescription>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-2xl leading-none font-semibold tabular-nums">
              {risk.score}
              <span className="text-xs font-medium text-muted-foreground">
                /100
              </span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {risk.horizon}
            </p>
          </div>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", BAND_BAR[risk.band])}
            style={{ width: `${risk.score}%` }}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-3 py-3.5">
        <div className="space-y-1.5">
          {risk.drivers.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active risk drivers on this snapshot.
            </p>
          ) : (
            risk.drivers.map((driver) => (
              <div
                key={driver.code}
                className="flex items-start justify-between gap-2 text-xs"
              >
                <p className="min-w-0 text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {driver.label}
                  </span>{" "}
                  — {driver.detail}
                </p>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">
                  +{driver.points}
                </span>
              </div>
            ))
          )}
        </div>
        <div className="rounded-lg border bg-muted/30 p-2.5 text-xs">
          <p className="font-medium text-foreground">Recommended action</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            {risk.recommendedAction}
          </p>
        </div>
        {risk.activeWorkOrderIds.length > 0 ||
        risk.openFieldCheckCodes.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {risk.activeWorkOrderIds.map((id) => (
              <Badge
                key={id}
                variant="outline"
                className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
              >
                <WrenchIcon className="size-3" />
                {id}
              </Badge>
            ))}
            {risk.openFieldCheckCodes.map((code) => (
              <Badge key={code} variant="outline" className="text-[10px]">
                {code}
              </Badge>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function IntelligencePage() {
  const { state } = useOps();
  const { user } = useAuth();
  const shiftId = state.shiftId;
  const [data, setData] = useState<IntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showNormal, setShowNormal] = useState(false);
  const [logging, setLogging] = useState(false);
  const [idlePct, setIdlePct] = useState(100);
  const [fuelPct, setFuelPct] = useState(100);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      fetch(`/api/intelligence?shift=${shiftId}`, { cache: "no-store" })
        .then(async (response) => {
          if (response.status === 401) {
            window.dispatchEvent(new Event("mineops:session-expired"));
            return;
          }
          const payload = (await response.json().catch(() => null)) as
            | IntelligenceResponse
            | { error?: string }
            | null;
          if (!response.ok || !payload || !("intelligence" in payload)) {
            throw new Error(
              (payload as { error?: string } | null)?.error ??
                "Could not load operations intelligence"
            );
          }
          if (!active) return;
          setData(payload as IntelligenceResponse);
          setError(null);
          setLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : "Could not load operations intelligence"
          );
          setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [shiftId, reloadKey]);

  async function handleLogAssessment() {
    if (logging) return;
    setLogging(true);
    try {
      const response = await fetch("/api/intelligence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shiftId }),
      });
      const payload = (await response.json().catch(() => null)) as
        | IntelligenceResponse
        | { error?: string }
        | null;
      if (response.status === 401) {
        window.dispatchEvent(new Event("mineops:session-expired"));
        throw new Error("Your session has expired. Sign in again.");
      }
      if (!response.ok || !payload || !("intelligence" in payload)) {
        throw new Error(
          (payload as { error?: string } | null)?.error ??
            "Could not log assessment"
        );
      }
      setData(payload as IntelligenceResponse);
      toast.success("Assessment logged", {
        description: `${payload.intelligence.model.version} · telemetry updated in AI Governance`,
      });
    } catch (err) {
      toast.error("Assessment not logged", {
        description:
          err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setLogging(false);
    }
  }

  async function handleCopyBrief() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.intelligence.brief);
      toast.success("Brief copied to clipboard");
    } catch {
      toast.error("Could not copy brief", {
        description: "Select the brief text and copy it manually.",
      });
    }
  }

  const stale = data !== null && data.shiftId !== shiftId;
  const intel = data?.intelligence ?? null;
  const prod = intel?.production ?? null;
  const topRisk = intel?.maintenance[0] ?? null;
  const elevatedRisks =
    intel?.maintenance.filter((risk) => risk.score >= 25) ?? [];
  const normalRisks =
    intel?.maintenance.filter((risk) => risk.score < 25) ?? [];

  const idleRecoveredMT = prod
    ? Math.round((prod.idleRecoveryMT * idlePct) / 100)
    : 0;
  const projectedMT = prod ? prod.actualMT + idleRecoveredMT : 0;
  const projectedPct =
    prod && prod.targetMT > 0
      ? Math.round((projectedMT / prod.targetMT) * 100)
      : 0;
  const remainingGapMT = prod ? Math.max(0, prod.targetMT - projectedMT) : 0;
  const remainingTrips =
    prod && remainingGapMT > 0 && prod.avgPayloadMT > 0
      ? Math.ceil(remainingGapMT / prod.avgPayloadMT)
      : 0;
  const fuelSavedPerShift = prod
    ? Math.round((prod.fuelExcessCostIDR * fuelPct) / 100)
    : 0;
  const fuelSaved60 = fuelSavedPerShift * 60;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Ops Intelligence" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Ops Intelligence
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <SparklesIcon className="size-3.5" />
                  Explainable baseline v1
                </Badge>
                <Badge variant="outline" className="text-[10px]">
                  Not a trained ML model
                </Badge>
              </div>
              <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Predictive-maintenance risk, hauling efficiency and production
                recovery computed from the live shift snapshot. Every score
                shows its drivers and weights; human review stays in the loop.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setReloadKey((key) => key + 1);
                }}
                disabled={loading}
              >
                <GaugeIcon />
                Refresh
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyBrief()}
                disabled={!intel}
              >
                <CopyIcon />
                Copy brief
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleLogAssessment()}
                disabled={!intel || logging}
              >
                {logging ? (
                  <Loader2Icon className="animate-spin" />
                ) : (
                  <SaveIcon />
                )}
                {logging ? "Logging…" : "Log assessment"}
              </Button>
            </div>
          </div>

          {loading || stale ? (
            <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
              Computing predictive maintenance and hauling recovery…
            </div>
          ) : error || !intel || !prod ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <TriangleAlertIcon className="size-6 text-destructive" />
                <p className="text-sm font-medium text-destructive">
                  {error ?? "Operations intelligence is unavailable."}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    setReloadKey((key) => key + 1);
                  }}
                >
                  Retry assessment
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <section
                aria-label="Operations intelligence summary"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card>
                  <CardHeader>
                    <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                      <TriangleAlertIcon className="size-3.5" />
                      Highest maintenance risk
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums">
                      {topRisk ? topRisk.unitId : "—"}{" "}
                      <span className="text-base font-medium text-muted-foreground">
                        {topRisk ? `${topRisk.score}/100` : ""}
                      </span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {topRisk ? (
                        <>
                          <Badge
                            variant="outline"
                            className={cn("text-[10px]", BAND_BADGE[topRisk.band])}
                          >
                            {topRisk.band}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {topRisk.horizon}
                          </span>
                        </>
                      ) : null}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                      {topRisk?.drivers[0]
                        ? `${topRisk.drivers[0].label}: ${topRisk.drivers[0].detail}`
                        : "No elevated risk on this snapshot."}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                      <TargetIcon className="size-3.5" />
                      Gap to production target
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums">
                      {prod.gapMT > 0
                        ? `${prod.gapMT.toLocaleString()} MT`
                        : "Target met"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {prod.actualMT.toLocaleString()} /{" "}
                      {prod.targetMT.toLocaleString()} MT ({prod.progressPct}%)
                      {prod.gapMT > 0 && prod.tripsToTarget > 0
                        ? ` · ≈ ${prod.tripsToTarget} extra trips at ${prod.avgPayloadMT} MT avg payload`
                        : ""}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                      <RouteIcon className="size-3.5" />
                      Idle recovery equivalent
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      +{prod.idleRecoveryMT.toLocaleString()} MT
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {prod.bottleneckUnit
                        ? `${prod.bottleneckUnit.idleMinutes} min idle on ${prod.bottleneckUnit.unitId} · ${prod.bottleneckUnit.route}`
                        : "No truck at ≥ 60 min idle"}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                      <FuelIcon className="size-3.5" />
                      Fuel excess at risk
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums text-amber-800 dark:text-amber-300">
                      {formatMillions(prod.fuelExcessCostIDR)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        / shift
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {prod.fuelExcessLiters.toLocaleString()} L above baseline ·{" "}
                      {prod.flaggedFuelUnits.length} truck
                      {prod.flaggedFuelUnits.length === 1 ? "" : "s"} · ≈{" "}
                      {formatMillions(prod.fuelExcessCost60ShiftsIDR, 1)} / 60
                      shifts illustrative
                    </p>
                  </CardContent>
                </Card>
              </section>

              <Card className="gap-0 py-0!">
                <CardHeader className="border-b py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                        <SparklesIcon className="size-4 text-amber-700 dark:text-amber-300" />
                        AI operations brief
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {intel.model.version}
                        </Badge>
                      </CardTitle>
                      <CardDescription>
                        Deterministic brief generated from the signed-in live
                        snapshot. Logging it appends an ai_events telemetry row
                        visible to the Manager in AI Governance.
                      </CardDescription>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Computed{" "}
                      {data?.generatedAt ? formatWhen(data.generatedAt) : "just now"}{" "}
                      WITA · {user?.name ?? "demo user"}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="py-4">
                  <pre className="max-h-72 overflow-y-auto rounded-lg border bg-muted/30 p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                    {intel.brief}
                  </pre>
                </CardContent>
              </Card>

              <section aria-label="Predictive maintenance" className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div className="space-y-1">
                    <h2 className="font-heading text-lg font-semibold tracking-tight">
                      Predictive maintenance
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Elevated risk units (score ≥ 25). Each score is the capped
                      sum of the listed drivers — transparent baseline v1, not a
                      failure probability.
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {elevatedRisks.length} of {intel.maintenance.length} units
                    need attention
                  </Badge>
                </div>
                {elevatedRisks.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                      <CircleCheckIcon className="size-6 text-emerald-600" />
                      <p className="text-sm font-medium">
                        No elevated maintenance risk on this snapshot
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Routine P2H and service monitoring remain active.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {elevatedRisks.map((risk) => (
                      <RiskCard key={risk.unitId} risk={risk} />
                    ))}
                  </div>
                )}
                {normalRisks.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        {normalRisks
                          .map((risk) => `${risk.unitId} ${risk.score}`)
                          .join(" · ")}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowNormal((value) => !value)}
                      >
                        {showNormal
                          ? "Hide normal units"
                          : `Show ${normalRisks.length} normal units`}
                      </Button>
                    </div>
                    {showNormal ? (
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {normalRisks.map((risk) => (
                          <RiskCard key={risk.unitId} risk={risk} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>

              <section aria-label="Hauling efficiency and recovery" className="space-y-3">
                <div className="space-y-1">
                  <h2 className="font-heading text-lg font-semibold tracking-tight">
                    Hauling efficiency &amp; production recovery
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Route bottlenecks, idle-to-trips capacity and a what-if
                    planner. Recovery figures are illustrative capacity
                    equivalents, not guarantees.
                  </p>
                </div>
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <RouteIcon className="size-4" />
                        Route efficiency
                      </CardTitle>
                      <CardDescription>
                        Target cycle {prod.cycleTargetMinutes} min · average
                        truck cycle {prod.avgCycleMinutes} min · average payload{" "}
                        {prod.avgPayloadMT} MT
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {prod.routes.map((route) => (
                        <div
                          key={route.route}
                          className="space-y-2 rounded-lg border p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium">
                              {prettyRoute(route.route)}
                            </p>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px]",
                                ROUTE_BADGE[route.status]
                              )}
                            >
                              {route.status}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                            <div>
                              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                Payload
                              </p>
                              <p className="font-medium tabular-nums">
                                {route.payloadMT.toLocaleString()} MT
                                <span className="font-normal text-muted-foreground">
                                  {" "}
                                  · {route.trips} trips
                                </span>
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                Fuel rate
                              </p>
                              <p className="font-medium tabular-nums">
                                {route.fuelRate.toFixed(2)} L/MT
                              </p>
                              <p
                                className={cn(
                                  "text-[11px] tabular-nums",
                                  route.variancePct > 15
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-muted-foreground"
                                )}
                              >
                                {route.variancePct >= 0 ? "+" : ""}
                                {route.variancePct}% vs {route.baselineRate.toFixed(2)}{" "}
                                baseline
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                Avg cycle
                              </p>
                              <p className="font-medium tabular-nums">
                                {route.avgCycleMinutes > 0
                                  ? `${route.avgCycleMinutes} min`
                                  : "—"}
                                {route.avgCycleMinutes > prod.cycleTargetMinutes ? (
                                  <span className="ml-1 text-amber-800 dark:text-amber-300">
                                    +{route.avgCycleMinutes - prod.cycleTargetMinutes}{" "}
                                    min
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                Idle
                              </p>
                              <p className="font-medium tabular-nums">
                                {route.idleMinutes} min
                                {route.flaggedTruckIds.length > 0 ? (
                                  <span className="block text-[11px] font-normal text-muted-foreground">
                                    flag: {route.flaggedTruckIds.join(", ")}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                        <InfoIcon className="mt-0.5 size-3 shrink-0" />
                        Fuel variance is route-weighted; individual trucks are
                        flagged at +15% above their own baseline. Route idle is
                        the sum of all trucks; recovery counts only trucks at
                        ≥ 60 min idle.
                      </p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <SlidersHorizontalIcon className="size-4" />
                        Recovery simulator
                      </CardTitle>
                      <CardDescription>
                        What-if sensitivity on the current snapshot. Move the
                        levers to see the capacity equivalent and fuel recovery.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <label
                            htmlFor="idle-recovery"
                            className="font-medium text-foreground"
                          >
                            Idle time recovered
                          </label>
                          <span className="font-mono text-muted-foreground">
                            {idlePct}% · +{idleRecoveredMT} MT
                          </span>
                        </div>
                        <input
                          id="idle-recovery"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={idlePct}
                          onChange={(e) => setIdlePct(Number(e.target.value))}
                          className="w-full accent-amber-600"
                          aria-valuetext={`${idlePct}% idle recovered`}
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Base recovery: {prod.idleRecoveryMT} MT across{" "}
                          {prod.idleRecoveryUnits.length} truck
                          {prod.idleRecoveryUnits.length === 1 ? "" : "s"} at ≥ 60
                          min idle ({prod.idleRecoveryTrips} trips equivalent).
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <label
                            htmlFor="fuel-recovery"
                            className="font-medium text-foreground"
                          >
                            Fuel excess eliminated
                          </label>
                          <span className="font-mono text-muted-foreground">
                            {fuelPct}% · {formatMillions(fuelSavedPerShift)}
                          </span>
                        </div>
                        <input
                          id="fuel-recovery"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={fuelPct}
                          onChange={(e) => setFuelPct(Number(e.target.value))}
                          className="w-full accent-amber-600"
                          aria-valuetext={`${fuelPct}% fuel excess eliminated`}
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Base excess: {prod.fuelExcessLiters} L/shift above
                          baseline (DT-104 +29%, DT-108 +27%).
                        </p>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <div className="rounded-lg border bg-muted/30 p-2.5">
                          <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                            Projected coal
                          </p>
                          <p className="mt-1 text-base font-semibold tabular-nums">
                            {projectedMT.toLocaleString()} MT
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {projectedPct}% of {prod.targetMT.toLocaleString()} MT
                            target
                          </p>
                        </div>
                        <div className="rounded-lg border bg-muted/30 p-2.5">
                          <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                            Gap remaining
                          </p>
                          <p className="mt-1 text-base font-semibold tabular-nums">
                            {remainingGapMT.toLocaleString()} MT
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {remainingGapMT > 0
                              ? `≈ ${remainingTrips} extra trip${remainingTrips === 1 ? "" : "s"} at ${prod.avgPayloadMT} MT`
                              : "Target closed"}
                          </p>
                        </div>
                        <div className="rounded-lg border bg-muted/30 p-2.5">
                          <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                            Fuel recovered
                          </p>
                          <p className="mt-1 text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {formatMillions(fuelSavedPerShift)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            per shift · {formatMillions(fuelSaved60, 1)} / 60 shifts
                          </p>
                        </div>
                      </div>
                      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                        <InfoIcon className="mt-0.5 size-3 shrink-0" />
                        Scenario model only — not a forecast or guarantee.
                        Confirm queue, loading and maintenance causes with the
                        shift team before committing dispatch changes.
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </section>

              <section aria-label="Optimization playbook" className="space-y-3">
                <div className="space-y-1">
                  <h2 className="font-heading text-lg font-semibold tracking-tight">
                    Optimization playbook
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Ranked actions with the estimated capacity or cost lever.
                    Actions deep-link to the workspace — Tanya Ops and this
                    baseline never mutate records.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {intel.recommendations.map((rec) => (
                    <Card key={rec.id} className="gap-0 py-0!">
                      <CardContent className="flex h-full flex-col gap-3 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              RECOMMENDATION_BADGE[rec.urgency]
                            )}
                          >
                            {rec.urgency}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {rec.category}
                          </Badge>
                          {typeof rec.impactMT === "number" ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/25 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                            >
                              {rec.category === "Hauling" &&
                              rec.id === "hauling_idle_recovery"
                                ? `+${rec.impactMT} MT potential`
                                : `${rec.impactMT} MT opportunity`}
                            </Badge>
                          ) : null}
                          {typeof rec.impactIDR === "number" ? (
                            <Badge
                              variant="outline"
                              className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
                            >
                              {formatMillions(rec.impactIDR)} / shift
                            </Badge>
                          ) : null}
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold">{rec.title}</p>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {rec.detail}
                          </p>
                        </div>
                        <div className="mt-auto">
                          <Button asChild size="sm" variant="outline">
                            <Link href={rec.href}>{rec.actionLabel} →</Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>

              <section aria-label="Model card" className="space-y-3">
                <div className="space-y-1">
                  <h2 className="font-heading text-lg font-semibold tracking-tight">
                    Model card &amp; production path
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    How this baseline is built, what it cannot claim, and how it
                    becomes a trained predictive-maintenance model with
                    evaluation gates.
                  </p>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                        <BrainCircuitIcon className="size-4" />
                        {intel.model.name}
                      </CardTitle>
                      <CardDescription>
                        Version{" "}
                        <code className="font-mono text-xs">
                          {intel.model.version}
                        </code>{" "}
                        ·{" "}
                        <span className="font-medium text-amber-800 dark:text-amber-300">
                          untrained heuristic
                        </span>{" "}
                        · deterministic &amp; explainable
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      <p className="leading-relaxed text-muted-foreground">
                        {intel.model.description}
                      </p>
                      <div>
                        <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                          Inputs
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {intel.model.inputs.map((input) => (
                            <Badge key={input} variant="outline" className="text-[10px]">
                              {input}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                          Transparent weights (capped at 100)
                        </p>
                        <div className="space-y-1.5">
                          {intel.model.weights.map((weight) => (
                            <div
                              key={weight.label}
                              className="flex items-start justify-between gap-3 border-b pb-1.5 last:border-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-foreground">
                                  {weight.label}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {weight.rationale}
                                </p>
                              </div>
                              <span className="shrink-0 rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                {weight.points}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                        <p className="font-semibold">Honest limitations</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4">
                          {intel.model.limitations.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                        <SparklesIcon className="size-4" />
                        From baseline to trained model
                      </CardTitle>
                      <CardDescription>
                        This is the AI implementation path: instrument now,
                        collect labels, evaluate before promising predictions.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      <ol className="space-y-3">
                        {intel.model.nextSteps.map((step, index) => (
                          <li key={step} className="flex gap-2.5">
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              {index + 1}
                            </span>
                            <p className="leading-relaxed text-muted-foreground">
                              {step}
                            </p>
                          </li>
                        ))}
                      </ol>
                      <div className="rounded-lg border bg-muted/30 p-3">
                        <p className="font-medium text-foreground">
                          AI governance hooks already in place
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-muted-foreground">
                          <li>
                            <strong>Telemetry:</strong> &ldquo;Log assessment&rdquo; writes
                            model version, actor, intent and latency to{" "}
                            <code className="font-mono">ai_events</code>.
                          </li>
                          <li>
                            <strong>Versioning:</strong> model version is visible on
                            every brief, risk card and telemetry row.
                          </li>
                          <li>
                            <strong>Human-in-the-loop:</strong> dispatch, service and
                            work-order actions stay with Planner / Manager.
                          </li>
                          <li>
                            <strong>Evaluation:</strong> Tanya Ops covers these intents
                            in the deterministic eval suite; extend it with
                            precision@k once labelled outcomes exist.
                          </li>
                        </ul>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                          Evaluation gates before go-live
                        </p>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                          {[
                            "Precision@k — top-k risk hits",
                            "Recall at lead time",
                            "Brier score / calibration",
                            "Drift monitoring & cost per avoided failure",
                          ].map((metric) => (
                            <span
                              key={metric}
                              className="rounded-md border bg-muted/30 px-2 py-1.5 leading-snug"
                            >
                              {metric}
                            </span>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Next data ask to Kahayan: 6–12 months of engine hours,
                        service invoices, work-order downtime and breakdown
                        outcomes per unit; plus operator/driver notes. Without
                        labels, any &ldquo;prediction&rdquo; is theatre — this
                        baseline is honest about that.
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}
