import {
  SHIFTS,
  computeShiftKPIs,
  type FleetUnit,
  type ShiftId,
  type UnitStatus,
} from "./fleet-data";
import { CYCLE_TARGET_MINUTES } from "./ops-intelligence";

export const DISPATCH_STATUSES = [
  "Queued",
  "Loading",
  "Hauling",
  "Dumping",
  "Returning",
  "Idle",
] as const;
export type DispatchStatus = (typeof DISPATCH_STATUSES)[number];

export const NOMINAL_TRUCK_PAYLOAD_MT = 53.3;

export const DISPATCH_NEXT_STATUS: Record<DispatchStatus, DispatchStatus> = {
  Queued: "Loading",
  Loading: "Hauling",
  Hauling: "Dumping",
  Dumping: "Returning",
  Returning: "Queued",
  Idle: "Queued",
};

export interface DispatchAssignment {
  id: string;
  shiftId: ShiftId;
  truckUnitId: string;
  route: string;
  status: DispatchStatus;
  cyclesCompleted: number;
  targetCycles: number;
  queuePosition: number;
  assignedBy: string | null;
  updatedAt: string;
}

export interface DispatchLoader {
  unitId: string;
  model: string;
  status: UnitStatus;
  route: string;
  note: string;
}

export interface DispatchAssignmentView extends DispatchAssignment {
  truckModel: string;
  rosterStatus: UnitStatus;
  trips: number;
  payloadMT: number;
  idleMinutes: number;
  cycleMinutes: number;
}

export interface DispatchLane {
  route: string;
  loadingBay: string;
  loader: DispatchLoader | null;
  assignments: DispatchAssignmentView[];
  activeTruckCount: number;
  idleTruckCount: number;
  assignedCount: number;
  remainingCycles: number;
}

export interface DispatchTruck {
  unitId: string;
  model: string;
  defaultRoute: string;
  rosterStatus: UnitStatus;
  trips: number;
  payloadMT: number;
  fuelLiters: number;
  idleMinutes: number;
  cycleMinutes: number;
  engineHours: number;
  serviceIntervalHours: number;
  note: string;
  assignment: DispatchAssignment | null;
}

export interface DispatchSummary {
  rosterTruckCount: number;
  availableRosterTruckCount: number;
  assignedCount: number;
  activeAssignedCount: number;
  idleAssignedCount: number;
  unassignedAvailableCount: number;
  maintenanceHoldCount: number;
  laneCount: number;
  statusCounts: Record<DispatchStatus, number>;
  targetMT: number;
  producedMT: number;
  gapMT: number;
  attainmentPct: number;
  tripsToTarget: number;
  nominalPayloadMT: number;
  totalCyclesCompleted: number;
  totalTargetCycles: number;
  recommendationCount: number;
}

export interface DispatchRecommendation {
  id: string;
  shiftId: ShiftId;
  truckUnitId: string;
  truckModel: string;
  route: string;
  loadingBay: string;
  loaderId: string | null;
  loaderStatus: UnitStatus | null;
  score: number;
  confidence: "High" | "Medium" | "Low";
  reasons: string[];
  warnings: string[];
  targetCycles: number;
  plannedCapacityMT: number;
}

export interface DispatchSnapshot {
  generatedAt: string;
  shiftId: ShiftId;
  shiftLabel: string;
  shiftSite: string;
  targetMT: number;
  cycleTargetMinutes: number;
  summary: DispatchSummary;
  lanes: DispatchLane[];
  trucks: DispatchTruck[];
  unassignedAvailable: DispatchTruck[];
  maintenanceHold: DispatchTruck[];
  recommendations: DispatchRecommendation[];
}

export interface BuildDispatchSnapshotInput {
  shiftId: ShiftId;
  assignments: DispatchAssignment[];
  units: FleetUnit[];
  generatedAt?: string;
}

export interface DispatchAssignValidationInput {
  truckStatus: UnitStatus;
  allowedRoutes: string[];
  route: string;
}

