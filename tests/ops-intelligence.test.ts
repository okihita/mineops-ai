import { describe, expect, it } from "vitest";
import { INITIAL_WORK_ORDERS, SHIFTS, type FleetUnit } from "@/lib/fleet-data";
import {
  CYCLE_TARGET_MINUTES,
  INTELLIGENCE_MODEL,
  buildOpsIntelligence,
  type IntelligenceFieldCheckRef,
  type IntelligenceInput,
} from "@/lib/ops-intelligence";

const DAY_CHECKS: IntelligenceFieldCheckRef[] = [
  { code: "FC-1001", unitId: "DT-104", status: "Open", failedCount: 1 },
  { code: "FC-1003", unitId: "EX-07", status: "Verified", failedCount: 1 },
  { code: "FC-1002", unitId: "DT-109", status: "Closed", failedCount: 1 },
];

function dayInput(
  overrides: Partial<IntelligenceInput> = {}
): IntelligenceInput {
  return {
    shiftId: "day",
    units: SHIFTS.day.units.map((unit) => ({ ...unit })),
    workOrders: INITIAL_WORK_ORDERS.map((order) => ({ ...order })),
    fieldChecks: DAY_CHECKS,
    dieselPrice: 14500,
    ...overrides,
  };
}

describe("buildOpsIntelligence — predictive maintenance baseline", () => {
  it("ranks DT-104 and EX-07 as Critical with explainable driver sums", () => {
    const intel = buildOpsIntelligence(dayInput());
    expect(intel.model.version).toBe(INTELLIGENCE_MODEL);
    expect(intel.model.trained).toBe(false);

    const top = intel.maintenance[0];
    expect(top.unitId).toBe("DT-104");
    expect(top.score).toBe(100);
    expect(top.band).toBe("Critical");
    expect(top.horizon).toBe("Act before dispatch");
    expect(top.drivers.map((driver) => driver.code)).toEqual(
      expect.arrayContaining([
        "service_due_50",
        "work_order_critical",
        "p2h_failed",
        "fuel_excess",
      ])
    );
    expect(
      top.drivers.reduce((total, driver) => total + driver.points, 0)
    ).toBeGreaterThanOrEqual(top.score);
    expect(top.drivers.map((driver) => driver.points)).toEqual(
      [...top.drivers.map((driver) => driver.points)].sort((a, b) => b - a)
    );
    expect(top.recommendedAction).toContain("2 engine hours");
    expect(top.recommendedAction).toContain("inspect injectors");
    expect(top.recommendedAction).toContain("hold from dispatch");
    expect(top.activeWorkOrderIds).toContain("WO-2041");
    expect(top.openFieldCheckCodes).toContain("FC-1001");

    const second = intel.maintenance[1];
    expect(second.unitId).toBe("EX-07");
    expect(second.band).toBe("Critical");
    expect(second.activeWorkOrderIds).toContain("WO-2042");
    expect(second.recommendedAction).toContain("WO-2042");

    for (const risk of intel.maintenance) {
      expect(risk.score).toBeGreaterThanOrEqual(0);
      expect(risk.score).toBeLessThanOrEqual(100);
      expect(risk.drivers.every((driver) => driver.points > 0)).toBe(true);
      expect(risk.recommendedAction.length).toBeGreaterThan(10);
    }
  });

  it("keeps healthy units in Normal/Watch and ranks Watch fuel/idle signal", () => {
    const intel = buildOpsIntelligence(dayInput());
    const dt108 = intel.maintenance.find((risk) => risk.unitId === "DT-108");
    expect(dt108?.band).toBe("Watch");
    expect(dt108?.drivers.map((driver) => driver.code)).toEqual(
      expect.arrayContaining(["fuel_excess", "extended_idle"])
    );
    expect(dt108?.score).toBe(38);

    const dt101 = intel.maintenance.find((risk) => risk.unitId === "DT-101");
    expect(dt101?.band).toBe("Normal");
    expect(dt101?.recommendedAction).toBe(
      "No immediate action; continue routine P2H and service monitoring."
    );

    const scores = intel.maintenance.map((risk) => risk.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(intel.maintenance.map((risk) => risk.unitId)).size).toBe(10);
  });

  it("handles empty rosters and fully healthy synthetic units without NaN", () => {
    const empty = buildOpsIntelligence({
      shiftId: "day",
      units: [],
      workOrders: [],
      fieldChecks: [],
    });
    expect(empty.maintenance).toEqual([]);
    expect(empty.production.actualMT).toBe(0);
    expect(empty.production.gapMT).toBe(4200);
    expect(empty.production.tripsToTarget).toBe(0);
    expect(empty.production.idleRecoveryMT).toBe(0);
    expect(empty.production.bottleneckUnit).toBeNull();
    expect(empty.recommendations).toEqual([]);
    expect(empty.brief).toContain("target");

    const healthy: FleetUnit[] = SHIFTS.day.units.map((unit, index) => ({
      ...unit,
      id: `HL-${index}`,
      engineHours: 100,
      serviceIntervalHours: 500,
      status: "Hauling",
      idleMinutes: 10,
      cycleMinutes: unit.type === "Dump Truck" ? 40 : 0,
      fuelLiters:
        unit.type === "Dump Truck" ? unit.payloadMT * unit.baselineLitersPerMT : 0,
      note: "Normal operation",
    }));
    const healthyIntel = buildOpsIntelligence({
      shiftId: "day",
      units: healthy,
      workOrders: [],
      fieldChecks: [],
    });
    expect(
      healthyIntel.maintenance.every((risk) => risk.band === "Normal" && risk.score === 0 && risk.drivers.length === 0)
    ).toBe(true);
    expect(Number.isFinite(healthyIntel.production.fuelExcessCostIDR)).toBe(true);
    expect(healthyIntel.production.bottleneckUnit).toBeNull();
  });
});

