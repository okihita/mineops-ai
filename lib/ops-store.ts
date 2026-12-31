import {
  SHIFTS,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "./fleet-data";

export const OPS_STATE_VERSION = 2;

export type TripSource = "seed" | "manual";

export interface TripRecord {
  id: string;
  time: string;
  shiftId: ShiftId;
  unitId: string;
  route: string;
  payloadMT: number;
  fuelLiters: number;
  source: TripSource;
  dieselPrice?: number;
  occurredAt?: string;
  createdBy?: string;
}

export interface FuelIssue {
  id: string;
  time: string;
  shiftId: ShiftId;
  unitId: string;
  litres: number;
  note: string;
  source: TripSource;
  dieselPrice?: number;
  occurredAt?: string;
  receiptUrl?: string | null;
}

export type FieldCheckStatus = "Open" | "Verified" | "Closed";
export type FieldCheckResult = "pass" | "fail" | "na";

export interface FieldCheckItem {
  id: string;
  itemKey: string;
  label: string;
  result: FieldCheckResult;
  note: string;
  photoUrl: string | null;
}

export interface FieldCheck {
  id: string;
  code: string;
  shiftId: ShiftId;
  unitId: string;
  checkType: string;
  inspectorId: string | null;
  inspectorName: string;
  status: FieldCheckStatus;
  notes: string;
  failedCount: number;
  workOrderId: string | null;
  checkedAt: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  items: FieldCheckItem[];
}

export type ShipmentStatus =
  | "Loading"
  | "Sailed"
  | "At anchorage"
  | "Transshipped";

export interface BargeShipment {
  id: string;
  bargeName: string;
  tugName: string;
  jetty: string;
  destination: string;
  coalMT: number;
  qualityGAR: number;
  ashPct: number;
  moisturePct: number;
  sulphurPct: number;
  status: ShipmentStatus;
  laycanStart: string;
  laycanEnd: string;
  demurrageUSD: number;
  remarks: string;
  updatedAt?: string;
}

export interface DailyKpi {
  date: string;
  shiftId: ShiftId;
  coalMT: number;
  targetMT: number;
  obBCM: number;
  strippingRatio: number;
  fuelLiters: number;
  dieselPrice: number;
  dieselCostIDR: number;
  avgCycleMinutes: number;
  activeUnits: number;
  totalUnits: number;
  anomalyCount: number;
  rainfallMM: number;
  downtimeMinutes: number;
}

export interface PortMetrics {
  stockpileMT: number;
  crushedMTToday: number;
  weighedMTToday: number;
  bargeLoadedMTToday: number;
  qualityGAR: number;
  moisturePct: number;
  ashPct: number;
  sulphurPct: number;
  draftSurveyVariancePct: number;
  updatedAt: string;
}

export interface OpsState {
  version: number;
  shiftId: ShiftId;
  unitsByShift: Record<ShiftId, FleetUnit[]>;
  workOrders: MaintenanceOrder[];
  trips: TripRecord[];
  fuelIssues: FuelIssue[];
  fieldChecks: FieldCheck[];
  shipments: BargeShipment[];
  dailyKpis: DailyKpi[];
  portMetrics: PortMetrics | null;
  dieselPrice: number;
}

export function formatClock(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

function minutesToClock(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(
    wrapped % 60
  ).padStart(2, "0")}`;
}

function splitEvenly(total: number, parts: number): number[] {
  if (parts <= 0) return [];
  const base = Math.floor(total / parts);
  const remainder = total - base * parts;
  return Array.from({ length: parts }, (_, index) =>
    index < remainder ? base + 1 : base
  );
}

/**
 * Deterministically expands each dump truck's aggregated shift totals into
 * individual trip rows so totals stay identical to the seeded unit KPIs.
 */
export function createSeedTrips(): TripRecord[] {
  const trips: TripRecord[] = [];

  (Object.keys(SHIFTS) as ShiftId[]).forEach((shiftId) => {
    const shift = SHIFTS[shiftId];
    const shiftStart = shiftId === "day" ? 6 * 60 : 18 * 60;
    const tag = shiftId === "day" ? "D" : "N";

    shift.units.forEach((unit, unitIndex) => {
      if (unit.type !== "Dump Truck" || unit.trips <= 0) return;
      const payloads = splitEvenly(unit.payloadMT, unit.trips);
      const fuels = splitEvenly(unit.fuelLiters, unit.trips);
      const spacing = Math.max(8, Math.floor(720 / unit.trips));

      for (let index = 0; index < unit.trips; index += 1) {
        trips.push({
          id: `TRP-${tag}-${unit.id.replace(/[^A-Za-z0-9]/g, "")}-${String(
            index + 1
          ).padStart(2, "0")}`,
          time: minutesToClock(
            shiftStart + index * spacing + ((unitIndex * 7) % spacing)
          ),
          shiftId,
          unitId: unit.id,
          route: unit.route,
          payloadMT: payloads[index],
          fuelLiters: fuels[index],
          source: "seed",
        });
      }
    });
  });

  return trips;
}

/** One seeded fuel issue per fuelled unit, so issued litres match shift fuel. */
export function createSeedFuelIssues(): FuelIssue[] {
  const issues: FuelIssue[] = [];

  (Object.keys(SHIFTS) as ShiftId[]).forEach((shiftId) => {
    const shift = SHIFTS[shiftId];
    const shiftStart = shiftId === "day" ? 6 * 60 : 18 * 60;
    const tag = shiftId === "day" ? "D" : "N";

    shift.units.forEach((unit, unitIndex) => {
      if (unit.fuelLiters <= 0) return;
      issues.push({
        id: `FUL-${tag}-${String(unitIndex + 1).padStart(3, "0")}`,
        time: minutesToClock(shiftStart + 75 + unitIndex * 18),
        shiftId,
        unitId: unit.id,
        litres: unit.fuelLiters,
        note: `Seed bowser issue · ${shift.label.split(" (")[0]} shift`,
        source: "seed",
      });
    });
  });

  return issues;
}

export function getSeedUnits(shiftId: ShiftId): FleetUnit[] {
  return SHIFTS[shiftId].units.map((unit) => ({ ...unit }));
}
