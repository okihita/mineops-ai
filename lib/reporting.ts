import {
  SHIFTS,
  computeShiftKPIs,
  type MaintenanceOrder,
  type ShiftId,
} from "./fleet-data";
import {
  buildOpsIntelligence,
  type IntelligenceFieldCheckRef,
  type OpsIntelligence,
} from "./ops-intelligence";
import type {
  BargeShipment,
  DailyKpi,
  FieldCheck,
  OpsState,
} from "./ops-store";

export const FUEL_LIMIT_L_PER_MT = 0.66;
export const PERFORMANCE_WINDOWS = [7, 30] as const;
export type PerformanceWindow = (typeof PERFORMANCE_WINDOWS)[number];
export type PerformanceShiftFilter = "all" | ShiftId;

function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function isoFromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return isoFromDate(date);
}

function shortDateLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parseIsoDate(iso));
}

function longDateLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseIsoDate(iso));
}

export interface DailyPerformancePoint {
  date: string;
  label: string;
  coalMT: number;
  targetMT: number;
  attainmentPct: number;
  dayCoalMT: number;
  nightCoalMT: number;
  fuelLiters: number;
  fuelPerMT: number;
  avgCycleMinutes: number;
  activeUnits: number;
  totalUnits: number;
  availabilityPct: number;
  anomalyCount: number;
  downtimeMinutes: number;
  rainfallMM: number;
  dieselCostIDR: number;
}

export interface ShiftPerformanceSummary {
  shiftId: ShiftId;
  label: string;
  shiftCount: number;
  coalMT: number;
  targetMT: number;
  attainmentPct: number;
  gapMT: number;
  avgFuelLMT: number;
  avgCycleMinutes: number;
  availabilityPct: number;
  anomalies: number;
  downtimeMinutes: number;
  avgRainfallMM: number;
  dieselCostIDR: number;
  targetMetShifts: number;
}

export interface PerformanceSummary {
  coalMT: number;
  targetMT: number;
  attainmentPct: number;
  gapMT: number;
  surplusMT: number;
  shiftCount: number;
  targetMetShifts: number;
  avgFuelLMT: number;
  avgCycleMinutes: number;
  availabilityPct: number;
  anomalies: number;
  downtimeMinutes: number;
  rainfallMM: number;
  dieselCostIDR: number;
  obBCM: number;
  strippingRatio: number;
  daysAboveFuelLimit: number;
  daysWithRain: number;
  bestDay: DailyPerformancePoint | null;
  worstDay: DailyPerformancePoint | null;
  previousWindowAttainmentPct: number | null;
  deltaAttainmentPts: number | null;
}

export interface PerformanceReport {
  windowDays: PerformanceWindow;
  shiftFilter: PerformanceShiftFilter;
  windowStart: string;
  windowEnd: string;
  daily: DailyPerformancePoint[];
  shifts: ShiftPerformanceSummary[];
  summary: PerformanceSummary;
  rowsIncluded: number;
  totalRowsAvailable: number;
}

interface RollingSummary {
  coalMT: number;
  targetMT: number;
  attainmentPct: number;
  fuelLiters: number;
  avgFuelLMT: number;
  avgCycleMinutes: number;
  availabilityPct: number;
  anomalies: number;
  downtimeMinutes: number;
  rainfallMM: number;
  dieselCostIDR: number;
  obBCM: number;
  strippingRatio: number;
  shiftCount: number;
  targetMetShifts: number;
}

