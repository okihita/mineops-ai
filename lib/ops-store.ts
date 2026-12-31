import {
  DIESEL_PRICE_IDR,
  INITIAL_WORK_ORDERS,
  SHIFTS,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "./fleet-data";

export const OPS_STATE_VERSION = 1;
export const OPS_STORAGE_KEY = "mineops.ops.v1";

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
}

export interface FuelIssue {
  id: string;
  time: string;
  shiftId: ShiftId;
  unitId: string;
  litres: number;
  note: string;
  source: TripSource;
}

export interface OpsState {
  version: number;
  shiftId: ShiftId;
  unitsByShift: Record<ShiftId, FleetUnit[]>;
  workOrders: MaintenanceOrder[];
  trips: TripRecord[];
  fuelIssues: FuelIssue[];
  dieselPrice: number;
  nextTripNumber: number;
  nextWorkOrderNumber: number;
  nextFuelNumber: number;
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

export function createSeedOpsState(): OpsState {
  return {
    version: OPS_STATE_VERSION,
    shiftId: "day",
    unitsByShift: {
      day: SHIFTS.day.units.map((unit) => ({ ...unit })),
      night: SHIFTS.night.units.map((unit) => ({ ...unit })),
    },
    workOrders: INITIAL_WORK_ORDERS.map((order) => ({ ...order })),
    trips: createSeedTrips(),
    fuelIssues: createSeedFuelIssues(),
    dieselPrice: DIESEL_PRICE_IDR,
    nextTripNumber: 1,
    nextWorkOrderNumber: 2043,
    nextFuelNumber: 3001,
  };
}

export function loadOpsState(): OpsState {
  const seed = createSeedOpsState();
  if (typeof window === "undefined") return seed;

  try {
    const raw = window.localStorage.getItem(OPS_STORAGE_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<OpsState>;
    if (!parsed || parsed.version !== OPS_STATE_VERSION) return seed;

    return {
      version: OPS_STATE_VERSION,
      shiftId: parsed.shiftId === "night" ? "night" : "day",
      unitsByShift: {
        day: Array.isArray(parsed.unitsByShift?.day)
          ? parsed.unitsByShift.day
          : seed.unitsByShift.day,
        night: Array.isArray(parsed.unitsByShift?.night)
          ? parsed.unitsByShift.night
          : seed.unitsByShift.night,
      },
      workOrders: Array.isArray(parsed.workOrders)
        ? parsed.workOrders
        : seed.workOrders,
      trips: Array.isArray(parsed.trips) ? parsed.trips : seed.trips,
      fuelIssues: Array.isArray(parsed.fuelIssues)
        ? parsed.fuelIssues
        : seed.fuelIssues,
      dieselPrice:
        typeof parsed.dieselPrice === "number" && parsed.dieselPrice > 0
          ? parsed.dieselPrice
          : seed.dieselPrice,
      nextTripNumber:
        typeof parsed.nextTripNumber === "number"
          ? parsed.nextTripNumber
          : seed.nextTripNumber,
      nextWorkOrderNumber:
        typeof parsed.nextWorkOrderNumber === "number"
          ? parsed.nextWorkOrderNumber
          : seed.nextWorkOrderNumber,
      nextFuelNumber:
        typeof parsed.nextFuelNumber === "number"
          ? parsed.nextFuelNumber
          : seed.nextFuelNumber,
    };
  } catch {
    return seed;
  }
}

export function saveOpsState(state: OpsState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OPS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private mode); the session still works in memory.
  }
}
