"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";
import FuelIssueDialog from "@/components/dashboard/fuel-issue-dialog";
import { useAuth } from "@/components/auth-provider";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  type ShiftId,
} from "@/lib/fleet-data";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

export default function FuelPage() {
  const { state, shift, units, kpis, addFuelIssue } = useOps();
  const { user } = useAuth();
  const canLogFuelIssue = can(user?.role, "fuel_issue:create");
  const [issueShift, setIssueShift] = useState<"all" | ShiftId>("all");
  const dieselPrice = state.dieselPrice;

  const payloadTrucks = useMemo(
    () =>
      units.filter(
        (unit) =>
          unit.type === "Dump Truck" &&
          unit.payloadMT > 0 &&
          unit.baselineLitersPerMT > 0
      ),
    [units]
  );

  const flaggedCount = payloadTrucks.filter(
    (unit) =>
      unit.fuelLiters / unit.payloadMT >
      unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD
  ).length;

  const fuelLimit =
    payloadTrucks.length > 0
      ? (payloadTrucks.reduce(
          (acc, unit) => acc + unit.baselineLitersPerMT * unit.payloadMT,
          0
        ) /
          payloadTrucks.reduce((acc, unit) => acc + unit.payloadMT, 0)) *
        FUEL_VARIANCE_THRESHOLD
      : 0;

  const routeRows = useMemo(() => {
    const routes = new Map<
      string,
      { route: string; units: number; payloadMT: number; fuelLiters: number }
    >();
    payloadTrucks.forEach((unit) => {
      const current = routes.get(unit.route) ?? {
        route: unit.route,
        units: 0,
        payloadMT: 0,
        fuelLiters: 0,
      };
      current.units += 1;
      current.payloadMT += unit.payloadMT;
      current.fuelLiters += unit.fuelLiters;
      routes.set(unit.route, current);
    });
    return [...routes.values()]
      .map((row) => ({
        ...row,
        rate: row.payloadMT > 0 ? row.fuelLiters / row.payloadMT : 0,
        costIDR: row.fuelLiters * dieselPrice,
      }))
      .sort((a, b) => b.fuelLiters - a.fuelLiters);
  }, [payloadTrucks, dieselPrice]);

  const issues = useMemo(
    () =>
      state.fuelIssues.filter(
        (issue) => issueShift === "all" || issue.shiftId === issueShift
      ),
    [state.fuelIssues, issueShift]
  );

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Fuel & Cost" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="space-y-1.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
              Fuel &amp; cost control
            </h1>
            <p className="text-sm text-muted-foreground">
              {shift.label} · Diesel benchmark Rp{" "}
              {dieselPrice.toLocaleString()} / L · flag threshold +15% over
              unit baseline
            </p>
          </div>

          <section
            aria-label="Fuel cost summary"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Total fuel burned
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {kpis.totalFuelL.toLocaleString()}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    L
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  All units on the active shift
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Diesel cost
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  Rp {(kpis.fuelCostIDR / 1_000_000).toFixed(2)}
                  <span className="ml-0.5 text-xs font-normal text-muted-foreground">
                    M
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {kpis.totalFuelL.toLocaleString()} L × Rp{" "}
                  {dieselPrice.toLocaleString()}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Truck fuel rate
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {kpis.avgFuelPerMT.toFixed(2)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    L/MT
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {fuelLimit > 0
                    ? `Fleet flag threshold ${fuelLimit.toFixed(2)} L/MT`
                    : "No truck payload recorded"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Flagged trucks
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p
                  className={cn(
                    "text-2xl font-semibold tracking-tight tabular-nums",
                    flaggedCount > 0 && "text-red-600 dark:text-red-400"
                  )}
                >
                  {flaggedCount}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Above baseline by more than 15%
                </p>
              </CardContent>
            </Card>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Per-truck fuel variance
                </CardTitle>
                <CardDescription>
                  Fuel burn per MT compared with each truck&apos;s operating
                  baseline.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {payloadTrucks.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No dump trucks have recorded payload for this shift.
                  </p>
                ) : (
                  payloadTrucks.map((unit) => {
                    const actual = unit.fuelLiters / unit.payloadMT;
                    const variancePct = Math.round(
                      ((actual - unit.baselineLitersPerMT) /
                        unit.baselineLitersPerMT) *
                        100
                    );
                    const isHigh =
                      actual >
                      unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD;
                    const barPct = Math.min(
                      100,
                      Math.round(
                        (actual /
                          (unit.baselineLitersPerMT *
                            FUEL_VARIANCE_THRESHOLD)) *
                          100
                      )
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
                            {variancePct >= 0
                              ? `+${variancePct}%`
                              : `${variancePct}%`}{" "}
                            vs baseline
                          </Badge>
                        </div>
                        <div className="mt-3 flex items-baseline gap-1.5">
                          <span className="text-xl font-semibold tracking-tight tabular-nums">
                            {actual.toFixed(2)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            L/MT · baseline{" "}
                            {unit.baselineLitersPerMT.toFixed(2)} · limit{" "}
                            {(
                              unit.baselineLitersPerMT *
                              FUEL_VARIANCE_THRESHOLD
                            ).toFixed(2)}
                          </span>
                        </div>
                        <Progress
                          value={barPct}
                          className={cn(
                            "mt-2 h-1.5",
                            isHigh
                              ? "[&_[data-slot=progress-indicator]]:bg-red-500"
                              : "[&_[data-slot=progress-indicator]]:bg-emerald-500"
                          )}
                        />
                        <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span>
                            {unit.fuelLiters} L burned · {unit.payloadMT} MT
                            hauled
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
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Cost by route</CardTitle>
                <CardDescription>
                  Active-shift truck payload and fuel grouped by haul route.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {routeRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No truck routes with payload yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {routeRows.map((row) => (
                      <div
                        key={row.route}
                        className="rounded-lg border bg-muted/20 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium">{row.route}</p>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {row.units} unit{row.units === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                          <span className="font-semibold tabular-nums">
                            {row.rate.toFixed(2)} L/MT
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {row.payloadMT.toLocaleString()} MT ·{" "}
                            {row.fuelLiters.toLocaleString()} L
                          </span>
                          <span className="ml-auto tabular-nums">
                            Rp {(row.costIDR / 1_000_000).toFixed(2)}M
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="gap-0 overflow-hidden py-0!">
            <CardHeader className="border-b py-4">
              <CardTitle className="text-base">Fuel issue ledger</CardTitle>
              <CardDescription>
                Litres issued from the bowser or station per unit. This ledger
                is separate from burn telemetry.
              </CardDescription>
              <CardAction>
                {canLogFuelIssue ? (
                  <FuelIssueDialog
                    units={units}
                    onCreate={addFuelIssue}
                    trigger={
                      <Button size="sm" variant="outline">
                        <PlusIcon />
                        Log fuel issue
                      </Button>
                    }
                  />
                ) : null}
              </CardAction>
            </CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 md:px-5">
              <p className="text-xs text-muted-foreground">
                Showing{" "}
                <span className="font-medium text-foreground">
                  {issues.length}
                </span>{" "}
                of {state.fuelIssues.length} fuel issues
              </p>
              <Select
                value={issueShift}
                onValueChange={(value) =>
                  setIssueShift(value as "all" | ShiftId)
                }
              >
                <SelectTrigger
                  size="sm"
                  className="w-[150px]"
                  aria-label="Filter fuel issues by shift"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All shifts</SelectItem>
                  <SelectItem value="day">Day shift</SelectItem>
                  <SelectItem value="night">Night shift</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3">Issue</TableHead>
                  <TableHead className="px-3">Time</TableHead>
                  <TableHead className="px-3">Shift</TableHead>
                  <TableHead className="px-3">Unit</TableHead>
                  <TableHead className="px-3 text-right">Litres</TableHead>
                  <TableHead className="px-3 text-right">Cost</TableHead>
                  <TableHead className="px-3">Note</TableHead>
                  <TableHead className="px-3">Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {issues.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="h-24 text-center text-muted-foreground"
                    >
                      No fuel issues recorded for this filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  issues.map((issue) => (
                    <TableRow key={issue.id}>
                      <TableCell className="px-3 py-2.5 font-mono text-xs font-medium">
                        {issue.id}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 tabular-nums text-muted-foreground">
                        {issue.time}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge variant="outline">
                          {issue.shiftId === "day" ? "Day" : "Night"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-medium">
                        {issue.unitId}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        {issue.litres.toLocaleString()} L
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        Rp{" "}
                        {(
                          (issue.litres *
                            (issue.dieselPrice ?? dieselPrice)) /
                          1_000_000
                        ).toFixed(2)}
                        M
                      </TableCell>
                      <TableCell className="px-3 py-2.5 whitespace-normal text-muted-foreground">
                        {issue.note}
                        {issue.receiptUrl ? (
                          <>
                            {" · "}
                            <a
                              href={issue.receiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-foreground underline underline-offset-4"
                            >
                              Receipt photo
                            </a>
                          </>
                        ) : null}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge variant="outline">
                          {issue.source === "manual" ? "Manual" : "Seed"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </div>
      </div>
    </>
  );
}