function summarizeRows(rows: DailyKpi[]): RollingSummary {
  const coalMT = rows.reduce((acc, row) => acc + row.coalMT, 0);
  const targetMT = rows.reduce((acc, row) => acc + row.targetMT, 0);
  const fuelLiters = rows.reduce((acc, row) => acc + row.fuelLiters, 0);
  const obBCM = rows.reduce((acc, row) => acc + row.obBCM, 0);
  const activeUnits = rows.reduce((acc, row) => acc + row.activeUnits, 0);
  const totalUnits = rows.reduce((acc, row) => acc + row.totalUnits, 0);
  const cycleUnits = rows.reduce((acc, row) => acc + row.avgCycleMinutes * row.coalMT, 0);
  const anomalyCount = rows.reduce((acc, row) => acc + row.anomalyCount, 0);
  const downtimeMinutes = rows.reduce((acc, row) => acc + row.downtimeMinutes, 0);
  const rainfallMM = rows.reduce((acc, row) => acc + row.rainfallMM, 0);
  const dieselCostIDR = rows.reduce((acc, row) => acc + row.dieselCostIDR, 0);

  return {
    coalMT: round(coalMT, 0),
    targetMT: round(targetMT, 0),
    attainmentPct: targetMT > 0 ? round((coalMT / targetMT) * 100, 1) : 0,
    fuelLiters: round(fuelLiters, 0),
    avgFuelLMT: coalMT > 0 ? round(fuelLiters / coalMT, 2) : 0,
    avgCycleMinutes: coalMT > 0 ? round(cycleUnits / coalMT, 1) : 0,
    availabilityPct: totalUnits > 0 ? round((activeUnits / totalUnits) * 100, 1) : 0,
    anomalies: anomalyCount,
    downtimeMinutes: round(downtimeMinutes, 0),
    rainfallMM: round(rainfallMM, 1),
    dieselCostIDR: round(dieselCostIDR, 0),
    obBCM: round(obBCM, 0),
    strippingRatio: coalMT > 0 ? round(obBCM / coalMT, 2) : 0,
    shiftCount: rows.length,
    targetMetShifts: rows.filter((row) => row.coalMT >= row.targetMT).length,
  };
}

function buildDailyPoints(rows: DailyKpi[]): DailyPerformancePoint[] {
  const dates = Array.from(new Set(rows.map((row) => row.date))).sort();
  return dates.map((date) => {
    const dayRows = rows.filter((row) => row.date === date);
    const summary = summarizeRows(dayRows);
    return {
      date,
      label: shortDateLabel(date),
      coalMT: summary.coalMT,
      targetMT: summary.targetMT,
      attainmentPct: summary.attainmentPct,
      dayCoalMT: dayRows
        .filter((row) => row.shiftId === "day")
        .reduce((acc, row) => acc + row.coalMT, 0),
      nightCoalMT: dayRows
        .filter((row) => row.shiftId === "night")
        .reduce((acc, row) => acc + row.coalMT, 0),
      fuelLiters: summary.fuelLiters,
      fuelPerMT: summary.avgFuelLMT,
      avgCycleMinutes: summary.avgCycleMinutes,
      activeUnits: dayRows.reduce((acc, row) => acc + row.activeUnits, 0),
      totalUnits: dayRows.reduce((acc, row) => acc + row.totalUnits, 0),
      availabilityPct: summary.availabilityPct,
      anomalyCount: summary.anomalies,
      downtimeMinutes: summary.downtimeMinutes,
      rainfallMM: summary.rainfallMM,
      dieselCostIDR: summary.dieselCostIDR,
    };
  });
}

