export type UnitStatus = "Hauling" | "Idle" | "Maintenance Due";
export type ShiftId = "day" | "night";

export interface FleetUnit {
  id: string;
  model: string;
  type: "Dump Truck" | "Excavator" | "Dozer";
  route: string;
  trips: number;
  payloadMT: number;
  fuelLiters: number;
  baselineLitersPerMT: number;
  idleMinutes: number;
  cycleMinutes: number;
  engineHours: number;
  serviceIntervalHours: number;
  status: UnitStatus;
  note: string;
}

export interface MaintenanceOrder {
  id: string;
  unitId: string;
  priority: "Critical" | "High" | "Routine";
  issue: string;
  assignedTo: string;
  status: "Open" | "In Progress" | "Resolved";
  createdAt?: string;
}

export const DIESEL_PRICE_IDR = 14500;

/** Per-unit fuel burn (L/MT) above this multiple of baseline is flagged. */
export const FUEL_VARIANCE_THRESHOLD = 1.15;

export const SHIFTS: Record<
  ShiftId,
  {
    id: ShiftId;
    label: string;
    site: string;
    targetMT: number;
    units: FleetUnit[];
  }
> = {
  day: {
    id: "day",
    label: "Day Shift (06:00 – 18:00 WITA)",
    site: "Kalimantan Coal Pit A/B/C — ROM & Jetty",
    targetMT: 4200,
    units: [
      {
        id: "DT-101",
        model: "Komatsu HD785-7",
        type: "Dump Truck",
        route: "Pit A -> ROM Stockpile",
        trips: 14,
        payloadMT: 780,
        fuelLiters: 420,
        baselineLitersPerMT: 0.55,
        idleMinutes: 22,
        cycleMinutes: 38,
        engineHours: 4120,
        serviceIntervalHours: 4250,
        status: "Hauling",
        note: "Normal operation",
      },
      {
        id: "DT-102",
        model: "Komatsu HD785-7",
        type: "Dump Truck",
        route: "Pit A -> ROM Stockpile",
        trips: 13,
        payloadMT: 715,
        fuelLiters: 405,
        baselineLitersPerMT: 0.55,
        idleMinutes: 28,
        cycleMinutes: 40,
        engineHours: 3890,
        serviceIntervalHours: 4000,
        status: "Hauling",
        note: "Normal operation",
      },
      {
        id: "DT-104",
        model: "CAT 777E",
        type: "Dump Truck",
        route: "Pit B -> Jetty",
        trips: 10,
        payloadMT: 540,
        fuelLiters: 432,
        baselineLitersPerMT: 0.62,
        idleMinutes: 45,
        cycleMinutes: 51,
        engineHours: 5248,
        serviceIntervalHours: 5250,
        status: "Maintenance Due",
        note: "Fuel burn +29% above baseline; injector & air filter check",
      },
      {
        id: "DT-105",
        model: "CAT 777E",
        type: "Dump Truck",
        route: "Pit B -> Jetty",
        trips: 11,
        payloadMT: 605,
        fuelLiters: 381,
        baselineLitersPerMT: 0.62,
        idleMinutes: 30,
        cycleMinutes: 46,
        engineHours: 4610,
        serviceIntervalHours: 4750,
        status: "Hauling",
        note: "Normal operation",
      },
      {
        id: "DT-108",
        model: "Volvo A45G",
        type: "Dump Truck",
        route: "Pit C -> ROM Stockpile",
        trips: 9,
        payloadMT: 360,
        fuelLiters: 266,
        baselineLitersPerMT: 0.58,
        idleMinutes: 74,
        cycleMinutes: 49,
        engineHours: 2980,
        serviceIntervalHours: 3250,
        status: "Idle",
        note: "Queueing at Pit C crusher; 74m idle time",
      },
      {
        id: "DT-109",
        model: "Komatsu HD785-7",
        type: "Dump Truck",
        route: "Pit A -> ROM Stockpile",
        trips: 15,
        payloadMT: 840,
        fuelLiters: 454,
        baselineLitersPerMT: 0.55,
        idleMinutes: 18,
        cycleMinutes: 36,
        engineHours: 3110,
        serviceIntervalHours: 3250,
        status: "Hauling",
        note: "Top performer this shift",
      },
      {
        id: "EX-03",
        model: "Komatsu PC1250",
        type: "Excavator",
        route: "Pit A Loading Bay",
        trips: 0,
        payloadMT: 0,
        fuelLiters: 510,
        baselineLitersPerMT: 0,
        idleMinutes: 25,
        cycleMinutes: 0,
        engineHours: 6120,
        serviceIntervalHours: 6250,
        status: "Hauling",
        note: "Loading 1,560 MT/shift on schedule",
      },
      {
        id: "EX-07",
        model: "Hitachi EX1200-6",
        type: "Excavator",
        route: "Pit B Loading Bay",
        trips: 0,
        payloadMT: 0,
        fuelLiters: 590,
        baselineLitersPerMT: 0,
        idleMinutes: 92,
        cycleMinutes: 0,
        engineHours: 7495,
        serviceIntervalHours: 7500,
        status: "Maintenance Due",
        note: "Hydraulic pressure dip + 92m idle spike (14:00–15:30)",
      },
      {
        id: "DZ-01",
        model: "CAT D9R",
        type: "Dozer",
        route: "Pit A Haul Road",
        trips: 0,
        payloadMT: 0,
        fuelLiters: 310,
        baselineLitersPerMT: 0,
        idleMinutes: 20,
        cycleMinutes: 0,
        engineHours: 4820,
        serviceIntervalHours: 5000,
        status: "Hauling",
        note: "Road grading active",
      },
      {
        id: "DZ-02",
        model: "Komatsu D375A",
        type: "Dozer",
        route: "ROM Stockpile",
        trips: 0,
        payloadMT: 0,
        fuelLiters: 295,
        baselineLitersPerMT: 0,
        idleMinutes: 35,
        cycleMinutes: 0,
        engineHours: 5410,
        serviceIntervalHours: 5500,
        status: "Hauling",
        note: "Stockpile pushing",
      },
    ],
  },
  night: {
    id: "night",
    label: "Night Shift (18:00 – 06:00 WITA)",
    site: "Kalimantan Coal Pit A/B/C — ROM & Jetty",
    targetMT: 3800,
    units: [
      {
        id: "DT-101",
        model: "Komatsu HD785-7",
        type: "Dump Truck",
        route: "Pit A -> ROM Stockpile",
        trips: 12,
        payloadMT: 670,
        fuelLiters: 375,
        baselineLitersPerMT: 0.55,
        idleMinutes: 31,
        cycleMinutes: 41,
        engineHours: 4132,
        serviceIntervalHours: 4250,
        status: "Hauling",
        note: "Night visibility lighting active",
      },
      {
        id: "DT-102",
        model: "Komatsu HD785-7",
        type: "Dump Truck",
        route: "Pit A -> ROM Stockpile",
        trips: 12,
        payloadMT: 660,
        fuelLiters: 370,
        baselineLitersPerMT: 0.55,
        idleMinutes: 26,
        cycleMinutes: 42,
        engineHours: 3902,
        serviceIntervalHours: 4000,
        status: "Hauling",
        note: "Normal operation",
      },
      {
        id: "DT-104",
        model: "CAT 777E",
        type: "Dump Truck",
        route: "Pit B -> Jetty",
        trips: 0,
        payloadMT: 0,
        fuelLiters: 0,
        baselineLitersPerMT: 0.62,
        idleMinutes: 0,
        cycleMinutes: 0,
        engineHours: 5248,
        serviceIntervalHours: 5250,
        status: "Maintenance Due",
        note: "In workshop bay for injector service",
      },
      {
        id: "DT-105",
        model: "CAT 777E",
        type: "Dump Truck",
        route: "Pit B -> Jetty",
        trips: 11,
        payloadMT: 610,
        fuelLiters: 388,
        baselineLitersPerMT: 0.62,
        idleMinutes: 29,
        cycleMinutes: 47,
        engineHours: 4622,
        serviceIntervalHours: 4750,
        status: "Hauling",
        note: "Normal operation",
      },
      {
        id: "DT-109",
        model: "Komatsu HD785-7",
        type: "Dump Truck",
        route: "Pit A -> ROM Stockpile",
        trips: 13,
        payloadMT: 730,
        fuelLiters: 402,
        baselineLitersPerMT: 0.55,
        idleMinutes: 20,
        cycleMinutes: 39,
        engineHours: 3122,
        serviceIntervalHours: 3250,
        status: "Hauling",
        note: "Steady pace",
      },
    ],
  },
};

