"use client";

import { useState } from "react";
import {
  ChevronDownIcon,
  CircleCheckIcon,
  CircleDotIcon,
  FuelIcon,
  TimerIcon,
  TruckIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import LogTripDialog from "@/components/dashboard/log-trip-dialog";
import {
  FUEL_VARIANCE_THRESHOLD,
  computeShiftKPIs,
  type FleetUnit,
  type MaintenanceOrder,
  type UnitStatus,
} from "@/lib/fleet-data";
import { cn } from "@/lib/utils";

type TabId = "hauling" | "fuel" | "maintenance";
type WorkOrderStatus = MaintenanceOrder["status"];

type ShiftKpis = ReturnType<typeof computeShiftKPIs>;

const STATUS_BADGE: Record<UnitStatus, string> = {
  Hauling:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Idle: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  "Maintenance Due":
    "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
};

const PRIORITY_BADGE: Record<MaintenanceOrder["priority"], string> = {
  Critical: "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Routine: "border-border bg-muted text-muted-foreground",
};

const WO_STATUS_ORDER: WorkOrderStatus[] = ["Open", "In Progress", "Resolved"];

const WO_STATUS_META: Record<
  WorkOrderStatus,
  { icon: LucideIcon; className: string }
> = {
  Open: {
    icon: CircleDotIcon,
    className: "border-border bg-muted/60 text-muted-foreground",
  },
  "In Progress": {
    icon: TimerIcon,
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  Resolved: {
    icon: CircleCheckIcon,
    className:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
};

export default function OperationsTabs({
  units,
  kpis,
  workOrders,
  dieselPrice,
  onLogTrip,
  onSetWorkOrderStatus,
}: {
  units: FleetUnit[];
  kpis: ShiftKpis;
  workOrders: MaintenanceOrder[];
  dieselPrice: number;
  onLogTrip: (unitId: string, payloadMT: number, fuelLiters: number) => void;
  onSetWorkOrderStatus: (id: string, status: WorkOrderStatus) => void;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("hauling");
  const [filter, setFilter] = useState<"All" | UnitStatus>("All");

  const filteredUnits =
    filter === "All" ? units : units.filter((unit) => unit.status === filter);

  const fuelUnits = units.filter(
    (unit) => unit.type === "Dump Truck" && unit.payloadMT > 0
  );

  const woCounts = {
    open: workOrders.filter((wo) => wo.status === "Open").length,
    inProgress: workOrders.filter((wo) => wo.status === "In Progress").length,
    resolved: workOrders.filter((wo) => wo.status === "Resolved").length,
  };

  return (
    <Card className="gap-0 overflow-hidden py-0!">
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as TabId)}
        className="gap-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-5">
          <div className="min-w-0 max-w-full overflow-x-auto">
            <TabsList>
              <TabsTrigger value="hauling">
                <TruckIcon />
                Hauling &amp; Fleet
              </TabsTrigger>
              <TabsTrigger value="fuel">
                <FuelIcon />
                Fuel &amp; Cost
              </TabsTrigger>
              <TabsTrigger value="maintenance">
                <WrenchIcon />
                Maintenance
              </TabsTrigger>
            </TabsList>
          </div>
          {activeTab === "hauling" ? (
            <LogTripDialog units={units} onLogTrip={onLogTrip} />
          ) : null}
        </div>

        {/* Hauling & Fleet */}
        <TabsContent value="hauling" className="mt-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
            <p className="text-xs text-muted-foreground">
              Showing{" "}
              <span className="font-medium text-foreground">
                {filteredUnits.length}
              </span>{" "}
              of {units.length} units
            </p>
            <Select
              value={filter}
              onValueChange={(value) => setFilter(value as "All" | UnitStatus)}
            >
              <SelectTrigger
                size="sm"
                className="w-[170px]"
                aria-label="Filter units by status"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All statuses</SelectItem>
                <SelectItem value="Hauling">Hauling</SelectItem>
                <SelectItem value="Idle">Idle</SelectItem>
                <SelectItem value="Maintenance Due">Maintenance Due</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="border-t">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3">Unit</TableHead>
                  <TableHead className="px-3">Route / Bay</TableHead>
                  <TableHead className="px-3 text-right">Trips</TableHead>
                  <TableHead className="px-3 text-right">Payload</TableHead>
                  <TableHead className="px-3">Fuel</TableHead>
                  <TableHead className="px-3 text-right">Idle</TableHead>
                  <TableHead className="px-3">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUnits.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-24 text-center text-muted-foreground"
                    >
                      No units match this status filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUnits.map((unit) => {
                    const actualRate =
                      unit.payloadMT > 0 ? unit.fuelLiters / unit.payloadMT : 0;
                    const fuelHigh =
                      unit.payloadMT > 0 &&
                      unit.baselineLitersPerMT > 0 &&
                      actualRate >
                        unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD;
                    const idleHigh = unit.idleMinutes >= 60;

                    return (
                      <TableRow key={unit.id}>
                        <TableCell className="px-3 py-2.5">
                          <div className="font-medium">{unit.id}</div>
                          <div className="text-xs text-muted-foreground">
                            {unit.model}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-muted-foreground">
                          {unit.route}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums">
                          {unit.trips > 0 ? unit.trips : "—"}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums">
                          {unit.payloadMT > 0 ? `${unit.payloadMT} MT` : "—"}
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <span
                            className={cn(
                              "tabular-nums",
                              fuelHigh &&
                                "font-semibold text-red-600 dark:text-red-400"
                            )}
                          >
                            {unit.fuelLiters} L
                          </span>
                          {fuelHigh ? (
                            <div className="text-[11px] text-red-600 dark:text-red-400">
                              {actualRate.toFixed(2)} L/MT
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "px-4 py-2.5 text-right tabular-nums",
                            idleHigh &&
                              "font-semibold text-amber-800 dark:text-amber-300"
                          )}
                        >
                          {unit.idleMinutes}m
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              STATUS_BADGE[unit.status]
                            )}
                          >
                            {unit.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Fuel & Cost Control */}
        <TabsContent value="fuel" className="mt-0">
          <div className="space-y-4 p-4 md:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Diesel benchmark
                </p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums">
                  Rp {dieselPrice.toLocaleString()}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / L
                  </span>
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Total shift fuel cost
                </p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums">
                  Rp {(kpis.fuelCostIDR / 1_000_000).toFixed(2)}M
                </p>
              </div>
            </div>

            {fuelUnits.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No dump trucks have recorded payload for this shift.
              </p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {fuelUnits.map((unit) => {
                  const actual = unit.fuelLiters / unit.payloadMT;
                  const variancePct = Math.round(
                    ((actual - unit.baselineLitersPerMT) /
                      unit.baselineLitersPerMT) *
                      100
                  );
                  const isHigh = variancePct > 15;
                  const barWidth = Math.min(
                    100,
                    Math.max(0, Math.round((actual / 0.9) * 100))
                  );

                  return (
                    <div
                      key={unit.id}
                      className="rounded-lg border bg-background/60 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {unit.id}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {unit.route}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 tabular-nums",
                            isHigh
                              ? "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          {variancePct >= 0 ? `+${variancePct}%` : `${variancePct}%`}{" "}
                          vs baseline
                        </Badge>
                      </div>

                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-xl font-semibold tracking-tight tabular-nums">
                          {actual.toFixed(2)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          L/MT · baseline{" "}
                          {unit.baselineLitersPerMT.toFixed(2)}
                        </span>
                      </div>
                      <Progress
                        value={barWidth}
                        className={cn(
                          "mt-2 h-1.5",
                          isHigh
                            ? "[&_[data-slot=progress-indicator]]:bg-red-500"
                            : "[&_[data-slot=progress-indicator]]:bg-emerald-500"
                        )}
                      />
                      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>
                          {unit.fuelLiters} L burned · {unit.payloadMT} MT hauled
                        </span>
                        <span>
                          Cost Rp{" "}
                          {(
                            (unit.fuelLiters * dieselPrice) /
                            1_000_000
                          ).toFixed(2)}
                          M
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        {/* Equipment Maintenance */}
        <TabsContent value="maintenance" className="mt-0">
          <div className="space-y-4 p-4 md:p-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Active work orders
              </span>
              <Badge variant="outline">Open {woCounts.open}</Badge>
              <Badge
                variant="outline"
                className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              >
                In Progress {woCounts.inProgress}
              </Badge>
              <Badge
                variant="outline"
                className="border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                Resolved {woCounts.resolved}
              </Badge>
            </div>

            <div className="space-y-3">
              {workOrders.map((wo) => {
                const meta = WO_STATUS_META[wo.status];
                const StatusIcon = meta.icon;
                return (
                  <div
                    key={wo.id}
                    className="flex flex-col gap-3 rounded-lg border bg-background/60 p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold">
                          {wo.id}
                        </span>
                        <Separator
                          orientation="vertical"
                          className="data-[orientation=vertical]:h-3.5"
                        />
                        <span className="text-xs font-medium text-muted-foreground">
                          Unit{" "}
                          <span className="font-mono text-foreground">
                            {wo.unitId}
                          </span>
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] tracking-wide uppercase",
                            PRIORITY_BADGE[wo.priority]
                          )}
                        >
                          {wo.priority}
                        </Badge>
                      </div>
                      <p className="text-sm">{wo.issue}</p>
                      <p className="text-xs text-muted-foreground">
                        Assigned to {wo.assignedTo}
                      </p>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn(
                            "min-w-[132px] justify-between gap-1.5",
                            meta.className
                          )}
                        >
                          <StatusIcon className="size-3.5" />
                          {wo.status}
                          <ChevronDownIcon className="size-3.5 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        {WO_STATUS_ORDER.map((status) => {
                          const ItemIcon = WO_STATUS_META[status].icon;
                          return (
                            <DropdownMenuItem
                              key={status}
                              onSelect={() =>
                                onSetWorkOrderStatus(wo.id, status)
                              }
                            >
                              <ItemIcon />
                              {status}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}