export function buildPerformanceReport(
  dailyKpis: DailyKpi[],
  options: { windowDays?: PerformanceWindow; shift?: PerformanceShiftFilter } = {}
): PerformanceReport {
  const windowDays = options.windowDays ?? 7;
  const shiftFilter = options.shift ?? "all";
  const sorted = dailyKpis
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.shiftId.localeCompare(b.shiftId));

  if (sorted.length === 0) {
    return {
      windowDays,
      shiftFilter,
      windowStart: "",
      windowEnd: "",
      daily: [],
      shifts: [],
      summary: {
        coalMT: 0,
        targetMT: 0,
        attainmentPct: 0,
        gapMT: 0,
        surplusMT: 0,
        shiftCount: 0,
        targetMetShifts: 0,
        avgFuelLMT: 0,
        avgCycleMinutes: 0,
        availabilityPct: 0,
        anomalies: 0,
        downtimeMinutes: 0,
        rainfallMM: 0,
        dieselCostIDR: 0,
        obBCM: 0,
        strippingRatio: 0,
        daysAboveFuelLimit: 0,
        daysWithRain: 0,
        bestDay: null,
        worstDay: null,
        previousWindowAttainmentPct: null,
        deltaAttainmentPts: null,
      },
      rowsIncluded: 0,
      totalRowsAvailable: 0,
    };
  }

  const windowEnd = sorted[sorted.length - 1].date;
  const windowStart = addDays(windowEnd, -(windowDays - 1));
  const previousEnd = addDays(windowStart, -1);
  const previousStart = addDays(previousEnd, -(windowDays - 1));

  const inWindow = sorted.filter(
    (row) => row.date >= windowStart && row.date <= windowEnd
  );
  const scoped = shiftFilter === "all" ? inWindow : inWindow.filter((row) => row.shiftId === shiftFilter);
  const previousScoped = sorted.filter((row) => {
    if (row.date < previousStart || row.date > previousEnd) return false;
    return shiftFilter === "all" ? true : row.shiftId === shiftFilter;
  });

  const summary = summarizeRows(scoped);
  const previousSummary = summarizeRows(previousScoped);
  const daily = buildDailyPoints(scoped);
  const shiftIds: ShiftId[] = shiftFilter === "all" ? ["day", "night"] : [shiftFilter];
  const shifts: ShiftPerformanceSummary[] = shiftIds.map((shiftId) => {
    const rows = scoped.filter((row) => row.shiftId === shiftId);
    const shiftSummary = summarizeRows(rows);
    return {
      shiftId,
      label: SHIFTS[shiftId].label,
      shiftCount: shiftSummary.shiftCount,
      coalMT: shiftSummary.coalMT,
      targetMT: shiftSummary.targetMT,
      attainmentPct: shiftSummary.attainmentPct,
      gapMT: Math.max(0, round(shiftSummary.targetMT - shiftSummary.coalMT, 0)),
      avgFuelLMT: shiftSummary.avgFuelLMT,
      avgCycleMinutes: shiftSummary.avgCycleMinutes,
      availabilityPct: shiftSummary.availabilityPct,
      anomalies: shiftSummary.anomalies,
      downtimeMinutes: shiftSummary.downtimeMinutes,
      avgRainfallMM: rows.length > 0 ? round(shiftSummary.rainfallMM / rows.length, 1) : 0,
      dieselCostIDR: shiftSummary.dieselCostIDR,
      targetMetShifts: shiftSummary.targetMetShifts,
    };
  });

  const sortedByAttainment = daily.slice().sort((a, b) => a.attainmentPct - b.attainmentPct);
  const bestDay = sortedByAttainment[sortedByAttainment.length - 1] ?? null;
  const worstDay = sortedByAttainment[0] ?? null;
  const hasPrevious = previousScoped.length > 0;

  return {
    windowDays,
    shiftFilter,
    windowStart,
    windowEnd,
    daily,
    shifts,
    summary: {
      coalMT: summary.coalMT,
      targetMT: summary.targetMT,
      attainmentPct: summary.attainmentPct,
      gapMT: Math.max(0, round(summary.targetMT - summary.coalMT, 0)),
      surplusMT: Math.max(0, round(summary.coalMT - summary.targetMT, 0)),
      shiftCount: summary.shiftCount,
      targetMetShifts: summary.targetMetShifts,
      avgFuelLMT: summary.avgFuelLMT,
      avgCycleMinutes: summary.avgCycleMinutes,
      availabilityPct: summary.availabilityPct,
      anomalies: summary.anomalies,
      downtimeMinutes: summary.downtimeMinutes,
      rainfallMM: summary.rainfallMM,
      dieselCostIDR: summary.dieselCostIDR,
      obBCM: summary.obBCM,
      strippingRatio: summary.strippingRatio,
      daysAboveFuelLimit: daily.filter((day) => day.fuelPerMT > FUEL_LIMIT_L_PER_MT).length,
      daysWithRain: daily.filter((day) => day.rainfallMM > 0).length,
      bestDay,
      worstDay,
      previousWindowAttainmentPct: hasPrevious ? previousSummary.attainmentPct : null,
      deltaAttainmentPts: hasPrevious
        ? round(summary.attainmentPct - previousSummary.attainmentPct, 1)
        : null,
    },
    rowsIncluded: scoped.length,
    totalRowsAvailable: sorted.length,
  };
}

// ---------------------------------------------------------------------------
// Shift handover
// ---------------------------------------------------------------------------

export type HandoverPriority = "Now" | "This shift" | "24h" | "Watch";
export type HandoverCategory = "Maintenance" | "Hauling" | "Fuel" | "Evidence" | "Port";

export interface HandoverAction {
  priority: HandoverPriority;
  category: HandoverCategory;
  title: string;
  detail: string;
  href: string;
  actionLabel: string;
  ownerRole: string;
}

export interface HandoverPreparedBy {
  name: string;
  roleLabel: string;
}

export interface HandoverRisk {
  unitId: string;
  model: string;
  type: string;
  route: string;
  score: number;
  band: string;
  horizon: string;
  serviceRemainingHours: number;
  activeWorkOrderIds: string[];
  openFieldCheckCodes: string[];
  drivers: Array<{ label: string; detail: string; points: number }>;
  recommendedAction: string;
}