export const INITIAL_WORK_ORDERS: MaintenanceOrder[] = [
  {
    id: "WO-2041",
    unitId: "DT-104",
    priority: "Critical",
    issue: "Fuel burn +29% above baseline (0.80 vs 0.62 L/MT); inspect injectors & air filter",
    assignedTo: "Workshop Team A",
    status: "In Progress",
  },
  {
    id: "WO-2042",
    unitId: "EX-07",
    priority: "High",
    issue: "Hydraulic pressure dip + 92m idle spike at Pit B Loading Bay",
    assignedTo: "Field Mechanic B",
    status: "Open",
  },
];

export function computeShiftKPIs(units: FleetUnit[], dieselPrice = DIESEL_PRICE_IDR) {
  const trucks = units.filter((u) => u.type === "Dump Truck");
  const totalCoalMT = trucks.reduce((acc, u) => acc + u.payloadMT, 0);
  const truckFuelL = trucks.reduce((acc, u) => acc + u.fuelLiters, 0);
  const totalFuelL = units.reduce((acc, u) => acc + u.fuelLiters, 0);
  const avgFuelPerMT = totalCoalMT > 0 ? truckFuelL / totalCoalMT : 0;
  const activeTrucks = trucks.filter((u) => u.cycleMinutes > 0);
  const avgCycle =
    activeTrucks.length > 0
      ? activeTrucks.reduce((acc, u) => acc + u.cycleMinutes, 0) /
        activeTrucks.length
      : 0;
  const activeCount = units.filter((u) => u.status === "Hauling").length;
  const anomalyCount = units.filter(
    (u) =>
      u.status !== "Hauling" ||
      (u.payloadMT > 0 &&
        u.fuelLiters / u.payloadMT > u.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD)
  ).length;
  const fuelCostIDR = totalFuelL * dieselPrice;

  return {
    totalCoalMT,
    truckFuelL,
    totalFuelL,
    fuelCostIDR,
    avgFuelPerMT,
    avgCycle,
    activeCount,
    totalUnits: units.length,
    anomalyCount,
  };
}
