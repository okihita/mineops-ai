"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { DownloadIcon, SearchIcon, WrenchIcon } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
import UrlFilterSync from "@/components/url-filter-sync";
import ShiftSelect from "@/components/shift-select";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FUEL_VARIANCE_THRESHOLD,
  type FleetUnit,
  type UnitStatus,
} from "@/lib/fleet-data";
import { cn } from "@/lib/utils";

const STATUS_BADGE: Record<UnitStatus, string> = {
  Hauling:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Idle: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  "Maintenance Due":
    "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
};

const PRIORITY_BADGE = {
  Critical: "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Routine: "border-border bg-muted text-muted-foreground",
} as const;

export default function FleetPage() {
  const { state, shift, units } = useOps();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | FleetUnit["type"]>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | UnitStatus>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      hauling: units.filter((unit) => unit.status === "Hauling").length,
      idle: units.filter((unit) => unit.status === "Idle").length,
      maintenance: units.filter((unit) => unit.status === "Maintenance Due")
        .length,
    }),
    [units]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((unit) => {
      if (typeFilter !== "All" && unit.type !== typeFilter) return false;
      if (statusFilter !== "All" && unit.status !== statusFilter) return false;
      if (!q) return true;
      return `${unit.id} ${unit.model} ${unit.route} ${unit.type}`
        .toLowerCase()
        .includes(q);
    });
  }, [units, query, typeFilter, statusFilter]);

  const selectedUnit = units.find((unit) => unit.id === selectedId) ?? null;
  const selectedTrips = selectedUnit
    ? state.trips
        .filter(
          (trip) =>
            trip.unitId === selectedUnit.id && trip.shiftId === state.shiftId
        )
        .slice(0, 6)
    : [];
  const selectedOrders = selectedUnit
    ? state.workOrders.filter((order) => order.unitId === selectedUnit.id)
    : [];
  const selectedChecks = selectedUnit
    ? state.fieldChecks
        .filter((check) => check.unitId === selectedUnit.id)
        .slice(0, 3)
    : [];

  function exportCsv() {
    const header =
      "Unit,Model,Type,Route,Trips,PayloadMT,FuelL,IdleMin,EngineHours,Status\n";
    const rows = filtered
      .map(
        (unit) =>
          `${unit.id},"${unit.model}",${unit.type},"${unit.route}",${unit.trips},${unit.payloadMT},${unit.fuelLiters},${unit.idleMinutes},${unit.engineHours},${unit.status}`
      )
      .join("\n");
    const blob = new Blob([header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mineops-${state.shiftId}-fleet.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Fleet list exported", {
      description: `mineops-${state.shiftId}-fleet.csv`,
    });
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Fleet & Units" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>
      <UrlFilterSync param="q" onApply={setQuery} />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight">
                Fleet &amp; units
              </h1>
              <p className="text-sm text-muted-foreground">
                {shift.label} · {units.length} units on {shift.site}
              </p>
            </div>
            <Button variant="outline" onClick={exportCsv}>
              <DownloadIcon />
              Export fleet CSV
            </Button>
          </div>

          <section
            aria-label="Fleet summary"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Units on shift
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {units.length}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {units.filter((u) => u.type === "Dump Truck").length} dump
                  trucks ·{" "}
                  {units.filter((u) => u.type !== "Dump Truck").length} support
                  equipment
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Hauling
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300">
                  {summary.hauling}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Units operating
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Idle
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums text-amber-800 dark:text-amber-300">
                  {summary.idle}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Waiting on loading or queue
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Maintenance due
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums text-red-600 dark:text-red-400">
                  {summary.maintenance}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Units flagged for workshop
                </p>
              </CardContent>
            </Card>
          </section>

          <Card className="gap-0 overflow-hidden py-0!">
            <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 md:px-5">
              <div className="relative min-w-[180px] flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search unit, model or route…"
                  aria-label="Search fleet units"
                  className="pl-8"
                />
              </div>
              <Select
                value={typeFilter}
                onValueChange={(value) =>
                  setTypeFilter(value as "All" | FleetUnit["type"])
                }
              >
                <SelectTrigger
                  size="sm"
                  className="w-[140px]"
                  aria-label="Filter by unit type"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All types</SelectItem>
                  <SelectItem value="Dump Truck">Dump Truck</SelectItem>
                  <SelectItem value="Excavator">Excavator</SelectItem>
                  <SelectItem value="Dozer">Dozer</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={statusFilter}
                onValueChange={(value) =>
                  setStatusFilter(value as "All" | UnitStatus)
                }
              >
                <SelectTrigger
                  size="sm"
                  className="w-[160px]"
                  aria-label="Filter by status"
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

            <div>
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-3">Unit</TableHead>
                    <TableHead className="px-3">Type</TableHead>
                    <TableHead className="px-3">Route / bay</TableHead>
                    <TableHead className="px-3">Status</TableHead>
                    <TableHead className="px-3 text-right">Trips</TableHead>
                    <TableHead className="px-3 text-right">Payload</TableHead>
                    <TableHead className="px-3 text-right">Fuel</TableHead>
                    <TableHead className="px-3 text-right">Idle</TableHead>
                    <TableHead className="px-3 text-right">Engine hrs</TableHead>
                    <TableHead className="px-3 text-right"> </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={10}
                        className="h-24 text-center text-muted-foreground"
                      >
                        No units match the current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((unit) => (
                      <TableRow key={unit.id}>
                        <TableCell className="px-3 py-2.5">
                          <div className="font-medium">{unit.id}</div>
                          <div className="text-xs text-muted-foreground">
                            {unit.model}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-muted-foreground">
                          {unit.type}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-muted-foreground">
                          {unit.route}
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
                        <TableCell className="px-3 py-2.5 text-right tabular-nums">
                          {unit.trips > 0 ? unit.trips : "—"}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums">
                          {unit.payloadMT > 0 ? `${unit.payloadMT} MT` : "—"}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums">
                          {unit.fuelLiters} L
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums">
                          {unit.idleMinutes}m
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                          {unit.engineHours.toLocaleString()}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedId(unit.id)}
                          >
                            Details
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground md:px-5">
              <span>
                Showing{" "}
                <span className="font-medium text-foreground">
                  {filtered.length}
                </span>{" "}
                of {units.length} units
              </span>
              <span>Active shift · {shift.label.split(" (")[0]}</span>
            </div>
          </Card>
        </div>
      </div>

      <Sheet
        open={selectedUnit !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {selectedUnit ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex flex-wrap items-center gap-2">
                  {selectedUnit.id}
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-medium",
                      STATUS_BADGE[selectedUnit.status]
                    )}
                  >
                    {selectedUnit.status}
                  </Badge>
                </SheetTitle>
                <SheetDescription>
                  {selectedUnit.model} · {selectedUnit.type} ·{" "}
                  {selectedUnit.route}
                </SheetDescription>
              </SheetHeader>

              <div className="grid grid-cols-2 gap-3 px-4">
                <DetailStat
                  label="Trips this shift"
                  value={`${selectedUnit.trips}`}
                />
                <DetailStat
                  label="Payload hauled"
                  value={`${selectedUnit.payloadMT.toLocaleString()} MT`}
                />
                <DetailStat
                  label="Fuel burned"
                  value={`${selectedUnit.fuelLiters} L`}
                />
                <DetailStat
                  label="Fuel rate"
                  value={
                    selectedUnit.payloadMT > 0 &&
                    selectedUnit.baselineLitersPerMT > 0
                      ? `${(
                          selectedUnit.fuelLiters / selectedUnit.payloadMT
                        ).toFixed(2)} L/MT`
                      : "—"
                  }
                  hint={
                    selectedUnit.baselineLitersPerMT > 0
                      ? `Baseline ${selectedUnit.baselineLitersPerMT.toFixed(2)} L/MT`
                      : undefined
                  }
                />
                <DetailStat
                  label="Idle time"
                  value={`${selectedUnit.idleMinutes} min`}
                />
                <DetailStat
                  label="Cycle time"
                  value={
                    selectedUnit.cycleMinutes > 0
                      ? `${selectedUnit.cycleMinutes} min`
                      : "—"
                  }
                />
              </div>

              {selectedUnit.baselineLitersPerMT > 0 &&
              selectedUnit.payloadMT > 0 ? (
                <div className="space-y-1.5 px-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Fuel rate vs baseline
                    </span>
                    <span
                      className={cn(
                        "font-medium",
                        selectedUnit.fuelLiters / selectedUnit.payloadMT >
                          selectedUnit.baselineLitersPerMT *
                            FUEL_VARIANCE_THRESHOLD
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-700 dark:text-emerald-300"
                      )}
                    >
                      {Math.round(
                        ((selectedUnit.fuelLiters / selectedUnit.payloadMT -
                          selectedUnit.baselineLitersPerMT) /
                          selectedUnit.baselineLitersPerMT) *
                          100
                      )}
                      % vs baseline
                    </span>
                  </div>
                  <Progress
                    value={Math.min(
                      100,
                      Math.round(
                        (selectedUnit.fuelLiters /
                          selectedUnit.payloadMT /
                          (selectedUnit.baselineLitersPerMT *
                            FUEL_VARIANCE_THRESHOLD)) *
                          100
                      )
                    )}
                    className={cn(
                      "h-1.5",
                      selectedUnit.fuelLiters / selectedUnit.payloadMT >
                        selectedUnit.baselineLitersPerMT *
                          FUEL_VARIANCE_THRESHOLD
                        ? "[&_[data-slot=progress-indicator]]:bg-red-500"
                        : "[&_[data-slot=progress-indicator]]:bg-emerald-500"
                    )}
                  />
                </div>
              ) : null}

              <div className="space-y-2 px-4">
                <Separator />
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Service &amp; condition
                </p>
                <p className="text-sm">
                  {selectedUnit.engineHours.toLocaleString()} /{" "}
                  {selectedUnit.serviceIntervalHours.toLocaleString()} engine
                  hours ·{" "}
                  <span className="font-medium">
                    {Math.max(
                      0,
                      selectedUnit.serviceIntervalHours -
                        selectedUnit.engineHours
                    )}{" "}
                    h to service
                  </span>
                </p>
                <p className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                  {selectedUnit.note}
                </p>
              </div>

              <div className="space-y-2 px-4">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Recent trips · active shift
                </p>
                {selectedTrips.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No trips recorded for this unit in the active shift.
                  </p>
                ) : (
                  <div className="divide-y rounded-lg border text-xs">
                    {selectedTrips.map((trip) => (
                      <div
                        key={trip.id}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {trip.id} · {trip.time}
                        </span>
                        <span className="tabular-nums">
                          {trip.payloadMT} MT · {trip.fuelLiters} L
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 px-4">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Field checks (P2H)
                </p>
                {selectedChecks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No field checks recorded for this unit yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedChecks.map((check) => {
                      const failedItems = check.items.filter(
                        (item) => item.result === "fail"
                      );
                      return (
                        <div
                          key={check.id}
                          className="rounded-lg border p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold">
                              {check.code}
                            </span>
                            <Badge variant="outline">{check.status}</Badge>
                            {check.failedCount > 0 ? (
                              <Badge
                                variant="outline"
                                className="border-red-500/25 bg-red-500/10 text-[10px] text-red-700 dark:text-red-300"
                              >
                                {check.failedCount} failed
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-muted-foreground">
                            {check.checkType} · {check.inspectorName}
                          </p>
                          {failedItems.length > 0 ? (
                            <div className="mt-2 space-y-1.5">
                              {failedItems.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-start gap-2 rounded-md bg-muted/40 p-2"
                                >
                                  {item.photoUrl ? (
                                    <a
                                      href={item.photoUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="shrink-0"
                                      aria-label={`Open evidence photo for ${item.label}`}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={item.photoUrl}
                                        alt={`Evidence — ${item.label}`}
                                        className="h-11 w-14 rounded object-cover"
                                        loading="lazy"
                                      />
                                    </a>
                                  ) : null}
                                  <div className="min-w-0">
                                    <p className="font-medium">{item.label}</p>
                                    <p className="line-clamp-2 text-muted-foreground">
                                      {item.note}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="w-full"
                    >
                      <Link href="/field-checks">Open field checks</Link>
                    </Button>
                  </div>
                )}
              </div>

              <div className="space-y-2 px-4">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Work orders
                </p>
                {selectedOrders.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No work orders for this unit.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedOrders.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-lg border p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold">
                            {order.id}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              PRIORITY_BADGE[order.priority]
                            )}
                          >
                            {order.priority}
                          </Badge>
                          <Badge variant="outline">{order.status}</Badge>
                        </div>
                        <p className="mt-1.5">{order.issue}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <SheetFooter>
                <Button asChild variant="outline">
                  <Link href="/maintenance">
                    <WrenchIcon />
                    Open maintenance workspace
                  </Link>
                </Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function DetailStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      {hint ? (
        <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
