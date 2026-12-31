"use client";

import { useState } from "react";
import {
  DIESEL_PRICE_IDR,
  FleetUnit,
  INITIAL_WORK_ORDERS,
  MaintenanceOrder,
  SHIFTS,
  ShiftId,
  UnitStatus,
  computeShiftKPIs,
} from "@/lib/fleet-data";
import ThemeToggle from "./theme-toggle";

type TabId = "hauling" | "fuel" | "maintenance";

const QUICK_PROMPTS = [
  "Which dump trucks burned excess fuel today?",
  "Maintenance risks before night shift?",
  "Top hauling route bottleneck?",
];

export default function Home() {
  const [shiftId, setShiftId] = useState<ShiftId>("day");
  const [unitsByShift, setUnitsByShift] = useState<Record<ShiftId, FleetUnit[]>>({
    day: SHIFTS.day.units,
    night: SHIFTS.night.units,
  });
  const [activeTab, setActiveTab] = useState<TabId>("hauling");
  const [filter, setFilter] = useState<"All" | UnitStatus>("All");
  const [workOrders, setWorkOrders] =
    useState<MaintenanceOrder[]>(INITIAL_WORK_ORDERS);

  // Log Trip state
  const [showLogTrip, setShowLogTrip] = useState(false);
  const [tripUnitId, setTripUnitId] = useState("DT-101");
  const [tripMT, setTripMT] = useState("55");
  const [tripFuel, setTripFuel] = useState("32");

  // AI Analyst state
  const [question, setQuestion] = useState("");
  const [analysis, setAnalysis] = useState<string>(
    "Click 'Run AI Shift Analysis' or ask a question below to inspect fuel anomalies, idle bottlenecks, and maintenance risks."
  );
  const [source, setSource] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const shift = SHIFTS[shiftId];
  const units = unitsByShift[shiftId];
  const kpis = computeShiftKPIs(units);
  const filteredUnits =
    filter === "All" ? units : units.filter((u) => u.status === filter);

  async function runAnalysis(customQuestion?: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shiftId,
          units,
          question: customQuestion ?? "",
        }),
      });
      const data = await res.json();
      setAnalysis(data.analysis || "No analysis returned.");
      setSource(data.source || "local-engine");
    } catch {
      setAnalysis("Error running shift analysis.");
    } finally {
      setLoading(false);
    }
  }

  function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    runAnalysis(question.trim());
  }

  function handleLogTrip(e: React.FormEvent) {
    e.preventDefault();
    const mt = Number(tripMT);
    const fuel = Number(tripFuel);
    if (!mt || !fuel) return;

    setUnitsByShift((prev) => ({
      ...prev,
      [shiftId]: prev[shiftId].map((u) =>
        u.id === tripUnitId
          ? {
              ...u,
              trips: u.trips + 1,
              payloadMT: u.payloadMT + mt,
              fuelLiters: u.fuelLiters + fuel,
            }
          : u
      ),
    }));
    setShowLogTrip(false);
  }

  function handleExportCSV() {
    const header = "Unit,Model,Type,Route,Trips,PayloadMT,FuelL,IdleMin,Status\n";
    const rows = units
      .map(
        (u) =>
          `${u.id},"${u.model}",${u.type},"${u.route}",${u.trips},${u.payloadMT},${u.fuelLiters},${u.idleMinutes},${u.status}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mineops-${shiftId}-shift-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function cycleWorkOrderStatus(id: string) {
    setWorkOrders((prev) =>
      prev.map((wo) => {
        if (wo.id !== id) return wo;
        const next =
          wo.status === "Open"
            ? "In Progress"
            : wo.status === "In Progress"
              ? "Resolved"
              : "Open";
        return { ...wo, status: next };
      })
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans dark:bg-zinc-950 dark:text-zinc-100">
      {/* Top Bar */}
      <header className="border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="inline-block h-3 w-3 rounded-full bg-amber-500" />
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
                MineOps AI
              </h1>
              <span className="rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-amber-400">
                Mining Operations MIS
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {shift.site} | {shift.label}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value as ShiftId)}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-800 focus:border-amber-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <option value="day">Day Shift (06:00 – 18:00)</option>
              <option value="night">Night Shift (18:00 – 06:00)</option>
            </select>

            <button
              onClick={handleExportCSV}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              Export CSV
            </button>

            <button
              onClick={() => runAnalysis("")}
              disabled={loading}
              className="rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              {loading ? "Analyzing..." : "Run AI Shift Analysis"}
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {/* KPI Strip */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Coal Hauled
            </p>
            <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
              {kpis.totalCoalMT.toLocaleString()} MT
            </p>
            <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
              {Math.round((kpis.totalCoalMT / shift.targetMT) * 100)}% of{" "}
              {shift.targetMT.toLocaleString()} MT target
            </p>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Active Fleet
            </p>
            <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
              {kpis.activeCount} / {kpis.totalUnits}
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Units operating
            </p>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Avg Fuel Burn
            </p>
            <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
              {kpis.avgFuelPerMT.toFixed(2)} L/MT
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Rp {(kpis.fuelCostIDR / 1_000_000).toFixed(1)}M diesel cost
            </p>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Avg Cycle Time
            </p>
            <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
              {Math.round(kpis.avgCycle)} min
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Pit to ROM / Jetty
            </p>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Flagged Anomalies
            </p>
            <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">
              {kpis.anomalyCount}
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Fuel / Idle / Maintenance
            </p>
          </div>
        </section>

        {/* Main Grid: MIS Tabs + AI Shift Analyst */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            {/* Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
              <div className="flex gap-2">
                {(
                  [
                    { id: "hauling", label: "Hauling & Fleet" },
                    { id: "fuel", label: "Fuel & Cost Control" },
                    { id: "maintenance", label: "Equipment Maintenance" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      activeTab === t.id
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === "hauling" && (
                <button
                  onClick={() => setShowLogTrip(!showLogTrip)}
                  className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100 cursor-pointer dark:border-amber-500/50 dark:bg-amber-950 dark:text-amber-400 dark:hover:bg-amber-900"
                >
                  {showLogTrip ? "Close" : "+ Log Hauling Trip"}
                </button>
              )}
            </div>

            {/* Log Trip Form */}
            {showLogTrip && activeTab === "hauling" && (
              <form
                onSubmit={handleLogTrip}
                className="flex flex-wrap items-end gap-3 border-b border-zinc-200 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                    Dump Truck
                  </label>
                  <select
                    value={tripUnitId}
                    onChange={(e) => setTripUnitId(e.target.value)}
                    className="mt-1 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  >
                    {units
                      .filter((u) => u.type === "Dump Truck")
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.id} ({u.route})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                    Payload (MT)
                  </label>
                  <input
                    type="number"
                    value={tripMT}
                    onChange={(e) => setTripMT(e.target.value)}
                    className="mt-1 w-24 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                    Fuel (L)
                  </label>
                  <input
                    type="number"
                    value={tripFuel}
                    onChange={(e) => setTripFuel(e.target.value)}
                    className="mt-1 w-24 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
                >
                  Save Trip
                </button>
              </form>
            )}

            {/* TAB 1: Hauling & Fleet */}
            {activeTab === "hauling" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/70 px-5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/50">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    Showing {filteredUnits.length} units
                  </span>
                  <div className="flex gap-1.5">
                    {(
                      ["All", "Hauling", "Idle", "Maintenance Due"] as const
                    ).map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setFilter(tab)}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          filter === tab
                            ? "bg-amber-500 text-zinc-950"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">Unit</th>
                        <th className="px-4 py-3 font-medium">Route / Bay</th>
                        <th className="px-4 py-3 font-medium">Trips</th>
                        <th className="px-4 py-3 font-medium">Payload</th>
                        <th className="px-4 py-3 font-medium">Fuel</th>
                        <th className="px-4 py-3 font-medium">Idle</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {filteredUnits.map((u) => {
                        const actualRate =
                          u.payloadMT > 0 ? u.fuelLiters / u.payloadMT : 0;
                        const fuelHigh =
                          u.payloadMT > 0 &&
                          actualRate > u.baselineLitersPerMT * 1.15;

                        return (
                          <tr key={u.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-zinc-900 dark:text-white">
                                {u.id}
                              </div>
                              <div className="text-zinc-600 dark:text-zinc-400">
                                {u.model}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                              {u.route}
                            </td>
                            <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                              {u.trips > 0 ? u.trips : "—"}
                            </td>
                            <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                              {u.payloadMT > 0 ? `${u.payloadMT} MT` : "—"}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={
                                  fuelHigh
                                    ? "font-semibold text-red-600 dark:text-red-400"
                                    : "text-zinc-700 dark:text-zinc-300"
                                }
                              >
                                {u.fuelLiters} L
                              </span>
                              {fuelHigh && (
                                <div className="text-[11px] text-red-600 dark:text-red-400">
                                  {actualRate.toFixed(2)} L/MT
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                              {u.idleMinutes}m
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                                  u.status === "Hauling"
                                    ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400"
                                    : u.status === "Idle"
                                      ? "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
                                      : "border border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
                                }`}
                              >
                                {u.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* TAB 2: Fuel & Cost Control */}
            {activeTab === "fuel" && (
              <div className="space-y-4 p-5">
                <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                  <span>
                    Diesel Benchmark: Rp {DIESEL_PRICE_IDR.toLocaleString()} / L
                  </span>
                  <span>
                    Total Shift Fuel Cost: Rp{" "}
                    {(kpis.fuelCostIDR / 1_000_000).toFixed(2)}M
                  </span>
                </div>
                <div className="space-y-3">
                  {units
                    .filter((u) => u.type === "Dump Truck" && u.payloadMT > 0)
                    .map((u) => {
                      const actual = u.fuelLiters / u.payloadMT;
                      const variancePct = Math.round(
                        ((actual - u.baselineLitersPerMT) /
                          u.baselineLitersPerMT) *
                          100
                      );
                      const barWidth = Math.min(
                        100,
                        Math.round((actual / 0.9) * 100)
                      );
                      const isHigh = variancePct > 15;

                      return (
                        <div
                          key={u.id}
                          className="rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-900 dark:text-white">
                              {u.id} ({u.route})
                            </span>
                            <span
                              className={
                                isHigh
                                  ? "font-semibold text-red-600 dark:text-red-400"
                                  : "text-emerald-700 dark:text-emerald-400"
                              }
                            >
                              {actual.toFixed(2)} L/MT (
                              {variancePct >= 0 ? `+${variancePct}%` : `${variancePct}%`}{" "}
                              vs {u.baselineLitersPerMT})
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full rounded bg-zinc-200 dark:bg-zinc-800">
                            <div
                              className={`h-2 rounded ${
                                isHigh ? "bg-red-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                            <span>
                              {u.fuelLiters} L burned | {u.payloadMT} MT hauled
                            </span>
                            <span>
                              Cost: Rp{" "}
                              {(
                                (u.fuelLiters * DIESEL_PRICE_IDR) /
                                1_000_000
                              ).toFixed(2)}
                              M
                            </span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* TAB 3: Equipment Maintenance */}
            {activeTab === "maintenance" && (
              <div className="space-y-4 p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  Active Work Orders (Click status to update)
                </h3>
                <div className="space-y-2.5">
                  {workOrders.map((wo) => (
                    <div
                      key={wo.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                            {wo.id}
                          </span>
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {wo.unitId}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              wo.priority === "Critical"
                                ? "border border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
                                : "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
                            }`}
                          >
                            {wo.priority}
                          </span>
                        </div>
                        <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                          {wo.issue}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                          Assigned: {wo.assignedTo}
                        </p>
                      </div>

                      <button
                        onClick={() => cycleWorkOrderStatus(wo.id)}
                        className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          wo.status === "Resolved"
                            ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400"
                            : wo.status === "In Progress"
                              ? "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
                              : "border border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                        }`}
                      >
                        {wo.status}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* AI Shift Analyst Panel */}
          <div className="flex flex-col rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                AI Shift Analyst
              </h2>
              {source && (
                <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                  {source}
                </span>
              )}
            </div>

            <div className="mt-3 flex-1 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-800 whitespace-pre-wrap dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
              {analysis}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  onClick={() => {
                    setQuestion(qp);
                    runAnalysis(qp);
                  }}
                  className="rounded border border-zinc-300 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-100 cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form onSubmit={handleAsk} className="mt-3 flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about fuel, idle, or maintenance..."
                className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder-zinc-500 focus:border-amber-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder-zinc-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="rounded-md bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                Ask
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
