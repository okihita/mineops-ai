import { describe, expect, it } from "vitest";
import {
  FUEL_LIMIT_L_PER_MT,
  buildHandoverReport,
  buildPerformanceReport,
  formatHandoverText,
} from "@/lib/reporting";
import { INITIAL_WORK_ORDERS, SHIFTS } from "@/lib/fleet-data";
import type { DailyKpi, OpsState } from "@/lib/ops-store";

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function kpiRow(
  date: string,
  shiftId: "day" | "night",
  coalMT: number,
  targetMT: number,
  fuelPerMT = shiftId === "day" ? 0.64 : 0.64
): DailyKpi {
  const fuelLiters = Math.round(coalMT * fuelPerMT);
  const dieselPrice = 14500;
  return {
    date,
    shiftId,
    coalMT,
    targetMT,
    obBCM: Math.round(coalMT * 3.3),
    strippingRatio: 3.3,
    fuelLiters,
    dieselPrice,
    dieselCostIDR: fuelLiters * dieselPrice,
    avgCycleMinutes: 43,
    activeUnits: shiftId === "day" ? 9 : 4,
    totalUnits: shiftId === "day" ? 10 : 5,
    anomalyCount: 1,
    rainfallMM: 0,
    downtimeMinutes: 40,
  };
}

function buildDailyFixture(): DailyKpi[] {
  const rows: DailyKpi[] = [];
  // 14 days ending 2027-01-01: previous 7 days at 95% attainment, current 7
  // days at 98.9% with one low day and one over-limit fuel day.
  for (let i = 0; i < 14; i += 1) {
    const date = addDays("2026-12-19", i);
    const current = i >= 7;
    if (!current) {
      rows.push(kpiRow(date, "day", 4000, 4200, 0.65));
      rows.push(kpiRow(date, "night", 3600, 3800, 0.64));
      continue;
    }
    const offset = i - 7;
    if (offset === 1) {
      rows.push(kpiRow(date, "day", 4600, 4200, 0.75));
      rows.push(kpiRow(date, "night", 3800, 3800, 0.64));
    } else if (offset === 2) {
      rows.push(kpiRow(date, "day", 3400, 4200, 0.64));
      rows.push(kpiRow(date, "night", 3600, 3800, 0.64));
    } else {
      rows.push(kpiRow(date, "day", 4200, 4200, 0.64));
      rows.push(kpiRow(date, "night", 3800, 3800, 0.64));
    }
  }
  return rows;
}

describe("performance reporting", () => {
  const rows = buildDailyFixture();

  it("aggregates the trailing 7 days, compares the prior window and flags fuel risk", () => {
    const report = buildPerformanceReport(rows, {
      windowDays: 7,
      shift: "all",
    });
    expect(report.windowStart).toBe("2026-12-26");
    expect(report.windowEnd).toBe("2027-01-01");
    expect(report.rowsIncluded).toBe(14);
    expect(report.totalRowsAvailable).toBe(28);
    expect(report.daily).toHaveLength(7);
    expect(report.summary.coalMT).toBe(55400);
    expect(report.summary.targetMT).toBe(56000);
    expect(report.summary.attainmentPct).toBe(98.9);
    expect(report.summary.gapMT).toBe(600);
    expect(report.summary.targetMetShifts).toBe(12);
    expect(report.summary.daysAboveFuelLimit).toBe(1);
    expect(FUEL_LIMIT_L_PER_MT).toBe(0.66);
    expect(report.summary.bestDay?.date).toBe("2026-12-27");
    expect(report.summary.bestDay?.attainmentPct).toBe(105);
    expect(report.summary.worstDay?.date).toBe("2026-12-28");
    expect(report.summary.worstDay?.attainmentPct).toBe(87.5);
    expect(report.summary.previousWindowAttainmentPct).toBe(95);
    expect(report.summary.deltaAttainmentPts).toBe(3.9);
    expect(report.summary.availabilityPct).toBe(86.7);
    const fuelDay = report.daily.find((day) => day.date === "2026-12-27");
    expect(fuelDay?.fuelPerMT).toBe(0.7);
    expect(fuelDay?.dayCoalMT).toBe(4600);
    expect(fuelDay?.nightCoalMT).toBe(3800);
    expect(report.daily.find((day) => day.date === "2026-12-28")?.coalMT).toBe(7000);
  });

  it("filters by the day shift and compares the two shift lanes", () => {
    const all = buildPerformanceReport(rows, { windowDays: 7, shift: "all" });
    const dayOnly = buildPerformanceReport(rows, { windowDays: 7, shift: "day" });
    expect(dayOnly.rowsIncluded).toBe(7);
    expect(dayOnly.daily).toHaveLength(7);
    expect(dayOnly.summary.coalMT).toBe(29000);
    expect(dayOnly.summary.targetMT).toBe(29400);
    expect(dayOnly.summary.attainmentPct).toBe(98.6);
    expect(dayOnly.shifts).toHaveLength(1);
    expect(dayOnly.shifts[0].shiftId).toBe("day");
    expect(dayOnly.shifts[0].targetMetShifts).toBe(6);
    expect(dayOnly.summary.bestDay?.date).toBe("2026-12-27");
    expect(dayOnly.summary.worstDay?.date).toBe("2026-12-28");
    expect(dayOnly.summary.previousWindowAttainmentPct).toBe(95.2);

    expect(all.shifts.map((shift) => shift.shiftId)).toEqual(["day", "night"]);
    expect(all.shifts[0].coalMT).toBe(29000);
    expect(all.shifts[0].targetMT).toBe(29400);
    expect(all.shifts[1].coalMT).toBe(26400);
    expect(all.shifts[1].targetMT).toBe(26600);
    expect(all.shifts[1].attainmentPct).toBe(99.2);
  });

  it("supports the 30-day window and degrades safely with a shorter history", () => {
    const report = buildPerformanceReport(rows, { windowDays: 30, shift: "all" });
    expect(report.windowEnd).toBe("2027-01-01");
    expect(report.windowStart).toBe("2026-12-03");
    expect(report.daily).toHaveLength(14);
    expect(report.rowsIncluded).toBe(28);
    expect(report.summary.coalMT).toBe(108600);
    expect(report.summary.targetMT).toBe(112000);
    expect(report.summary.attainmentPct).toBe(97);
    expect(report.summary.previousWindowAttainmentPct).toBeNull();
    expect(report.summary.deltaAttainmentPts).toBeNull();
  });

  it("returns an empty report for an empty dataset", () => {
    const report = buildPerformanceReport([], { windowDays: 7 });
    expect(report.daily).toEqual([]);
    expect(report.shifts).toEqual([]);
    expect(report.summary.coalMT).toBe(0);
    expect(report.summary.bestDay).toBeNull();
    expect(report.rowsIncluded).toBe(0);
  });
});

