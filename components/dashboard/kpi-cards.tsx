import {
  FuelIcon,
  GaugeIcon,
  TimerIcon,
  TriangleAlertIcon,
  TruckIcon,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { computeShiftKPIs, FUEL_VARIANCE_THRESHOLD, type FleetUnit } from "@/lib/fleet-data";
import { cn } from "@/lib/utils";

type ShiftKpis = ReturnType<typeof computeShiftKPIs>;

function IconTile({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className: string;
}) {
  return (
    <div
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
        className
      )}
    >
      <Icon />
    </div>
  );
}

const CYCLE_TARGET_MINUTES = 45;

export default function KpiCards({
  kpis,
  targetMT,
  units,
}: {
  kpis: ShiftKpis;
  targetMT: number;
  units: FleetUnit[];
}) {
  const targetPct =
    targetMT > 0 ? Math.round((kpis.totalCoalMT / targetMT) * 100) : 0;
  const fleetPct =
    kpis.totalUnits > 0
      ? Math.round((kpis.activeCount / kpis.totalUnits) * 100)
      : 0;
  const hasAnomalies = kpis.anomalyCount > 0;
  const anomalyPct =
    kpis.totalUnits > 0
      ? Math.round((kpis.anomalyCount / kpis.totalUnits) * 100)
      : 0;

  const payloadTrucks = units.filter(
    (unit) =>
      unit.type === "Dump Truck" &&
      unit.payloadMT > 0 &&
      unit.baselineLitersPerMT > 0
  );
  const totalTruckPayload = payloadTrucks.reduce(
    (acc, unit) => acc + unit.payloadMT,
    0
  );
  const weightedBaseline =
    totalTruckPayload > 0
      ? payloadTrucks.reduce(
          (acc, unit) => acc + unit.baselineLitersPerMT * unit.payloadMT,
          0
        ) / totalTruckPayload
      : 0;
  const fuelLimit = weightedBaseline * FUEL_VARIANCE_THRESHOLD;
  const fuelPct =
    fuelLimit > 0 ? Math.min(100, Math.round((kpis.avgFuelPerMT / fuelLimit) * 100)) : 0;
  const fuelOverLimit = fuelLimit > 0 && kpis.avgFuelPerMT > fuelLimit;
  const cyclePct = Math.min(
    100,
    Math.round((kpis.avgCycle / CYCLE_TARGET_MINUTES) * 100)
  );
  const cycleOverTarget = kpis.avgCycle > CYCLE_TARGET_MINUTES;

  return (
    <section
      aria-label="Shift KPIs"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
    >
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardDescription className="text-xs font-medium">
            Coal Hauled
          </CardDescription>
          <IconTile
            icon={TruckIcon}
            className="bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {kpis.totalCoalMT.toLocaleString()}
            </span>
            <span className="text-xs text-muted-foreground">MT</span>
          </div>
          <Progress value={Math.min(100, targetPct)} className="h-1.5" />
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{targetPct}%</span> of{" "}
            {targetMT.toLocaleString()} MT target
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardDescription className="text-xs font-medium">
            Active Fleet
          </CardDescription>
          <IconTile
            icon={GaugeIcon}
            className="bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300"
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {kpis.activeCount}
              <span className="text-base font-normal text-muted-foreground">
                {" "}
                / {kpis.totalUnits}
              </span>
            </span>
          </div>
          <Progress value={fleetPct} className="h-1.5" />
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{fleetPct}%</span> of
            units operating
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardDescription className="text-xs font-medium">
            Avg Fuel Burn
          </CardDescription>
          <IconTile
            icon={FuelIcon}
            className="bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {kpis.avgFuelPerMT.toFixed(2)}
            </span>
            <span className="text-xs text-muted-foreground">L/MT</span>
          </div>
          <Progress
            value={fuelPct}
            className={cn(
              "h-1.5",
              fuelOverLimit
                ? "[&_[data-slot=progress-indicator]]:bg-red-500"
                : "[&_[data-slot=progress-indicator]]:bg-emerald-500"
            )}
          />
          <p className="text-xs text-muted-foreground">
            Cost Rp {(kpis.fuelCostIDR / 1_000_000).toFixed(1)}M
            {fuelLimit > 0 ? ` · limit ${fuelLimit.toFixed(2)} L/MT` : ""}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardDescription className="text-xs font-medium">
            Avg Cycle Time
          </CardDescription>
          <IconTile
            icon={TimerIcon}
            className="bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {Math.round(kpis.avgCycle)}
            </span>
            <span className="text-xs text-muted-foreground">min</span>
          </div>
          <Progress
            value={cyclePct}
            className={cn(
              "h-1.5",
              cycleOverTarget
                ? "[&_[data-slot=progress-indicator]]:bg-red-500"
                : "[&_[data-slot=progress-indicator]]:bg-emerald-500"
            )}
          />
          <p className="text-xs text-muted-foreground">
            {CYCLE_TARGET_MINUTES} min target · Pit to Jetty
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardDescription className="text-xs font-medium">
            Flagged Anomalies
          </CardDescription>
          <IconTile
            icon={TriangleAlertIcon}
            className="bg-red-500/10 text-red-600 dark:bg-red-400/15 dark:text-red-300"
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-2xl font-semibold tracking-tight tabular-nums",
                hasAnomalies && "text-red-600 dark:text-red-400"
              )}
            >
              {kpis.anomalyCount}
            </span>
            <Badge
              variant="outline"
              className={cn(
                "text-[10px]",
                hasAnomalies
                  ? "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              )}
            >
              {hasAnomalies ? "Needs review" : "Within threshold"}
            </Badge>
          </div>
          <Progress
            value={Math.min(100, anomalyPct)}
            className={cn(
              "h-1.5",
              hasAnomalies
                ? "[&_[data-slot=progress-indicator]]:bg-red-500"
                : "[&_[data-slot=progress-indicator]]:bg-emerald-500"
            )}
          />
          <p className="text-xs text-muted-foreground">
            Fuel / Idle / Maintenance
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
