"use client";

import { useState } from "react";
import Link from "next/link";
import { DownloadIcon } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
import AiAnalyst from "@/components/dashboard/ai-analyst";
import KpiCards from "@/components/dashboard/kpi-cards";
import OperationsTabs from "@/components/dashboard/operations-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  INITIAL_WORK_ORDERS,
  SHIFTS,
  computeShiftKPIs,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "@/lib/fleet-data";

export default function Home() {
  const [shiftId, setShiftId] = useState<ShiftId>("day");
  const [unitsByShift, setUnitsByShift] = useState<Record<ShiftId, FleetUnit[]>>({
    day: SHIFTS.day.units,
    night: SHIFTS.night.units,
  });
  const [workOrders, setWorkOrders] =
    useState<MaintenanceOrder[]>(INITIAL_WORK_ORDERS);

  const shift = SHIFTS[shiftId];
  const units = unitsByShift[shiftId];
  const kpis = computeShiftKPIs(units);

  function handleLogTrip(
    unitId: string,
    payloadMT: number,
    fuelLiters: number
  ) {
    setUnitsByShift((prev) => ({
      ...prev,
      [shiftId]: prev[shiftId].map((unit) =>
        unit.id === unitId
          ? {
              ...unit,
              trips: unit.trips + 1,
              payloadMT: unit.payloadMT + payloadMT,
              fuelLiters: unit.fuelLiters + fuelLiters,
            }
          : unit
      ),
    }));
  }

  function handleSetWorkOrderStatus(
    id: string,
    status: MaintenanceOrder["status"]
  ) {
    setWorkOrders((prev) =>
      prev.map((wo) => (wo.id === id ? { ...wo, status } : wo))
    );
    toast.success("Work order updated", { description: `${id} marked ${status}` });
  }

  function handleExportCSV() {
    const header =
      "Unit,Model,Type,Route,Trips,PayloadMT,FuelL,IdleMin,Status\n";
    const rows = units
      .map(
        (unit) =>
          `${unit.id},"${unit.model}",${unit.type},"${unit.route}",${unit.trips},${unit.payloadMT},${unit.fuelLiters},${unit.idleMinutes},${unit.status}`
      )
      .join("\n");
    const blob = new Blob([header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mineops-${shiftId}-shift-report.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Shift report exported", {
      description: `mineops-${shiftId}-shift-report.csv`,
    });
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations" },
          { label: "Shift Dashboard", href: "/" },
        ]}
      >
        <Select
          value={shiftId}
          onValueChange={(value) => setShiftId(value as ShiftId)}
        >
          <SelectTrigger className="w-[228px]" aria-label="Active shift">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="day">Day Shift (06:00 – 18:00)</SelectItem>
            <SelectItem value="night">Night Shift (18:00 – 06:00)</SelectItem>
          </SelectContent>
        </Select>
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Shift dashboard
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  {shiftId === "day" ? "Day shift" : "Night shift"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {shift.site} · Target {shift.targetMT.toLocaleString()} MT per
                shift
              </p>
            </div>
            <Button variant="outline" onClick={handleExportCSV}>
              <DownloadIcon />
              Export CSV
            </Button>
          </div>

          <KpiCards kpis={kpis} targetMT={shift.targetMT} units={units} />

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <OperationsTabs
              units={units}
              kpis={kpis}
              workOrders={workOrders}
              onLogTrip={handleLogTrip}
              onSetWorkOrderStatus={handleSetWorkOrderStatus}
            />
            <AiAnalyst key={shiftId} shiftId={shiftId} units={units} />
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
            <span>
              MineOps AI · Demo dataset for Kalimantan Coal Pit A/B/C. KPI
              values are illustrative.
            </span>
            <Link
              href="/ops-workflow"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              See how the pit-to-barge workflow works →
            </Link>
          </footer>
        </div>
      </div>
    </>
  );
}
