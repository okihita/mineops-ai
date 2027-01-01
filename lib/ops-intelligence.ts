import {
  DIESEL_PRICE_IDR,
  FUEL_VARIANCE_THRESHOLD,
  SHIFTS,
  computeShiftKPIs,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "./fleet-data";

export const INTELLIGENCE_MODEL = "predictive-baseline-v1";
export const CYCLE_TARGET_MINUTES = 45;

export type RiskBand = "Critical" | "High" | "Watch" | "Normal";

export interface IntelligenceFieldCheckRef {
  code: string;
  unitId: string;
  status: "Open" | "Verified" | "Closed";
  failedCount: number;
}

export interface IntelligenceInput {
  shiftId: ShiftId;
  units: FleetUnit[];
  workOrders: MaintenanceOrder[];
  fieldChecks: IntelligenceFieldCheckRef[];
  dieselPrice?: number;
}

export interface RiskDriver {
  code: string;
  label: string;
  detail: string;
  points: number;
}

export interface UnitRiskAssessment {
  unitId: string;
  model: string;
  type: FleetUnit["type"];
  route: string;
  score: number;
  band: RiskBand;
  horizon: string;
  serviceRemainingHours: number;
  activeWorkOrderIds: string[];
  openFieldCheckCodes: string[];
  drivers: RiskDriver[];
  recommendedAction: string;
}

export interface RouteEfficiency {
  route: string;
  truckCount: number;
  trips: number;
  payloadMT: number;
  fuelLiters: number;
  avgPayloadMT: number;
  avgCycleMinutes: number;
  fuelRate: number;
  baselineRate: number;
  variancePct: number;
  idleMinutes: number;
  flaggedTruckIds: string[];
  status: "Balanced" | "Watch" | "Fuel risk" | "Bottleneck";
}

export interface IdleRecoveryUnit {
  unitId: string;
  route: string;
  idleMinutes: number;
  recoverableTrips: number;
  recoverableMT: number;
  note: string;
}

export interface FuelExcessUnit {
  unitId: string;
  route: string;
  excessPct: number;
  excessLiters: number;
  excessCostIDR: number;
}

export interface RecoveryRecommendation {
  id: string;
  category: "Maintenance" | "Hauling" | "Fuel";
  urgency: "Now" | "24h" | "This shift" | "This week";
  title: string;
  detail: string;
  impactMT?: number;
  impactIDR?: number;
  unitId?: string;
  href: string;
  actionLabel: string;
}

export interface ModelCard {
  name: string;
  version: string;
  trained: boolean;
  description: string;
  inputs: string[];
  weights: Array<{ label: string; points: string; rationale: string }>;
  limitations: string[];
  nextSteps: string[];
}

export interface ProductionIntelligence {
  targetMT: number;
  actualMT: number;
  gapMT: number;
  progressPct: number;
  tripsRecorded: number;
  avgPayloadMT: number;
  avgCycleMinutes: number;
  cycleTargetMinutes: number;
  tripsToTarget: number;
  idleRecoveryMT: number;
  idleRecoveryTrips: number;
  idleRecoveryUnits: IdleRecoveryUnit[];
  remainingGapAfterIdleMT: number;
  remainingTripsAfterIdle: number;
  fuelExcessLiters: number;
  fuelExcessCostIDR: number;
  fuelExcessCost60ShiftsIDR: number;
  flaggedFuelUnits: FuelExcessUnit[];
  routes: RouteEfficiency[];
  bottleneckUnit: {
    unitId: string;
    route: string;
    idleMinutes: number;
    recoverableMT: number;
    note: string;
  } | null;
}

export interface OpsIntelligence {
  shiftId: ShiftId;
  shiftLabel: string;
  dieselPrice: number;
  model: ModelCard;
  maintenance: UnitRiskAssessment[];
  production: ProductionIntelligence;
  recommendations: RecoveryRecommendation[];
  brief: string;
}

const WEIGHTS = {
  serviceOverdue: 55,
  serviceDue50: 40,
  serviceDue150: 20,
  serviceDue300: 8,
  workOrderCritical: 28,
  workOrderHigh: 18,
  workOrderRoutine: 8,
  fieldCheckOpen: 15,
  fieldCheckVerified: 8,
  idleExtended: 8,
  statusMaintenanceDue: 12,
  statusIdle: 4,
  cycleSevere: 6,
  cycleAbove: 2,
} as const;

const MODEL: ModelCard = {
  name: "MineOps Explainable Operations Baseline",
  version: INTELLIGENCE_MODEL,
  trained: false,
  description:
    "Transparent weighted heuristic over the live shift snapshot. It is an explainable decision-support baseline, not a trained ML model and not a calibrated failure probability.",
  inputs: [
    "Engine hours vs service interval",
    "Per-truck fuel rate (L/MT) vs baseline",
    "Active work orders and priority",
    "Open / verified P2H field-check failures",
    "Idle minutes and cycle time vs target",
    "Unit status flag (Maintenance Due / Idle / Hauling)",
  ],
  weights: [
    {
      label: "Service overdue / due soon",
      points: "+55 / +40 / +20 / +8",
      rationale: "Engine hours beyond or near the service interval are the strongest leading indicator in this dataset.",
    },
    {
      label: "Active work order",
      points: "+28 Critical / +18 High / +8 Routine",
      rationale: "An unresolved defect already logged by the workshop raises asset risk.",
    },
    {
      label: "P2H failed item",
      points: "+15 Open / +8 Verified",
      rationale: "Failed pre-start evidence is a recent field signal that the unit may leave the bay unfit.",
    },
    {
      label: "Fuel variance above +15%",
      points: "+10 to +22",
      rationale: "Excess L/MT can indicate injector, air-filter or operating inefficiency; capped to avoid dominating.",
    },
    {
      label: "Extended idle (≥ 60 min)",
      points: "+8",
      rationale: "Long idle can signal a queue, operator issue or developing mechanical problem.",
    },
    {
      label: "Status flag / cycle over target",
      points: "+12 Maintenance Due · +4 Idle · +2–6 cycle",
      rationale: "Small residual signal from the unit status and cycle-time overrun.",
    },
  ],
  limitations: [
    "Weights are expert assumptions, not probabilities learned from historical failures.",
    "Scores use the current shift snapshot only; no multi-week trend, OEM telemetry or vibration data yet.",
    "Idle-to-trips recovery is a capacity equivalent (idle ÷ average cycle × average payload), not a guaranteed forecast.",
    "Fuel excess assumes the current shift burn persists; per-unit fuel is shift-aggregate data.",
    "Human review is required before dispatch, service or work-order decisions.",
  ],
  nextSteps: [
    "Collect 6–12 months of engine-hour, work-order, defect and failure history with outcomes.",
    "Train a survival / classification baseline (e.g. gradient-boosted trees) and calibrate it against workshop outcomes.",
    "Evaluate with precision@k, recall at lead time, Brier score and drift monitoring before any production use.",
    "Keep a human-in-the-loop approval gate and log every prediction/version for audit.",
  ],
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function fuelRate(unit: FleetUnit): number {
  return unit.payloadMT > 0 ? unit.fuelLiters / unit.payloadMT : 0;
}

function excessForTruck(unit: FleetUnit): FuelExcessUnit | null {
  if (
    unit.type !== "Dump Truck" ||
    unit.payloadMT <= 0 ||
    unit.baselineLitersPerMT <= 0
  ) {
    return null;
  }
  const rate = fuelRate(unit);
  if (rate <= unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD) return null;
  const excessPct = Math.round(
    ((rate - unit.baselineLitersPerMT) / unit.baselineLitersPerMT) * 100
  );
  const excessLiters = round1(
    unit.fuelLiters - unit.baselineLitersPerMT * unit.payloadMT
  );
  return {
    unitId: unit.id,
    route: unit.route,
    excessPct,
    excessLiters: Math.max(0, excessLiters),
    excessCostIDR: 0,
  };
}

function bandFor(score: number): RiskBand {
  if (score >= 65) return "Critical";
  if (score >= 45) return "High";
  if (score >= 25) return "Watch";
  return "Normal";
}

function horizonFor(band: RiskBand): string {
  switch (band) {
    case "Critical":
      return "Act before dispatch";
    case "High":
      return "Within 24 hours";
    case "Watch":
      return "This week";
    default:
      return "Routine monitoring";
  }
}

function orderPoints(priority: MaintenanceOrder["priority"]): number {
  switch (priority) {
    case "Critical":
      return WEIGHTS.workOrderCritical;
    case "High":
      return WEIGHTS.workOrderHigh;
    default:
      return WEIGHTS.workOrderRoutine;
  }
}

function orderRank(priority: MaintenanceOrder["priority"]): number {
  return priority === "Critical" ? 0 : priority === "High" ? 1 : 2;
}

function buildUnitRisk(
  unit: FleetUnit,
  workOrders: MaintenanceOrder[],
  checks: IntelligenceFieldCheckRef[]
): UnitRiskAssessment {
  const drivers: RiskDriver[] = [];
  const remaining = unit.serviceIntervalHours - unit.engineHours;
  const activeOrders = workOrders
    .filter((order) => order.unitId === unit.id && order.status !== "Resolved")
    .sort(
      (a, b) =>
        orderRank(a.priority) - orderRank(b.priority) ||
        a.id.localeCompare(b.id)
    );

  if (remaining <= 0) {
    drivers.push({
      code: "service_overdue",
      label: "Service overdue",
      detail: `${Math.abs(remaining)} h past interval (${unit.engineHours}/${unit.serviceIntervalHours} h)`,
      points: WEIGHTS.serviceOverdue,
    });
  } else if (remaining <= 50) {
    drivers.push({
      code: "service_due_50",
      label: "Service due within 50 h",
      detail: `${remaining} h remaining (${unit.engineHours}/${unit.serviceIntervalHours} h)`,
      points: WEIGHTS.serviceDue50,
    });
  } else if (remaining <= 150) {
    drivers.push({
      code: "service_due_150",
      label: "Service window approaching",
      detail: `${remaining} h remaining (${unit.engineHours}/${unit.serviceIntervalHours} h)`,
      points: WEIGHTS.serviceDue150,
    });
  } else if (remaining <= 300) {
    drivers.push({
      code: "service_due_300",
      label: "Service planning window",
      detail: `${remaining} h remaining (${unit.engineHours}/${unit.serviceIntervalHours} h)`,
      points: WEIGHTS.serviceDue300,
    });
  }

  activeOrders.forEach((order) => {
    drivers.push({
      code: `work_order_${order.priority.toLowerCase()}`,
      label: `${order.priority} work order`,
      detail: `${order.id} · ${order.status} — ${order.issue}`,
      points: orderPoints(order.priority),
    });
  });

  const activeChecks = checks
    .filter(
      (check) =>
        check.unitId === unit.id &&
        check.status !== "Closed" &&
        check.failedCount > 0
    )
    .sort((a, b) => {
      if (a.status === b.status) return a.code.localeCompare(b.code);
      return a.status === "Open" ? -1 : 1;
    });
  const openCheck = activeChecks[0];
  if (openCheck) {
    drivers.push({
      code: "p2h_failed",
      label: `${openCheck.status} P2H failure`,
      detail: `${openCheck.code} · ${openCheck.failedCount} failed item${openCheck.failedCount === 1 ? "" : "s"}`,
      points:
        openCheck.status === "Open"
          ? WEIGHTS.fieldCheckOpen
          : WEIGHTS.fieldCheckVerified,
    });
  }

  const fuel = excessForTruck(unit);
  if (fuel) {
    drivers.push({
      code: "fuel_excess",
      label: "Fuel burn above threshold",
      detail: `${fuelRate(unit).toFixed(2)} L/MT vs ${unit.baselineLitersPerMT.toFixed(2)} baseline (+${fuel.excessPct}%)`,
      points: Math.min(22, Math.max(10, Math.round(fuel.excessPct * 0.6))),
    });
  }

  if (unit.idleMinutes >= 60) {
    drivers.push({
      code: "extended_idle",
      label: "Extended idle",
      detail: `${unit.idleMinutes} min idle — ${unit.note}`,
      points: WEIGHTS.idleExtended,
    });
  }

  if (unit.status === "Maintenance Due") {
    drivers.push({
      code: "status_maintenance_due",
      label: "Flagged Maintenance Due",
      detail: unit.note,
      points: WEIGHTS.statusMaintenanceDue,
    });
  } else if (unit.status === "Idle") {
    drivers.push({
      code: "status_idle",
      label: "Flagged Idle",
      detail: unit.note,
      points: WEIGHTS.statusIdle,
    });
  }

  if (unit.cycleMinutes > CYCLE_TARGET_MINUTES) {
    drivers.push({
      code: "cycle_over",
      label: "Cycle above target",
      detail: `${unit.cycleMinutes} min vs ${CYCLE_TARGET_MINUTES} min target`,
      points:
        unit.cycleMinutes >= 50
          ? WEIGHTS.cycleSevere
          : WEIGHTS.cycleAbove,
    });
  }

  const score = Math.min(
    100,
    drivers.reduce((total, driver) => total + driver.points, 0)
  );
  const band = bandFor(score);
  const sortedDrivers = [...drivers].sort(
    (a, b) => b.points - a.points || a.code.localeCompare(b.code)
  );

  let recommendedAction: string;
  if (remaining <= 50) {
    const service =
      remaining <= 0
        ? "Schedule service immediately — overdue"
        : `Schedule service within the next ${Math.max(0, remaining)} engine hours`;
    const extras: string[] = [];
    if (fuel) extras.push("inspect injectors and air filter for excess burn");
    if (
      activeOrders[0] &&
      (activeOrders[0].priority === "Critical" ||
        activeOrders[0].priority === "High")
    ) {
      extras.push(`clear ${activeOrders[0].id} before dispatch`);
    }
    if (remaining <= 10) extras.push("hold from dispatch until workshop release");
    recommendedAction = extras.length
      ? `${service}; ${extras.join("; ")}.`
      : `${service}.`;
  } else if (
    activeOrders[0] &&
    (activeOrders[0].priority === "Critical" ||
      activeOrders[0].priority === "High")
  ) {
    recommendedAction = `Escalate ${activeOrders[0].id} (${activeOrders[0].priority}) with ${activeOrders[0].assignedTo}; keep the unit out of dispatch until released.`;
  } else if (fuel) {
    recommendedAction = `Inspect fuel system (+${fuel.excessPct}% vs baseline): injectors, air filter, tyre pressure and operator technique.`;
  } else if (unit.idleMinutes >= 60) {
    recommendedAction = `Rebalance dispatch around ${unit.route} to cut ${unit.idleMinutes} min idle (${unit.note}).`;
  } else if (openCheck) {
    recommendedAction = `Review P2H ${openCheck.code} (${openCheck.status}) failed item with the supervisor before next dispatch.`;
  } else {
    recommendedAction =
      "No immediate action; continue routine P2H and service monitoring.";
  }

  return {
    unitId: unit.id,
    model: unit.model,
    type: unit.type,
    route: unit.route,
    score,
    band,
    horizon: horizonFor(band),
    serviceRemainingHours: remaining,
    activeWorkOrderIds: activeOrders.map((order) => order.id),
    openFieldCheckCodes: activeChecks.map((check) => check.code),
    drivers: sortedDrivers,
    recommendedAction,
  };
}

export function buildOpsIntelligence(input: IntelligenceInput): OpsIntelligence {
  const shift = SHIFTS[input.shiftId];
  const units = input.units;
  const dieselPrice =
    Number.isFinite(input.dieselPrice) && (input.dieselPrice ?? 0) > 0
      ? (input.dieselPrice as number)
      : DIESEL_PRICE_IDR;
  const kpis = computeShiftKPIs(units, dieselPrice);

  const maintenance = units
    .map((unit) => buildUnitRisk(unit, input.workOrders, input.fieldChecks))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.serviceRemainingHours - b.serviceRemainingHours ||
        a.unitId.localeCompare(b.unitId)
    );

  const trucks = units.filter((unit) => unit.type === "Dump Truck");
  const totalPayload = trucks.reduce((sum, unit) => sum + unit.payloadMT, 0);
  const totalTrips = trucks.reduce((sum, unit) => sum + unit.trips, 0);
  const avgPayloadMT = totalTrips > 0 ? round1(totalPayload / totalTrips) : 0;
  const activeTruckCycles = trucks.filter(
    (unit) => unit.trips > 0 && unit.cycleMinutes > 0
  );
  const avgCycleMinutes =
    activeTruckCycles.length > 0
      ? Math.round(
          activeTruckCycles.reduce((sum, unit) => sum + unit.cycleMinutes, 0) /
            activeTruckCycles.length
        )
      : 0;

  const actualMT = kpis.totalCoalMT;
  const targetMT = shift.targetMT;
  const gapMT = Math.max(0, targetMT - actualMT);
  const progressPct =
    targetMT > 0 ? Math.round((actualMT / targetMT) * 100) : 0;
  const tripsToTarget =
    gapMT > 0 && avgPayloadMT > 0 ? Math.ceil(gapMT / avgPayloadMT) : 0;

  const idleRecoveryUnits: IdleRecoveryUnit[] = trucks
    .filter((unit) => unit.idleMinutes >= 60)
    .sort((a, b) => b.idleMinutes - a.idleMinutes)
    .map((unit) => {
      const recoverableTrips =
        avgCycleMinutes > 0 ? round1(unit.idleMinutes / avgCycleMinutes) : 0;
      const recoverableMT =
        avgCycleMinutes > 0 && avgPayloadMT > 0
          ? Math.round((unit.idleMinutes / avgCycleMinutes) * avgPayloadMT)
          : 0;
      return {
        unitId: unit.id,
        route: unit.route,
        idleMinutes: unit.idleMinutes,
        recoverableTrips,
        recoverableMT,
        note: unit.note,
      };
    });
  const idleRecoveryMT = idleRecoveryUnits.reduce(
    (sum, unit) => sum + unit.recoverableMT,
    0
  );
  const idleRecoveryTrips = round1(
    idleRecoveryUnits.reduce((sum, unit) => sum + unit.recoverableTrips, 0)
  );
  const remainingGapAfterIdleMT = Math.max(0, gapMT - idleRecoveryMT);
  const remainingTripsAfterIdle =
    remainingGapAfterIdleMT > 0 && avgPayloadMT > 0
      ? Math.ceil(remainingGapAfterIdleMT / avgPayloadMT)
      : 0;

  const flaggedFuelUnits: FuelExcessUnit[] = trucks
    .map((unit) => excessForTruck(unit))
    .filter((entry): entry is FuelExcessUnit => entry !== null)
    .map((entry) => ({
      ...entry,
      excessCostIDR: Math.round(entry.excessLiters * dieselPrice),
    }))
    .sort((a, b) => b.excessLiters - a.excessLiters);
  const fuelExcessLiters = round1(
    flaggedFuelUnits.reduce((sum, entry) => sum + entry.excessLiters, 0)
  );
  const fuelExcessCostIDR = Math.round(fuelExcessLiters * dieselPrice);
  const fuelExcessCost60ShiftsIDR = fuelExcessCostIDR * 60;

  const routeMap = new Map<
    string,
    { units: FleetUnit[]; flagged: FuelExcessUnit[] }
  >();
  trucks.forEach((unit) => {
    const bucket = routeMap.get(unit.route) ?? { units: [], flagged: [] };
    bucket.units.push(unit);
    routeMap.set(unit.route, bucket);
  });
  flaggedFuelUnits.forEach((entry) => {
    const bucket = routeMap.get(entry.route);
    if (bucket) bucket.flagged.push(entry);
  });
  const routes: RouteEfficiency[] = [...routeMap.entries()]
    .map(([route, bucket]) => {
      const payloadMT = bucket.units.reduce((sum, unit) => sum + unit.payloadMT, 0);
      const fuelLiters = bucket.units.reduce((sum, unit) => sum + unit.fuelLiters, 0);
      const trips = bucket.units.reduce((sum, unit) => sum + unit.trips, 0);
      const baselineWeighted =
        payloadMT > 0
          ? bucket.units.reduce(
              (sum, unit) => sum + unit.baselineLitersPerMT * unit.payloadMT,
              0
            ) / payloadMT
          : 0;
      const rate = payloadMT > 0 ? fuelLiters / payloadMT : 0;
      const variancePct =
        baselineWeighted > 0
          ? Math.round(((rate - baselineWeighted) / baselineWeighted) * 100)
          : 0;
      const cycles = bucket.units.filter(
        (unit) => unit.trips > 0 && unit.cycleMinutes > 0
      );
      const avgCycle =
        cycles.length > 0
          ? Math.round(
              cycles.reduce((sum, unit) => sum + unit.cycleMinutes, 0) /
                cycles.length
            )
          : 0;
      const idleMinutes = bucket.units.reduce(
        (sum, unit) => sum + unit.idleMinutes,
        0
      );
      const hasIdleBottleneck = bucket.units.some(
        (unit) => unit.idleMinutes >= 60
      );
      const status: RouteEfficiency["status"] = hasIdleBottleneck
        ? "Bottleneck"
        : bucket.flagged.length > 0 || variancePct > 15
          ? "Fuel risk"
          : avgCycle > CYCLE_TARGET_MINUTES
            ? "Watch"
            : "Balanced";
      return {
        route,
        truckCount: bucket.units.length,
        trips,
        payloadMT,
        fuelLiters,
        avgPayloadMT: trips > 0 ? round1(payloadMT / trips) : 0,
        avgCycleMinutes: avgCycle,
        fuelRate: Math.round(rate * 100) / 100,
        baselineRate: Math.round(baselineWeighted * 100) / 100,
        variancePct,
        idleMinutes,
        flaggedTruckIds: bucket.flagged.map((entry) => entry.unitId),
        status,
      };
    })
    .sort((a, b) => b.payloadMT - a.payloadMT);

  const bottleneckSource = trucks
    .filter((unit) => unit.idleMinutes >= 60)
    .sort((a, b) => b.idleMinutes - a.idleMinutes)[0];
  const bottleneckRecovery = idleRecoveryUnits.find(
    (entry) => entry.unitId === bottleneckSource?.id
  );
  const bottleneckUnit =
    bottleneckSource && bottleneckRecovery
      ? {
          unitId: bottleneckSource.id,
          route: bottleneckSource.route,
          idleMinutes: bottleneckSource.idleMinutes,
          recoverableMT: bottleneckRecovery.recoverableMT,
          note: bottleneckSource.note,
        }
      : null;

  const urgencyRank: Record<RecoveryRecommendation["urgency"], number> = {
    Now: 0,
    "24h": 1,
    "This shift": 2,
    "This week": 3,
  };
  const recommendations: RecoveryRecommendation[] = [];
  maintenance
    .filter((risk) => risk.score >= 45)
    .slice(0, 2)
    .forEach((risk) => {
      recommendations.push({
        id: `maintenance_${risk.unitId}`,
        category: "Maintenance",
        urgency: risk.band === "Critical" ? "Now" : "24h",
        title: `Prioritise ${risk.unitId} — ${risk.band.toLowerCase()} maintenance risk`,
        detail: risk.recommendedAction,
        unitId: risk.unitId,
        href: "/maintenance",
        actionLabel: "Open maintenance",
      });
    });
  if (bottleneckUnit) {
    const recovery = idleRecoveryUnits.find(
      (entry) => entry.unitId === bottleneckUnit.unitId
    );
    recommendations.push({
      id: "hauling_idle_recovery",
      category: "Hauling",
      urgency: "Now",
      title: `Clear the idle bottleneck on ${bottleneckUnit.unitId}`,
      detail: `${bottleneckUnit.idleMinutes} min idle at ${bottleneckUnit.route} (${bottleneckUnit.note}). Idle-to-trips capacity equivalent ≈ ${recovery?.recoverableTrips ?? 0} trips / ${bottleneckUnit.recoverableMT} MT at the current ${avgPayloadMT} MT average payload; confirm the queue or loading cause with dispatch.`,
      impactMT: bottleneckUnit.recoverableMT,
      unitId: bottleneckUnit.unitId,
      href: "/trips",
      actionLabel: "Open trips",
    });
  }
  if (gapMT > 0 && tripsToTarget > 0) {
    recommendations.push({
      id: "production_target_gap",
      category: "Hauling",
      urgency: "This shift",
      title: `Schedule ${tripsToTarget} extra trips to close the target gap`,
      detail: `${actualMT.toLocaleString()} MT against a ${targetMT.toLocaleString()} MT target leaves a ${gapMT.toLocaleString()} MT gap. At ${avgPayloadMT} MT average payload that needs ${tripsToTarget} trips; recovering flagged idle time covers up to ~${idleRecoveryMT} MT (${remainingTripsAfterIdle} more trips after that).`,
      impactMT: gapMT,
      href: "/trips",
      actionLabel: "Open trips",
    });
  }
  if (flaggedFuelUnits.length > 0) {
    recommendations.push({
      id: "fuel_excess_recovery",
      category: "Fuel",
      urgency: "24h",
      title: `Recover ${fuelExcessLiters.toLocaleString()} L above baseline burn`,
      detail: `${flaggedFuelUnits
        .map(
          (entry) => `${entry.unitId} (+${entry.excessPct}%, ${entry.excessLiters} L)`
        )
        .join(" and ")} are above the +15% flag threshold. Returning both to baseline saves ≈ Rp ${fuelExcessCostIDR.toLocaleString("en-US")}/shift — an illustrative ≈ Rp ${(fuelExcessCost60ShiftsIDR / 1_000_000).toFixed(1)}M over 60 shifts (2/day × 30 days). Inspect injectors, air filters and queue causes.`,
      impactIDR: fuelExcessCostIDR,
      href: "/fuel",
      actionLabel: "Open fuel & cost",
    });
  }
  recommendations.sort(
    (a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency]
  );

  const briefLines: string[] = [
    `Operations intelligence brief · ${shift.label} · model ${INTELLIGENCE_MODEL} (explainable baseline, not a trained ML model).`,
    "",
    `Production: ${actualMT.toLocaleString()} MT vs ${targetMT.toLocaleString()} MT target (${progressPct}%) — ${
      gapMT > 0
        ? `gap ${gapMT.toLocaleString()} MT ≈ ${tripsToTarget} extra trips at ${avgPayloadMT} MT average payload.`
        : "target met."
    }`,
    `Hauling: ${idleRecoveryMT.toLocaleString()} MT capacity equivalent recoverable from flagged idle time${
      bottleneckUnit
        ? `; primary constraint ${bottleneckUnit.unitId} (${bottleneckUnit.idleMinutes} min idle, ${bottleneckUnit.route}).`
        : "; no truck at ≥ 60 min idle on this snapshot."
    }`,
    `Fuel: ${fuelExcessLiters.toLocaleString()} L above baseline across ${
      flaggedFuelUnits.length
    } truck${flaggedFuelUnits.length === 1 ? "" : "s"} ≈ Rp ${fuelExcessCostIDR.toLocaleString("en-US")}/shift (illustrative ≈ Rp ${(
      fuelExcessCost60ShiftsIDR / 1_000_000
    ).toFixed(1)}M over 60 shifts).`,
    "",
    "Maintenance priorities:",
    ...maintenance.slice(0, 4).map(
      (risk) =>
        `• ${risk.unitId} (${risk.model}) — ${risk.band} ${risk.score}/100 · ${risk.horizon}. ${risk.recommendedAction}`
    ),
    "",
    "Recommended sequence:",
    ...recommendations
      .slice(0, 4)
      .map(
        (rec) =>
          `• [${rec.urgency}] ${rec.title}: ${rec.detail}`
      ),
    "",
    "Human review required before dispatch, service or work-order decisions; every prediction is explainable from the listed drivers.",
  ];

  return {
    shiftId: input.shiftId,
    shiftLabel: shift.label,
    dieselPrice,
    model: MODEL,
    maintenance,
    production: {
      targetMT,
      actualMT,
      gapMT,
      progressPct,
      tripsRecorded: totalTrips,
      avgPayloadMT,
      avgCycleMinutes,
      cycleTargetMinutes: CYCLE_TARGET_MINUTES,
      tripsToTarget,
      idleRecoveryMT,
      idleRecoveryTrips,
      idleRecoveryUnits,
      remainingGapAfterIdleMT,
      remainingTripsAfterIdle,
      fuelExcessLiters,
      fuelExcessCostIDR,
      fuelExcessCost60ShiftsIDR,
      flaggedFuelUnits,
      routes,
      bottleneckUnit,
    },
    recommendations,
    brief: briefLines.join("\n"),
  };
}