function buildState(): OpsState {
  const dailyKpis = buildDailyFixture();
  return {
    version: 2,
    shiftId: "day",
    unitsByShift: {
      day: SHIFTS.day.units.map((unit) => ({ ...unit })),
      night: SHIFTS.night.units.map((unit) => ({ ...unit })),
    },
    workOrders: INITIAL_WORK_ORDERS.map((order) => ({ ...order })),
    trips: [],
    fuelIssues: [],
    fieldChecks: [
      {
        id: "fc-1",
        code: "FC-1001",
        shiftId: "day",
        unitId: "DT-104",
        checkType: "Dump Truck Pre-Start (P2H)",
        inspectorId: "11111111-1111-4111-8111-111111111111",
        inspectorName: "Andi Saputra",
        status: "Open",
        notes: "Tyre cut and hose seep.",
        failedCount: 2,
        workOrderId: "WO-2041",
        checkedAt: "2027-01-01T09:15:00+07:00",
        verifiedBy: null,
        verifiedAt: null,
        items: [],
      },
      {
        id: "fc-2",
        code: "FC-1003",
        shiftId: "day",
        unitId: "EX-07",
        checkType: "Excavator Pre-Start (P2H)",
        inspectorId: "11111111-1111-4111-8111-111111111111",
        inspectorName: "Andi Saputra",
        status: "Verified",
        notes: "Hydraulic seep.",
        failedCount: 1,
        workOrderId: "WO-2042",
        checkedAt: "2027-01-01T08:45:00+07:00",
        verifiedBy: "Sari Wulandari",
        verifiedAt: "2027-01-01T10:05:00+07:00",
        items: [],
      },
      {
        id: "fc-3",
        code: "FC-1002",
        shiftId: "day",
        unitId: "DT-109",
        checkType: "Dump Truck Pre-Start (P2H)",
        inspectorId: "11111111-1111-4111-8111-111111111111",
        inspectorName: "Andi Saputra",
        status: "Closed",
        notes: "Mirror replaced.",
        failedCount: 1,
        workOrderId: null,
        checkedAt: "2026-12-31T22:10:00+07:00",
        verifiedBy: "Sari Wulandari",
        verifiedAt: "2027-01-01T06:30:00+07:00",
        items: [],
      },
    ],
    shipments: [
      {
        id: "BGE-3001",
        bargeName: "BG. Sinar 01",
        tugName: "TB. Mitra 7",
        jetty: "Jetty A",
        destination: "Taboneo",
        coalMT: 7800,
        qualityGAR: 4210,
        ashPct: 5.1,
        moisturePct: 28.2,
        sulphurPct: 0.74,
        status: "Loading",
        laycanStart: "2027-01-01",
        laycanEnd: "2027-01-02",
        demurrageUSD: 12500,
        remarks: "Loading at Jetty A",
      },
      {
        id: "BGE-3002",
        bargeName: "BG. Sinar 02",
        tugName: "TB. Mitra 8",
        jetty: "Jetty A",
        destination: "Taboneo",
        coalMT: 7500,
        qualityGAR: 4180,
        ashPct: 5.2,
        moisturePct: 28.4,
        sulphurPct: 0.76,
        status: "At anchorage",
        laycanStart: "2027-01-01",
        laycanEnd: "2027-01-03",
        demurrageUSD: 6000,
        remarks: "Waiting for tide",
      },
      {
        id: "BGE-3006",
        bargeName: "BG. Sinar 06",
        tugName: "TB. Mitra 12",
        jetty: "Jetty A",
        destination: "Taboneo",
        coalMT: 7900,
        qualityGAR: 4210,
        ashPct: 5.0,
        moisturePct: 28.0,
        sulphurPct: 0.72,
        status: "Transshipped",
        laycanStart: "2026-12-28",
        laycanEnd: "2026-12-30",
        demurrageUSD: 0,
        remarks: "Completed",
      },
    ],
    dailyKpis,
    portMetrics: {
      stockpileMT: 12480,
      crushedMTToday: 3840,
      weighedMTToday: 3895,
      bargeLoadedMTToday: 7800,
      qualityGAR: 4210,
      moisturePct: 28.2,
      ashPct: 5.1,
      sulphurPct: 0.74,
      draftSurveyVariancePct: 0.42,
      updatedAt: "2027-01-01T10:00:00+07:00",
    },
    dieselPrice: 14500,
  };
}

