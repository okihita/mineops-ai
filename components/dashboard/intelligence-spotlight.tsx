"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  FuelIcon,
  RouteIcon,
  SparklesIcon,
  TargetIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { buildOpsIntelligence, type RiskBand } from "@/lib/ops-intelligence";
import { cn } from "@/lib/utils";

const BAND_BADGE: Record<RiskBand, string> = {
  Critical:
    "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Watch: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Normal: "border-border bg-muted text-muted-foreground",
};

function formatMillions(value: number, digits = 2): string {
  return `Rp ${(value / 1_000_000).toFixed(digits)}M`;
}

export default function IntelligenceSpotlight() {
  const { state, shift } = useOps();
  const intel = useMemo(
    () =>
      buildOpsIntelligence({
        shiftId: state.shiftId,
        units: state.unitsByShift[state.shiftId] ?? [],
        workOrders: state.workOrders,
        fieldChecks: state.fieldChecks,
        dieselPrice: state.dieselPrice,
      }),
    [
      state.shiftId,
      state.unitsByShift,
      state.workOrders,
      state.fieldChecks,
      state.dieselPrice,
    ]
  );
  const topRisk = intel.maintenance[0] ?? null;
  const prod = intel.production;

  return (
    <Card className="overflow-hidden gap-0 py-0!">
      <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-amber-400 to-transparent" />
      <CardContent className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.65fr)_auto] lg:items-center">
        <div className="flex gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <SparklesIcon className="size-4.5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-heading text-sm font-semibold tracking-tight">
                Operations intelligence snapshot
              </p>
              <Badge variant="outline" className="text-[10px]">
                {shift.label}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Explainable baseline {intel.model.version} scores maintenance
              risk, idle recovery and fuel excess from the live snapshot — no
              black box, no automatic writes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border bg-muted/30 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <TriangleAlertIcon className="size-3" />
              Top risk
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums">
              {topRisk ? `${topRisk.unitId} · ${topRisk.score}/100` : "—"}
            </p>
            {topRisk ? (
              <Badge
                variant="outline"
                className={cn("mt-1 text-[10px]", BAND_BADGE[topRisk.band])}
              >
                {topRisk.band}
              </Badge>
            ) : (
              <p className="text-[11px] text-muted-foreground">No units</p>
            )}
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <TargetIcon className="size-3" />
              Gap to target
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums">
              {prod.gapMT > 0
                ? `${prod.gapMT.toLocaleString()} MT`
                : "Target met"}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {prod.gapMT > 0
                ? `≈ ${prod.tripsToTarget} extra trips`
                : `${prod.progressPct}% of target`}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <RouteIcon className="size-3" />
              Idle recovery
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              +{prod.idleRecoveryMT.toLocaleString()} MT
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {prod.bottleneckUnit
                ? `${prod.bottleneckUnit.unitId} · ${prod.bottleneckUnit.idleMinutes} min idle`
                : "No idle constraint"}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <FuelIcon className="size-3" />
              Fuel at risk
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-amber-800 dark:text-amber-300">
              {formatMillions(prod.fuelExcessCostIDR)}
              <span className="text-[11px] font-medium text-muted-foreground">
                {" "}
                /shift
              </span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {prod.fuelExcessLiters.toLocaleString()} L above baseline
            </p>
          </div>
        </div>

        <Button asChild size="sm" className="w-fit">
          <Link href="/intelligence">
            Open Ops Intelligence
            <ArrowRightIcon />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
