import { describe, expect, it } from "vitest";
import {
  DIESEL_PRICE_IDR,
  FUEL_VARIANCE_THRESHOLD,
  INITIAL_WORK_ORDERS,
  SHIFTS,
  computeShiftKPIs,
} from "@/lib/fleet-data";

describe("fleet data & KPI engine", () => {
  it("ships day and night shift rosters with the expected fleet mix", () => {
    expect(SHIFTS.day.label).toContain("Day Shift");
    expect(SHIFTS.night.label).toContain("Night Shift");
    expect(SHIFTS.day.units).toHaveLength(10);
    expect(SHIFTS.night.units).toHaveLength(5);
    const dayTrucks = SHIFTS.day.units.filter((unit) => unit.type === "Dump Truck");
    expect(dayTrucks).toHaveLength(6);
    expect(dayTrucks.some((unit) => unit.id === "DT-104")).toBe(true);
  });

  it("computes day shift KPIs from the seeded roster", () => {
    const kpis = computeShiftKPIs(SHIFTS.day.units);
    expect(kpis.totalCoalMT).toBe(3840);
    expect(kpis.activeCount).toBe(7);
    expect(kpis.totalUnits).toBe(10);
    expect(kpis.totalFuelL).toBe(4063);
    expect(kpis.avgFuelPerMT).toBeCloseTo(0.61, 2);
    expect(kpis.fuelCostIDR).toBe(4063 * DIESEL_PRICE_IDR);
  });

  it("uses the supplied diesel price for cost without changing litres", () => {
    const atDefault = computeShiftKPIs(SHIFTS.day.units);
    const atHigher = computeShiftKPIs(SHIFTS.day.units, 20000);
    expect(atHigher.totalFuelL).toBe(atDefault.totalFuelL);
    expect(atHigher.fuelCostIDR).toBe(4063 * 20000);
    expect(atHigher.fuelCostIDR).toBeGreaterThan(atDefault.fuelCostIDR);
  });

  it("flags excess fuel burn above the threshold ratio", () => {
    expect(FUEL_VARIANCE_THRESHOLD).toBe(1.15);
    const flagged = SHIFTS.day.units.filter(
      (unit) =>
        unit.type === "Dump Truck" &&
        unit.payloadMT > 0 &&
        unit.fuelLiters / unit.payloadMT >
          unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD
    );
    expect(flagged.map((unit) => unit.id).sort()).toEqual(["DT-104", "DT-108"]);
  });

  it("exposes seeded work orders with valid statuses", () => {
    expect(INITIAL_WORK_ORDERS.length).toBeGreaterThanOrEqual(2);
    for (const order of INITIAL_WORK_ORDERS) {
      expect(order.id).toMatch(/^WO-\d+$/);
      expect(["Open", "In Progress", "Resolved"]).toContain(order.status);
      expect(["Critical", "High", "Routine"]).toContain(order.priority);
    }
  });
});