export interface HandoverOutstandingWorkOrder {
  id: string;
  unitId: string;
  priority: MaintenanceOrder["priority"];
  issue: string;
  status: MaintenanceOrder["status"];
  assignedTo: string;
}

export interface HandoverOutstandingFieldCheck {
  code: string;
  unitId: string;
  status: FieldCheck["status"];
  failedCount: number;
  workOrderId: string | null;
  inspectorName: string;
  checkedAt: string;
  notes: string;
}

export interface HandoverOutstandingShipment {
  id: string;
  bargeName: string;
  tugName: string;
  status: BargeShipment["status"];
  coalMT: number;
  laycanEnd: string;
  demurrageUSD: number;
}

export interface HandoverReport {
  generatedAt: string;
  shiftId: ShiftId;
  shiftLabel: string;
  site: string;
  dateLabel: string;
  preparedBy: HandoverPreparedBy;
  summaryLine: string;
  kpis: {
    coalMT: number;
    targetMT: number;
    attainmentPct: number;
    gapMT: number;
    tripsRecorded: number;
    avgPayloadMT: number;
    avgCycleMinutes: number;
    tripsToTarget: number;
    idleRecoveryMT: number;
    idleRecoveryTrips: number;
    avgFuelPerMT: number;
    fuelCostIDR: number;
    flaggedTruckIds: string[];
    fuelExcessLiters: number;
    fuelExcessCostIDR: number;
    activeUnits: number;
    totalUnits: number;
    availabilityPct: number;
    anomalyCount: number;
  };
  risks: HandoverRisk[];
  normalUnits: number;
  actions: HandoverAction[];
  notes: string[];
  outstanding: {
    openWorkOrders: HandoverOutstandingWorkOrder[];
    openFieldChecks: HandoverOutstandingFieldCheck[];
    shipments: HandoverOutstandingShipment[];
    port: {
      stockpileMT: number;
      draftSurveyVariancePct: number;
      demurrageUSD: number;
      loadingCount: number;
      anchorageCount: number;
    } | null;
  };
  weather: {
    date: string;
    rainfallMM: number;
    downtimeMinutes: number;
  } | null;
  model: string;
}

function priorityRank(priority: MaintenanceOrder["priority"]): number {
  if (priority === "Critical") return 0;
  if (priority === "High") return 1;
  return 2;
}

function urgencyRank(urgency: HandoverPriority): number {
  if (urgency === "Now") return 0;
  if (urgency === "This shift") return 1;
  if (urgency === "24h") return 2;
  return 3;
}

function mapUrgency(urgency: OpsIntelligence["recommendations"][number]["urgency"]): HandoverPriority {
  if (urgency === "Now") return "Now";
  if (urgency === "This shift") return "This shift";
  if (urgency === "24h") return "24h";
  return "Watch";
}