describe("buildOpsIntelligence — hauling efficiency & production recovery", () => {
  it("computes target gap, trips, idle recovery and fuel excess from live data", () => {
    const intel = buildOpsIntelligence(dayInput());
    const prod = intel.production;
    expect(prod.targetMT).toBe(4200);
    expect(prod.actualMT).toBe(3840);
    expect(prod.gapMT).toBe(360);
    expect(prod.progressPct).toBe(91);
    expect(prod.avgPayloadMT).toBe(53.3);
    expect(prod.avgCycleMinutes).toBe(43);
    expect(prod.cycleTargetMinutes).toBe(CYCLE_TARGET_MINUTES);
    expect(prod.tripsToTarget).toBe(7);
    expect(prod.idleRecoveryMT).toBe(92);
    expect(prod.idleRecoveryTrips).toBe(1.7);
    expect(prod.bottleneckUnit).toMatchObject({
      unitId: "DT-108",
      idleMinutes: 74,
      recoverableMT: 92,
    });
    expect(prod.remainingGapAfterIdleMT).toBe(268);
    expect(prod.remainingTripsAfterIdle).toBe(6);
    expect(prod.idleRecoveryUnits.map((unit) => unit.unitId)).toEqual(["DT-108"]);
    expect(prod.fuelExcessLiters).toBe(154.4);
    expect(prod.fuelExcessCostIDR).toBe(2238800);
    expect(prod.fuelExcessCost60ShiftsIDR).toBe(134328000);
    expect(prod.flaggedFuelUnits.map((unit) => unit.unitId)).toEqual(
      expect.arrayContaining(["DT-104", "DT-108"])
    );
  });

  it("classifies route efficiency and exposes the bottleneck", () => {
    const intel = buildOpsIntelligence(dayInput());
    const statuses = new Set(intel.production.routes.map((route) => route.status));
    expect(statuses.has("Balanced")).toBe(true);
    expect(statuses.has("Fuel risk")).toBe(true);
    expect(statuses.has("Bottleneck")).toBe(true);
    expect(intel.production.routes).toHaveLength(3);
    const bottleneckRoute = intel.production.routes.find(
      (route) => route.status === "Bottleneck"
    );
    expect(bottleneckRoute?.flaggedTruckIds).toContain("DT-108");
    expect(bottleneckRoute?.idleMinutes).toBeGreaterThanOrEqual(74);
    const fuelRoute = intel.production.routes.find(
      (route) => route.status === "Fuel risk"
    );
    expect(fuelRoute?.flaggedTruckIds).toContain("DT-104");
  });

  it("builds ranked recommendations with valid links and impacts", () => {
    const intel = buildOpsIntelligence(dayInput());
    expect(intel.recommendations.length).toBeGreaterThanOrEqual(4);
    expect(
      intel.recommendations.every((rec) => rec.href.startsWith("/"))
    ).toBe(true);
    expect(
      intel.recommendations.some(
        (rec) => rec.category === "Maintenance" && rec.unitId === "DT-104"
      )
    ).toBe(true);
    const idle = intel.recommendations.find(
      (rec) => rec.id === "hauling_idle_recovery"
    );
    expect(idle?.impactMT).toBe(92);
    expect(idle?.urgency).toBe("Now");
    const fuel = intel.recommendations.find(
      (rec) => rec.id === "fuel_excess_recovery"
    );
    expect(fuel?.impactIDR).toBe(2238800);
    const gap = intel.recommendations.find(
      (rec) => rec.id === "production_target_gap"
    );
    expect(gap?.title).toContain("7 extra trips");
  });

  it("is deterministic, shift-aware and includes a human-review brief + model card", () => {
    const first = buildOpsIntelligence(dayInput());
    const second = buildOpsIntelligence(dayInput());
    expect(first).toEqual(second);
    expect(first.brief).toContain("DT-104");
    expect(first.brief).toContain("3,840 MT");
    expect(first.brief).toContain("360 MT");
    expect(first.brief).toContain("154.4 L");
    expect(first.brief).toContain("Human review required");
    expect(first.model.inputs.length).toBeGreaterThanOrEqual(5);
    expect(first.model.weights.length).toBeGreaterThanOrEqual(5);
    expect(first.model.limitations.length).toBeGreaterThanOrEqual(4);
    expect(first.model.nextSteps.some((step) => step.includes("precision@k"))).toBe(true);

    const night = buildOpsIntelligence({
      shiftId: "night",
      units: SHIFTS.night.units.map((unit) => ({ ...unit })),
      workOrders: INITIAL_WORK_ORDERS.map((order) => ({ ...order })),
      fieldChecks: [],
    });
    expect(night.shiftId).toBe("night");
    expect(night.shiftLabel).toContain("Night Shift");
    expect(night.maintenance).toHaveLength(5);
    expect(night.production.targetMT).toBe(3800);
    expect(night.brief).toContain("Night Shift");
    expect(
      night.maintenance.every(
        (risk) => risk.score >= 0 && risk.score <= 100 && Number.isFinite(risk.score)
      )
    ).toBe(true);
  });
});