export interface AdvanceDispatchResult {
  status: DispatchStatus;
  cyclesCompleted: number;
  cycleCompleted: boolean;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function emptyStatusCounts(): Record<DispatchStatus, number> {
  return {
    Queued: 0,
    Loading: 0,
    Hauling: 0,
    Dumping: 0,
    Returning: 0,
    Idle: 0,
  };
}

/**
 * A completed haul returns to Queued only when leaving Returning; Idle -> Queued
 * resumes without incrementing cycles.
 */
export function advanceDispatchAssignment(
  assignment: Pick<DispatchAssignment, "status" | "cyclesCompleted">
): AdvanceDispatchResult {
  const cycleCompleted = assignment.status === "Returning";
  return {
    status: DISPATCH_NEXT_STATUS[assignment.status],
    cyclesCompleted: cycleCompleted
      ? assignment.cyclesCompleted + 1
      : assignment.cyclesCompleted,
    cycleCompleted,
  };
}

export function deriveTargetCycles(
  targetMT: number,
  availableTruckCount: number
): number {
  if (!Number.isFinite(targetMT) || targetMT <= 0) return 8;
  if (!Number.isFinite(availableTruckCount) || availableTruckCount <= 0) return 8;
  const cycles = targetMT / (availableTruckCount * NOMINAL_TRUCK_PAYLOAD_MT);
  return clamp(Math.round(cycles), 8, 24);
}

export function validateDispatchAssign(
  input: DispatchAssignValidationInput
): string | null {
  if (input.truckStatus === "Maintenance Due") {
    return "Maintenance Due trucks stay off the dispatch lane.";
  }
  const route = input.route.trim();
  if (!route) return "Choose a dispatch route.";
  if (!input.allowedRoutes.includes(route)) {
    return "Route is not on the active shift roster.";
  }
  return null;
}

function findLoaderForRoute(
  route: string,
  excavators: FleetUnit[]
): FleetUnit | null {
  const origin = route.split("->")[0]?.trim().toLowerCase() ?? "";
  if (!origin) return null;
  return (
    excavators.find((unit) =>
      unit.route.toLowerCase().startsWith(origin)
    ) ?? null
  );
}

export function buildDispatchSnapshot(
  input: BuildDispatchSnapshotInput
): DispatchSnapshot {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const shiftMeta = SHIFTS[input.shiftId];
  const units = input.units;
  const dumpTruckUnits = units.filter((unit) => unit.type === "Dump Truck");
  const excavatorUnits = units.filter((unit) => unit.type === "Excavator");
  const rosterIds = new Set(dumpTruckUnits.map((unit) => unit.id));
  const validAssignments = input.assignments
    .filter((assignment) => rosterIds.has(assignment.truckUnitId))
    .slice()
    .sort(
      (a, b) =>
        a.route.localeCompare(b.route) ||
        a.queuePosition - b.queuePosition ||
        Number(a.id) - Number(b.id)
    );
  const assignmentByTruck = new Map<string, DispatchAssignment>();
  for (const assignment of validAssignments) {
    assignmentByTruck.set(assignment.truckUnitId, assignment);
  }

  const trucks: DispatchTruck[] = dumpTruckUnits.map((unit) => ({
    unitId: unit.id,
    model: unit.model,
    defaultRoute: unit.route,
    rosterStatus: unit.status,
    trips: unit.trips,
    payloadMT: unit.payloadMT,
    fuelLiters: unit.fuelLiters,
    idleMinutes: unit.idleMinutes,
    cycleMinutes: unit.cycleMinutes,
    engineHours: unit.engineHours,
    serviceIntervalHours: unit.serviceIntervalHours,
    note: unit.note,
    assignment: assignmentByTruck.get(unit.id) ?? null,
  }));
  const truckById = new Map(trucks.map((truck) => [truck.unitId, truck]));

  const assignmentView = (assignment: DispatchAssignment): DispatchAssignmentView => {
    const truck = truckById.get(assignment.truckUnitId);
    return {
      ...assignment,
      truckModel: truck?.model ?? "",
      rosterStatus: truck?.rosterStatus ?? "Idle",
      trips: truck?.trips ?? 0,
      payloadMT: truck?.payloadMT ?? 0,
      idleMinutes: truck?.idleMinutes ?? 0,
      cycleMinutes: truck?.cycleMinutes ?? 0,
    };
  };

  const routes = Array.from(new Set(dumpTruckUnits.map((unit) => unit.route)));
  const lanes: DispatchLane[] = routes.map((route) => {
    const loaderUnit = findLoaderForRoute(route, excavatorUnits);
    const origin = route.split("->")[0]?.trim() ?? route;
    const loadingBay = loaderUnit?.route ?? `${origin} Loading Bay`;
    const loader: DispatchLoader | null = loaderUnit
      ? {
          unitId: loaderUnit.id,
          model: loaderUnit.model,
          status: loaderUnit.status,
          route: loaderUnit.route,
          note: loaderUnit.note,
        }
      : null;
    const assignments = validAssignments
      .filter((assignment) => assignment.route === route)
      .map(assignmentView)
      .sort(
        (a, b) =>
          a.queuePosition - b.queuePosition || Number(a.id) - Number(b.id)
      );
    return {
      route,
      loadingBay,
      loader,
      assignments,
      activeTruckCount: assignments.filter(
        (assignment) => assignment.status !== "Idle"
      ).length,
      idleTruckCount: assignments.filter(
        (assignment) => assignment.status === "Idle"
      ).length,
      assignedCount: assignments.length,
      remainingCycles: assignments.reduce(
        (sum, assignment) =>
          sum + Math.max(0, assignment.targetCycles - assignment.cyclesCompleted),
        0
      ),
    };
  });

  const statusCounts = emptyStatusCounts();
  for (const assignment of validAssignments) {
    statusCounts[assignment.status] = statusCounts[assignment.status] + 1;
  }
  const unassignedAvailable = trucks.filter(
    (truck) =>
      truck.assignment === null && truck.rosterStatus !== "Maintenance Due"
  );
  const maintenanceHold = trucks.filter(
    (truck) =>
      truck.assignment === null && truck.rosterStatus === "Maintenance Due"
  );
  const availableRosterTruckCount = trucks.filter(
    (truck) => truck.rosterStatus !== "Maintenance Due"
  ).length;
  const summaryBase = computeShiftKPIs(units);
  const targetMT = shiftMeta.targetMT;
  const producedMT = round(summaryBase.totalCoalMT, 2);
  const gapMT = Math.max(0, round(targetMT - producedMT, 2));
  const targetCycles = deriveTargetCycles(targetMT, availableRosterTruckCount);

  const laneScoreEntries = lanes.map((lane) => {
    const balance = Math.max(0, 30 - lane.activeTruckCount * 12);
    const loaderScore = lane.loader
      ? lane.loader.status === "Maintenance Due"
        ? -25
        : lane.loader.status === "Hauling"
          ? 10
          : 0
      : -10;
    const queueCount = lane.assignments.filter(
      (assignment) =>
        assignment.status === "Queued" || assignment.status === "Loading"
    ).length;
    const score = clamp(
      0,
      100,
      Math.round(55 + balance + loaderScore - queueCount * 4)
    );
    return { lane, score };
  });
  const laneScoreSummary = laneScoreEntries
    .map(({ lane, score }) => `${lane.route} ${score}`)
    .join(" · ");

  const recommendations: DispatchRecommendation[] = unassignedAvailable
    .map((truck) => {
      const ranked = laneScoreEntries
        .slice()
        .sort(
          (a, b) =>
            b.score - a.score ||
            a.lane.activeTruckCount - b.lane.activeTruckCount ||
            a.lane.assignedCount - b.lane.assignedCount ||
            a.lane.route.localeCompare(b.lane.route)
        );
      const best = ranked[0];
      const lane = best.lane;
      const loader = lane.loader;
      const warnings: string[] = [];
      if (!loader) {
        warnings.push(
          `Loading bay coverage is not confirmed: no loader on the active shift roster maps to ${lane.loadingBay}.`
        );
      } else if (loader.status === "Maintenance Due") {
        warnings.push(
          `Loading unit ${loader.unitId} is Maintenance Due; queue delays are likely.`
        );
      }
      if (truck.idleMinutes >= 60) {
        warnings.push(
          `Truck has ${truck.idleMinutes} min idle this shift — verify readiness before dispatch.`
        );
      }
      const loaderReason = loader
        ? loader.status === "Maintenance Due"
          ? `Loading unit ${loader.unitId} (${loader.model}) is Maintenance Due at ${lane.loadingBay}; expect delay.`
          : `Loading unit ${loader.unitId} (${loader.model}) is ${loader.status.toLowerCase()} at ${lane.loadingBay}.`
        : `No loader on this shift roster maps to ${lane.loadingBay}; confirm loading coverage.`;
      const reasons: string[] = [
        `${truck.unitId} is unassigned and available for this shift (${truck.trips} trips, ${truck.payloadMT.toLocaleString("en-US")} MT logged, ${truck.idleMinutes} min idle).`,
        `${lane.route} has ${lane.activeTruckCount} active truck${lane.activeTruckCount === 1 ? "" : "s"} and ${lane.assignedCount} assigned${lane.idleTruckCount > 0 ? ` (${lane.idleTruckCount} idle)` : ""}; lane balance favours it.`,
        loaderReason,
        `Shift gap is ${gapMT.toLocaleString("en-US")} MT (≈ ${Math.ceil(gapMT / NOMINAL_TRUCK_PAYLOAD_MT)} trips at ${NOMINAL_TRUCK_PAYLOAD_MT} MT); a ${targetCycles}-cycle target adds up to ${Math.round(targetCycles * NOMINAL_TRUCK_PAYLOAD_MT).toLocaleString("en-US")} MT of lane capacity.`,
        `Lane scores: ${laneScoreSummary}.`,
      ];
      const confidence: DispatchRecommendation["confidence"] =
        best.score >= 70 && warnings.length === 0
          ? "High"
          : best.score >= 60
            ? "Medium"
            : "Low";
      return {
        id: `${input.shiftId}_${truck.unitId}`,
        shiftId: input.shiftId,
        truckUnitId: truck.unitId,
        truckModel: truck.model,
        route: lane.route,
        loadingBay: lane.loadingBay,
        loaderId: loader?.unitId ?? null,
        loaderStatus: loader?.status ?? null,
        score: best.score,
        confidence,
        reasons,
        warnings,
        targetCycles,
        plannedCapacityMT: Math.round(targetCycles * NOMINAL_TRUCK_PAYLOAD_MT),
      };
    })
    .sort((a, b) => b.score - a.score || a.truckUnitId.localeCompare(b.truckUnitId));

  return {
    generatedAt,
    shiftId: input.shiftId,
    shiftLabel: shiftMeta.label,
    shiftSite: shiftMeta.site,
    targetMT,
    cycleTargetMinutes: CYCLE_TARGET_MINUTES,
    summary: {
      rosterTruckCount: trucks.length,
      availableRosterTruckCount,
      assignedCount: validAssignments.length,
      activeAssignedCount: validAssignments.filter(
        (assignment) => assignment.status !== "Idle"
      ).length,
      idleAssignedCount: validAssignments.filter(
        (assignment) => assignment.status === "Idle"
      ).length,
      unassignedAvailableCount: unassignedAvailable.length,
      maintenanceHoldCount: maintenanceHold.length,
      laneCount: lanes.length,
      statusCounts,
      targetMT,
      producedMT,
      gapMT,
      attainmentPct: targetMT > 0 ? round((producedMT / targetMT) * 100, 1) : 0,
      tripsToTarget:
        gapMT > 0 ? Math.ceil(gapMT / NOMINAL_TRUCK_PAYLOAD_MT) : 0,
      nominalPayloadMT: NOMINAL_TRUCK_PAYLOAD_MT,
      totalCyclesCompleted: validAssignments.reduce(
        (sum, assignment) => sum + assignment.cyclesCompleted,
        0
      ),
      totalTargetCycles: validAssignments.reduce(
        (sum, assignment) => sum + assignment.targetCycles,
        0
      ),
      recommendationCount: recommendations.length,
    },
    lanes,
    trucks,
    unassignedAvailable,
    maintenanceHold,
    recommendations,
  };
}