export function buildHandoverReport(
  state: OpsState,
  options: {
    shiftId: ShiftId;
    preparedBy: HandoverPreparedBy;
    generatedAt?: string;
  }
): HandoverReport {
  const shiftId = options.shiftId;
  const shift = SHIFTS[shiftId];
  const units = state.unitsByShift[shiftId] ?? [];
  const kpis = computeShiftKPIs(units, state.dieselPrice);
  const intelligence = buildOpsIntelligence({
    shiftId,
    units,
    workOrders: state.workOrders,
    fieldChecks: state.fieldChecks.map(
      (check): IntelligenceFieldCheckRef => ({
        code: check.code,
        unitId: check.unitId,
        status: check.status,
        failedCount: check.failedCount,
      })
    ),
    dieselPrice: state.dieselPrice,
  });
  const production = intelligence.production;
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const latestDaily = state.dailyKpis
    .filter((row) => row.shiftId === shiftId)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .pop();

  const openWorkOrders = state.workOrders
    .filter((order) => order.status !== "Resolved")
    .slice()
    .sort(
      (a, b) =>
        priorityRank(a.priority) - priorityRank(b.priority) ||
        a.id.localeCompare(b.id)
    )
    .map((order) => ({
      id: order.id,
      unitId: order.unitId,
      priority: order.priority,
      issue: order.issue,
      status: order.status,
      assignedTo: order.assignedTo,
    }));

  const openFieldChecks = state.fieldChecks
    .filter((check) => check.status !== "Closed")
    .slice()
    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))
    .map((check) => ({
      code: check.code,
      unitId: check.unitId,
      status: check.status,
      failedCount: check.failedCount,
      workOrderId: check.workOrderId,
      inspectorName: check.inspectorName,
      checkedAt: check.checkedAt,
      notes: check.notes,
    }));

  const openFailedChecks = openFieldChecks.filter((check) => check.failedCount > 0);
  const outstandingShipments = state.shipments
    .filter((shipment) => shipment.status !== "Transshipped")
    .slice()
    .sort(
      (a, b) =>
        b.demurrageUSD - a.demurrageUSD ||
        a.laycanEnd.localeCompare(b.laycanEnd) ||
        a.id.localeCompare(b.id)
    )
    .map((shipment) => ({
      id: shipment.id,
      bargeName: shipment.bargeName,
      tugName: shipment.tugName,
      status: shipment.status,
      coalMT: shipment.coalMT,
      laycanEnd: shipment.laycanEnd,
      demurrageUSD: shipment.demurrageUSD,
    }));
  const loadingCount = outstandingShipments.filter((s) => s.status === "Loading").length;
  const anchorageCount = outstandingShipments.filter((s) => s.status === "At anchorage").length;
  const demurrageUSD = outstandingShipments.reduce((acc, s) => acc + s.demurrageUSD, 0);
  const port: HandoverReport["outstanding"]["port"] = state.portMetrics
    ? {
        stockpileMT: state.portMetrics.stockpileMT,
        draftSurveyVariancePct: state.portMetrics.draftSurveyVariancePct,
        demurrageUSD,
        loadingCount,
        anchorageCount,
      }
    : null;

  const actions: HandoverAction[] = intelligence.recommendations.map((rec) => ({
    priority: mapUrgency(rec.urgency),
    category: rec.category,
    title: rec.title,
    detail: rec.detail,
    href: rec.href,
    actionLabel: rec.actionLabel,
    ownerRole:
      rec.category === "Maintenance"
        ? "Planner / Workshop"
        : rec.category === "Fuel"
          ? "Fuel supervisor / Planner"
          : "Dispatch / Ops Planner",
  }));

  if (openFailedChecks.length > 0) {
    actions.push({
      priority: "This shift",
      category: "Evidence",
      title: `Verify ${openFieldChecks.length} open P2H check${openFieldChecks.length === 1 ? "" : "s"}`,
      detail: `${openFailedChecks
        .map(
          (check) =>
            `${check.code} ${check.unitId} (${check.failedCount} failed item${check.failedCount === 1 ? "" : "s"}${check.workOrderId ? `, ${check.workOrderId}` : ""})`
        )
        .join("; ")}. Planner or Manager verifies failed evidence before the check can close; supervisors cannot verify their own checks.`,
      href: "/field-checks",
      actionLabel: "Open field checks",
      ownerRole: "Ops Planner / Manager",
    });
  }

  if (port) {
    const varianceRisk = port.draftSurveyVariancePct > 0.5;
    actions.push({
      priority: varianceRisk ? "This shift" : "Watch",
      category: "Port",
      title: varianceRisk
        ? "Resolve draft-survey variance before the next sailing"
        : "Confirm barge queue and laycan for the incoming shift",
      detail: `Stockpile ${port.stockpileMT.toLocaleString("en-US")} MT · ${port.loadingCount} loading · ${port.anchorageCount} at anchorage · demurrage exposure $${port.demurrageUSD.toLocaleString("en-US")} · draft survey variance ${port.draftSurveyVariancePct}% (tolerance 0.5%).`,
      href: "/port",
      actionLabel: "Open port & barge",
      ownerRole: "Ops Planner / Jetty",
    });
  }

  actions.sort((a, b) => urgencyRank(a.priority) - urgencyRank(b.priority));
  const cappedActions = actions.slice(0, 7);

  const risks: HandoverRisk[] = intelligence.maintenance
    .filter((risk) => risk.band !== "Normal")
    .slice(0, 4)
    .map((risk) => ({
      unitId: risk.unitId,
      model: risk.model,
      type: risk.type,
      route: risk.route,
      score: risk.score,
      band: risk.band,
      horizon: risk.horizon,
      serviceRemainingHours: risk.serviceRemainingHours,
      activeWorkOrderIds: risk.activeWorkOrderIds,
      openFieldCheckCodes: risk.openFieldCheckCodes,
      drivers: risk.drivers.map((driver) => ({
        label: driver.label,
        detail: driver.detail,
        points: driver.points,
      })),
      recommendedAction: risk.recommendedAction,
    }));
  const normalUnits = intelligence.maintenance.filter((risk) => risk.band === "Normal").length;

  const notes: string[] = [
    `Production closed at ${production.actualMT.toLocaleString("en-US")} MT vs ${production.targetMT.toLocaleString("en-US")} MT target (${production.progressPct}%) — ${
      production.gapMT > 0
        ? `gap ${production.gapMT.toLocaleString("en-US")} MT ≈ ${production.tripsToTarget} extra trips at ${production.avgPayloadMT} MT payload.`
        : "target met."
    }`,
    `Hauling: ${production.idleRecoveryMT.toLocaleString("en-US")} MT capacity equivalent recoverable from flagged idle time${
      production.bottleneckUnit
        ? `; primary constraint ${production.bottleneckUnit.unitId} (${production.bottleneckUnit.idleMinutes} min idle, ${production.bottleneckUnit.route}).`
        : "; no truck at ≥ 60 min idle."
    }`,
    `Fuel: ${production.fuelExcessLiters.toLocaleString("en-US")} L above baseline across ${production.flaggedFuelUnits.length} truck${production.flaggedFuelUnits.length === 1 ? "" : "s"} ≈ Rp ${production.fuelExcessCostIDR.toLocaleString("en-US")}/shift.`,
    `Field checks: ${openFieldChecks.length} open/verified · ${openFailedChecks.length} with failed evidence · ${state.fieldChecks.filter((check) => check.status === "Closed").length} closed. Open work orders: ${openWorkOrders.length} (${openWorkOrders.filter((order) => order.priority === "Critical").length} Critical).`,
    `Fleet: ${kpis.activeCount}/${kpis.totalUnits} active · ${kpis.anomalyCount} flagged anomalies · availability ${production.actualMT > 0 ? round((kpis.activeCount / Math.max(1, kpis.totalUnits)) * 100, 1) : 0}%.`,
  ];
  if (port) {
    notes.push(
      `Port: stockpile ${port.stockpileMT.toLocaleString("en-US")} MT · ${port.loadingCount} loading · ${port.anchorageCount} at anchorage · demurrage exposure $${port.demurrageUSD.toLocaleString("en-US")} · draft variance ${port.draftSurveyVariancePct}%${port.draftSurveyVariancePct > 0.5 ? " (above 0.5% tolerance)" : ""}.`
    );
  }
  if (latestDaily) {
    notes.push(
      `Last recorded ${shift.label} (${latestDaily.date}): rainfall ${latestDaily.rainfallMM} mm · downtime ${latestDaily.downtimeMinutes} min · anomalies ${latestDaily.anomalyCount}.`
    );
  }

  const summaryLine =
    `${shift.label}: ${production.actualMT.toLocaleString("en-US")} MT vs ${production.targetMT.toLocaleString("en-US")} MT target (${production.progressPct}%)` +
    (production.gapMT > 0
      ? `, gap ${production.gapMT.toLocaleString("en-US")} MT ≈ ${production.tripsToTarget} trips.`
      : ", target met.") +
    (risks.length > 0
      ? ` Watch ${risks
          .slice(0, 2)
          .map((risk) => `${risk.unitId} (${risk.band} ${risk.score}/100)`)
          .join(" and ")}; ${cappedActions.filter((action) => action.priority === "Now").length} immediate handover action(s).`
      : " No elevated maintenance risk on this snapshot.");

  return {
    generatedAt,
    shiftId,
    shiftLabel: shift.label,
    site: shift.site,
    dateLabel: latestDaily ? longDateLabel(latestDaily.date) : longDateLabel(generatedAt.slice(0, 10)),
    preparedBy: options.preparedBy,
    summaryLine,
    kpis: {
      coalMT: production.actualMT,
      targetMT: production.targetMT,
      attainmentPct: production.progressPct,
      gapMT: production.gapMT,
      tripsRecorded: production.tripsRecorded,
      avgPayloadMT: production.avgPayloadMT,
      avgCycleMinutes: production.avgCycleMinutes,
      tripsToTarget: production.tripsToTarget,
      idleRecoveryMT: production.idleRecoveryMT,
      idleRecoveryTrips: production.idleRecoveryTrips,
      avgFuelPerMT: round(kpis.avgFuelPerMT, 2),
      fuelCostIDR: kpis.fuelCostIDR,
      flaggedTruckIds: production.flaggedFuelUnits.map((entry) => entry.unitId),
      fuelExcessLiters: production.fuelExcessLiters,
      fuelExcessCostIDR: production.fuelExcessCostIDR,
      activeUnits: kpis.activeCount,
      totalUnits: kpis.totalUnits,
      availabilityPct:
        kpis.totalUnits > 0 ? round((kpis.activeCount / kpis.totalUnits) * 100, 1) : 0,
      anomalyCount: kpis.anomalyCount,
    },
    risks,
    normalUnits,
    actions: cappedActions,
    notes,
    outstanding: {
      openWorkOrders,
      openFieldChecks,
      shipments: outstandingShipments,
      port,
    },
    weather: latestDaily
      ? {
          date: latestDaily.date,
          rainfallMM: latestDaily.rainfallMM,
          downtimeMinutes: latestDaily.downtimeMinutes,
        }
      : null,
    model: intelligence.model.name,
  };
}