describe("shift handover report", () => {
  it("builds a deterministic handover from the live snapshot", () => {
    const report = buildHandoverReport(buildState(), {
      shiftId: "day",
      preparedBy: { name: "Andi Saputra", roleLabel: "Field Supervisor" },
      generatedAt: "2027-01-01T05:00:00.000Z",
    });
    expect(report.shiftId).toBe("day");
    expect(report.shiftLabel).toBe(SHIFTS.day.label);
    expect(report.preparedBy.name).toBe("Andi Saputra");
    expect(report.kpis.coalMT).toBe(3840);
    expect(report.kpis.targetMT).toBe(4200);
    expect(report.kpis.gapMT).toBe(360);
    expect(report.kpis.tripsToTarget).toBe(7);
    expect(report.kpis.idleRecoveryMT).toBe(92);
    expect(report.kpis.avgFuelPerMT).toBeCloseTo(0.61, 2);
    expect(report.kpis.fuelExcessLiters).toBe(154.4);
    expect(report.risks[0]?.unitId).toBe("DT-104");
    expect(report.risks[0]?.band).toBe("Critical");
    expect(report.risks[0]?.score).toBe(100);
    expect(report.risks.some((risk) => risk.unitId === "EX-07")).toBe(true);
    expect(report.normalUnits).toBe(7);
    expect(report.outstanding.openWorkOrders).toHaveLength(2);
    expect(report.outstanding.openFieldChecks).toHaveLength(2);
    expect(report.outstanding.shipments).toHaveLength(2);
    expect(report.outstanding.port?.demurrageUSD).toBe(18500);
    expect(report.outstanding.port?.loadingCount).toBe(1);
    expect(report.outstanding.port?.anchorageCount).toBe(1);
    expect(report.actions[0].priority).toBe("Now");
    expect(report.actions.some((action) => action.category === "Evidence")).toBe(true);
    expect(report.actions.some((action) => action.category === "Port")).toBe(true);
    expect(report.actions.map((action) => action.href)).toEqual(
      expect.arrayContaining(["/maintenance", "/trips", "/fuel", "/field-checks", "/port"])
    );
    expect(report.notes.join(" ")).toContain("3,840");
    expect(report.weather?.date).toBe("2027-01-01");
  });

  it("formats a copy-ready handover text with actions and outstanding items", () => {
    const report = buildHandoverReport(buildState(), {
      shiftId: "day",
      preparedBy: { name: "Rudi Hartono", roleLabel: "Operations Manager" },
      generatedAt: "2027-01-01T05:00:00.000Z",
    });
    const text = formatHandoverText(report);
    expect(text).toContain("Shift handover — Day Shift");
    expect(text).toContain("Rudi Hartono (Operations Manager)");
    expect(text).toContain("Priority actions for the incoming shift");
    expect(text).toContain("DT-104");
    expect(text).toContain("Open work orders (2)");
    expect(text).toContain("Open field checks (2)");
    expect(text).toContain("Active shipments (2)");
    expect(text).toContain("demurrage exposure $18,500");
    expect(text).toContain("not a trained ML model");
  });
});
