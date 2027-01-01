"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  SearchIcon,
} from "lucide-react";
import { toast } from "sonner";
import LogTripDialog from "@/components/dashboard/log-trip-dialog";
import { useAuth } from "@/components/auth-provider";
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
import type { ShiftId } from "@/lib/fleet-data";
import { can } from "@/lib/rbac";

const PAGE_SIZE = 10;

export default function TripsPage() {
  const { state, shift, units, logTrip } = useOps();
  const { user } = useAuth();
  const canLogTrip = can(user?.role, "trip:create");
  const [shiftFilter, setShiftFilter] = useState<"all" | ShiftId>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.trips.filter((trip) => {
      if (shiftFilter !== "all" && trip.shiftId !== shiftFilter) return false;
      if (!q) return true;
      return `${trip.id} ${trip.unitId} ${trip.route} ${trip.time}`
        .toLowerCase()
        .includes(q);
    });
  }, [state.trips, shiftFilter, query]);

  const totals = useMemo(() => {
    const totalMT = filtered.reduce((acc, trip) => acc + trip.payloadMT, 0);
    const totalFuel = filtered.reduce(
      (acc, trip) => acc + trip.fuelLiters,
      0
    );
    const totalCostIDR = filtered.reduce(
      (acc, trip) =>
        acc +
        trip.fuelLiters * (trip.dieselPrice ?? state.dieselPrice),
      0
    );
    return {
      trips: filtered.length,
      totalMT,
      totalFuel,
      totalCostIDR,
      avgPayload: filtered.length > 0 ? totalMT / filtered.length : 0,
      avgLMT: totalMT > 0 ? totalFuel / totalMT : 0,
    };
  }, [filtered, state.dieselPrice]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const rangeStart =
    filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(filtered.length, safePage * PAGE_SIZE);

  function exportCsv() {
    const header =
      "TripID,Time,Shift,Unit,Route,PayloadMT,FuelL,Source\n";
    const rows = filtered
      .map(
        (trip) =>
          `${trip.id},${trip.time},${trip.shiftId},${trip.unitId},"${trip.route}",${trip.payloadMT},${trip.fuelLiters},${trip.source}`
      )
      .join("\n");
    const blob = new Blob([header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mineops-hauling-trips.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Trip ledger exported", {
      description: `${filtered.length} trips · mineops-hauling-trips.csv`,
    });
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Hauling Trips" },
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
                Hauling trips
              </h1>
              <p className="text-sm text-muted-foreground">
                {shift.label} · {state.trips.length} trips recorded across both
                shifts · new manual trips log into the active shift
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canLogTrip ? (
                <LogTripDialog
                  key={state.shiftId}
                  units={units}
                  onLogTrip={async (unitId, payloadMT, fuelLiters) => {
                    await logTrip(unitId, payloadMT, fuelLiters);
                    setPage(1);
                  }}
                />
              ) : null}
              <Button variant="outline" onClick={exportCsv}>
                <DownloadIcon />
                Export CSV
              </Button>
            </div>
          </div>

          <section
            aria-label="Trip ledger summary"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Trips in view
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {totals.trips}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {shiftFilter === "all"
                    ? "All shifts"
                    : shiftFilter === "day"
                      ? "Day shift"
                      : "Night shift"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Coal hauled
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {totals.totalMT.toLocaleString()}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    MT
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sum of trip payload
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Avg payload / trip
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {totals.avgPayload.toFixed(1)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    MT
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Avg {totals.avgLMT.toFixed(2)} L/MT
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Fuel burned
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {totals.totalFuel.toLocaleString()}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    L
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Rp{" "}
                  {(totals.totalCostIDR / 1_000_000).toFixed(1)}M at each
                  trip&apos;s diesel price snapshot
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
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search trip, unit or route…"
                  aria-label="Search trips"
                  className="pl-8"
                />
              </div>
              <Select
                value={shiftFilter}
                onValueChange={(value) => {
                  setShiftFilter(value as "all" | ShiftId);
                  setPage(1);
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-[150px]"
                  aria-label="Filter trips by shift"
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
                  <TableHead className="px-3">Trip</TableHead>
                  <TableHead className="px-3">Time</TableHead>
                  <TableHead className="px-3">Shift</TableHead>
                  <TableHead className="px-3">Unit</TableHead>
                  <TableHead className="px-3">Route</TableHead>
                  <TableHead className="px-3 text-right">Payload</TableHead>
                  <TableHead className="px-3 text-right">Fuel</TableHead>
                  <TableHead className="px-3">Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="h-24 text-center text-muted-foreground"
                    >
                      No trips match the current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  pageRows.map((trip) => (
                    <TableRow key={trip.id}>
                      <TableCell className="px-3 py-2.5 font-mono text-xs font-medium">
                        {trip.id}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 tabular-nums text-muted-foreground">
                        {trip.time}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge
                          variant="outline"
                          className={
                            trip.shiftId === "day"
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                              : "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          }
                        >
                          {trip.shiftId === "day" ? "Day" : "Night"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-medium">
                        {trip.unitId}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-muted-foreground">
                        {trip.route}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        {trip.payloadMT} MT
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        {trip.fuelLiters} L
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge variant="outline">
                          {trip.source === "manual" ? "Manual" : "Seed"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground md:px-5">
              <span>
                Showing{" "}
                <span className="font-medium text-foreground">
                  {rangeStart}–{rangeEnd}
                </span>{" "}
                of {filtered.length} trips
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeftIcon />
                  Previous
                </Button>
                <span className="tabular-nums">
                  Page {safePage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setPage((prev) => Math.min(totalPages, prev + 1))
                  }
                >
                  Next
                  <ChevronRightIcon />
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