export function formatHandoverText(report: HandoverReport): string {
  const lines: string[] = [
    `MineOps AI · Shift handover — ${report.shiftLabel}`,
    `${report.site} · ${report.dateLabel} (WITA)`,
    `Prepared by ${report.preparedBy.name} (${report.preparedBy.roleLabel}) · generated ${report.generatedAt}`,
    "",
    report.summaryLine,
    "",
    "Shift snapshot",
    `• Production: ${report.kpis.coalMT.toLocaleString("en-US")} MT vs ${report.kpis.targetMT.toLocaleString("en-US")} MT target (${report.kpis.attainmentPct}%); ${report.kpis.tripsRecorded} trips, avg payload ${report.kpis.avgPayloadMT} MT, avg cycle ${report.kpis.avgCycleMinutes} min.`,
    `• Fleet: ${report.kpis.activeUnits}/${report.kpis.totalUnits} active (${report.kpis.availabilityPct}%); ${report.kpis.anomalyCount} flagged anomalies.`,
    `• Fuel: ${report.kpis.avgFuelPerMT} L/MT (limit ${FUEL_LIMIT_L_PER_MT}); ${report.kpis.fuelExcessLiters.toLocaleString("en-US")} L above baseline ≈ Rp ${report.kpis.fuelExcessCostIDR.toLocaleString("en-US")}/shift; flagged ${report.kpis.flaggedTruckIds.join(", ") || "none"}.`,
    "",
    "Priority actions for the incoming shift",
    ...report.actions.map(
      (action, index) =>
        `${index + 1}. [${action.priority}] ${action.title} — ${action.detail} (Owner: ${action.ownerRole}; ${action.actionLabel})`
    ),
    "",
    "Outstanding items",
    `• Open work orders (${report.outstanding.openWorkOrders.length}): ${
      report.outstanding.openWorkOrders
        .map((order) => `${order.id} ${order.unitId} ${order.priority} ${order.status}`)
        .join("; ") || "none"
    }`,
    `• Open field checks (${report.outstanding.openFieldChecks.length}): ${
      report.outstanding.openFieldChecks
        .map(
          (check) =>
            `${check.code} ${check.unitId} ${check.status} ${check.failedCount} failed${check.workOrderId ? ` → ${check.workOrderId}` : ""}`
        )
        .join("; ") || "none"
    }`,
    `• Active shipments (${report.outstanding.shipments.length}): ${
      report.outstanding.shipments
        .map(
          (shipment) =>
            `${shipment.id} ${shipment.bargeName} ${shipment.status} ${shipment.coalMT} MT demurrage $${shipment.demurrageUSD.toLocaleString("en-US")}`
        )
        .join("; ") || "none"
    }`,
    report.outstanding.port
      ? `• Port: stockpile ${report.outstanding.port.stockpileMT.toLocaleString("en-US")} MT · draft variance ${report.outstanding.port.draftSurveyVariancePct}% · demurrage exposure $${report.outstanding.port.demurrageUSD.toLocaleString("en-US")}.`
      : "• Port: no port metrics snapshot.",
    "",
    "Generated from the deterministic operations snapshot; Ops Intelligence is an explainable baseline, not a trained ML model. Planner/Manager review required before dispatch, service or work-order decisions.",
  ];
  return lines.join("\n");
}
