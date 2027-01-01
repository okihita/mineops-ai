import { describe, expect, it } from "vitest";
import {
  advanceDispatchAssignment,
  buildDispatchSnapshot,
  deriveTargetCycles,
  validateDispatchAssign,
  type DispatchAssignment,
} from "@/lib/dispatch";
import { SHIFTS } from "@/lib/fleet-data";

function assignment(
  id: number,
  overrides: Partial<DispatchAssignment> = {}
): DispatchAssignment {
  return {
    id: String(id),
    shiftId: "day",
    truckUnitId: "DT-101",
    route: "Pit A -> ROM Stockpile",
    status: "Hauling",
    cyclesCompleted: 10,
    targetCycles: 16,
    queuePosition: 1,
    assignedBy: null,
    updatedAt: "2027-01-01T08:00:00.000Z",
    ...overrides,
  };
}

const DAY_ASSIGNMENTS: DispatchAssignment[] = [
  assignment(1, { truckUnitId: "DT-101" }),
  assignment(2, {
    truckUnitId: "DT-109",
    status: "Returning",
    cyclesCompleted: 11,
    queuePosition: 2,
  }),
  assignment(3, {
    truckUnitId: "DT-105",
    route: "Pit B -> Jetty",
    status: "Dumping",
    cyclesCompleted: 8,
  }),
  assignment(4, {
    truckUnitId: "DT-108",
    route: "Pit C -> ROM Stockpile",
    status: "Idle",
    cyclesCompleted: 5,
  }),
];

const NIGHT_ASSIGNMENTS: DispatchAssignment[] = [
  assignment(1, {
    shiftId: "night",
    truckUnitId: "DT-101",
    status: "Hauling",
    cyclesCompleted: 8,
    targetCycles: 18,
  }),
  assignment(2, {
    shiftId: "night",
    truckUnitId: "DT-109",
    status: "Returning",
    cyclesCompleted: 9,
    targetCycles: 18,
    queuePosition: 2,
  }),
  assignment(3, {
    shiftId: "night",
    truckUnitId: "DT-105",
    route: "Pit B -> Jetty",
    status: "Loading",
    cyclesCompleted: 7,
    targetCycles: 18,
  }),
];

describe("dispatch pure transitions", () => {
  it("advances cycle statuses and only increments cycles when Returning completes", () => {
    expect(
      advanceDispatchAssignment({ status: "Queued", cyclesCompleted: 3 })
    ).toEqual({ status: "Loading", cyclesCompleted: 3, cycleCompleted: false });
    expect(
      advanceDispatchAssignment({ status: "Loading", cyclesCompleted: 3 })
    ).toEqual({ status: "Hauling", cyclesCompleted: 3, cycleCompleted: false });
    expect(
      advanceDispatchAssignment({ status: "Hauling", cyclesCompleted: 3 })
    ).toEqual({ status: "Dumping", cyclesCompleted: 3, cycleCompleted: false });
    expect(
      advanceDispatchAssignment({ status: "Dumping", cyclesCompleted: 3 })
    ).toEqual({ status: "Returning", cyclesCompleted: 3, cycleCompleted: false });
    expect(
      advanceDispatchAssignment({ status: "Returning", cyclesCompleted: 3 })
    ).toEqual({ status: "Queued", cyclesCompleted: 4, cycleCompleted: true });
    expect(
      advanceDispatchAssignment({ status: "Idle", cyclesCompleted: 3 })
    ).toEqual({ status: "Queued", cyclesCompleted: 3, cycleCompleted: false });
  });

  it("derives bounded target cycles from shift target and available trucks", () => {
    expect(deriveTargetCycles(4200, 5)).toBe(16);
    expect(deriveTargetCycles(3800, 4)).toBe(18);
    expect(deriveTargetCycles(0, 5)).toBe(8);
    expect(deriveTargetCycles(4200, 0)).toBe(8);
    expect(deriveTargetCycles(300000, 1)).toBe(24);
  });

  it("validates assignment eligibility and route membership", () => {
    expect(
      validateDispatchAssign({
        truckStatus: "Hauling",
        allowedRoutes: ["Pit A -> ROM Stockpile", "Pit B -> Jetty"],
        route: "Pit A -> ROM Stockpile",
      })
    ).toBeNull();
    expect(
      validateDispatchAssign({
        truckStatus: "Maintenance Due",
        allowedRoutes: ["Pit B -> Jetty"],
        route: "Pit B -> Jetty",
      })
    ).toBe("Maintenance Due trucks stay off the dispatch lane.");
    expect(
      validateDispatchAssign({
        truckStatus: "Hauling",
        allowedRoutes: ["Pit A -> ROM Stockpile"],
        route: "Pit C -> ROM Stockpile",
      })
    ).toBe("Route is not on the active shift roster.");
    expect(
      validateDispatchAssign({
        truckStatus: "Hauling",
        allowedRoutes: ["Pit A -> ROM Stockpile"],
        route: " ",
      })
    ).toBe("Choose a dispatch route.");
  });
});

describe("buildDispatchSnapshot", () => {
  it("builds day lanes, summary cards, pools and target gap from live roster", () => {
    const snapshot = buildDispatchSnapshot({
      shiftId: "day",
      assignments: DAY_ASSIGNMENTS,
      units: SHIFTS.day.units,
      generatedAt: "2027-01-01T08:00:00.000Z",
    });
    expect(snapshot.shiftLabel).toBe("Day Shift (06:00 – 18:00 WITA)");
    expect(snapshot.targetMT).toBe(4200);
    expect(snapshot.cycleTargetMinutes).toBe(45);
    expect(snapshot.summary).toMatchObject({
      rosterTruckCount: 6,
      availableRosterTruckCount: 5,
      assignedCount: 4,
      activeAssignedCount: 3,
      idleAssignedCount: 1,
      unassignedAvailableCount: 1,
      maintenanceHoldCount: 1,
      laneCount: 3,
      targetMT: 4200,
      producedMT: 3840,
      gapMT: 360,
      attainmentPct: 91.4,
      tripsToTarget: 7,
      nominalPayloadMT: 53.3,
      totalCyclesCompleted: 34,
      totalTargetCycles: 64,
      recommendationCount: 1,
    });
    expect(snapshot.summary.statusCounts).toEqual({
      Queued: 0,
      Loading: 0,
      Hauling: 1,
      Dumping: 1,
      Returning: 1,
      Idle: 1,
    });
    expect(snapshot.lanes.map((lane) => lane.route)).toEqual([
      "Pit A -> ROM Stockpile",
      "Pit B -> Jetty",
      "Pit C -> ROM Stockpile",
    ]);
    const [pitA, pitB, pitC] = snapshot.lanes;
    expect(pitA.assignments.map((row) => row.truckUnitId)).toEqual([
      "DT-101",
      "DT-109",
    ]);
    expect(pitA).toMatchObject({
      loadingBay: "Pit A Loading Bay",
      activeTruckCount: 2,
      idleTruckCount: 0,
      assignedCount: 2,
      remainingCycles: 11,
    });
    expect(pitA.loader).toMatchObject({
      unitId: "EX-03",
      status: "Hauling",
    });
    expect(pitB.loader).toMatchObject({
      unitId: "EX-07",
      status: "Maintenance Due",
    });
    expect(pitB.activeTruckCount).toBe(1);
    expect(pitB.remainingCycles).toBe(8);
    expect(pitC.loader).toBeNull();
    expect(pitC.loadingBay).toBe("Pit C Loading Bay");
    expect(pitC).toMatchObject({
      activeTruckCount: 0,
      idleTruckCount: 1,
      assignedCount: 1,
      remainingCycles: 11,
    });
    expect(snapshot.unassignedAvailable.map((truck) => truck.unitId)).toEqual([
      "DT-102",
    ]);
    expect(snapshot.maintenanceHold.map((truck) => truck.unitId)).toEqual([
      "DT-104",
    ]);
  });

  it("recommends the balanced lane and explains gaps, loader coverage and lane scores", () => {
    const snapshot = buildDispatchSnapshot({
      shiftId: "day",
      assignments: DAY_ASSIGNMENTS,
      units: SHIFTS.day.units,
      generatedAt: "2027-01-01T08:00:00.000Z",
    });
    expect(snapshot.recommendations).toHaveLength(1);
    const recommendation = snapshot.recommendations[0];
    expect(recommendation).toMatchObject({
      id: "day_DT-102",
      shiftId: "day",
      truckUnitId: "DT-102",
      truckModel: "Komatsu HD785-7",
      route: "Pit C -> ROM Stockpile",
      loadingBay: "Pit C Loading Bay",
      loaderId: null,
      loaderStatus: null,
      score: 75,
      confidence: "Medium",
      targetCycles: 16,
      plannedCapacityMT: 853,
    });
    expect(recommendation.warnings).toEqual([
      "Loading bay coverage is not confirmed: no loader on the active shift roster maps to Pit C Loading Bay.",
    ]);
    expect(recommendation.reasons).toHaveLength(5);
    expect(recommendation.reasons[1]).toContain(
      "Pit C -> ROM Stockpile has 0 active trucks and 1 assigned (1 idle)"
    );
    expect(recommendation.reasons[2]).toContain(
      "No loader on this shift roster maps to Pit C Loading Bay"
    );
    expect(recommendation.reasons[3]).toContain("Shift gap is 360 MT");
    expect(recommendation.reasons[4]).toBe(
      "Lane scores: Pit A -> ROM Stockpile 71 · Pit B -> Jetty 48 · Pit C -> ROM Stockpile 75."
    );
  });

  it("supports night roster differences, unassigned detection and missing loaders", () => {
    const snapshot = buildDispatchSnapshot({
      shiftId: "night",
      assignments: NIGHT_ASSIGNMENTS,
      units: SHIFTS.night.units,
      generatedAt: "2027-01-01T08:00:00.000Z",
    });
    expect(snapshot.targetMT).toBe(3800);
    expect(snapshot.lanes.map((lane) => lane.route)).toEqual([
      "Pit A -> ROM Stockpile",
      "Pit B -> Jetty",
    ]);
    expect(snapshot.lanes[0].loader).toBeNull();
    expect(snapshot.summary).toMatchObject({
      rosterTruckCount: 5,
      availableRosterTruckCount: 4,
      assignedCount: 3,
      activeAssignedCount: 3,
      idleAssignedCount: 0,
      unassignedAvailableCount: 1,
      maintenanceHoldCount: 1,
      producedMT: 2670,
      gapMT: 1130,
      tripsToTarget: 22,
      recommendationCount: 1,
    });
    expect(snapshot.summary.statusCounts).toMatchObject({
      Hauling: 1,
      Returning: 1,
      Loading: 1,
    });
    expect(snapshot.recommendations[0]).toMatchObject({
      truckUnitId: "DT-102",
      route: "Pit B -> Jetty",
      score: 59,
      confidence: "Low",
    });
    expect(snapshot.recommendations[0].warnings[0]).toContain(
      "no loader on the active shift roster maps to Pit B Loading Bay"
    );
  });

  it("clears the recommendation once the available truck is assigned", () => {
    const snapshot = buildDispatchSnapshot({
      shiftId: "day",
      assignments: [
        ...DAY_ASSIGNMENTS,
        assignment(5, {
          truckUnitId: "DT-102",
          route: "Pit C -> ROM Stockpile",
          status: "Queued",
          cyclesCompleted: 0,
          queuePosition: 2,
        }),
      ],
      units: SHIFTS.day.units,
      generatedAt: "2027-01-01T08:00:00.000Z",
    });
    expect(snapshot.summary).toMatchObject({
      assignedCount: 5,
      activeAssignedCount: 4,
      idleAssignedCount: 1,
      unassignedAvailableCount: 0,
      maintenanceHoldCount: 1,
      recommendationCount: 0,
      totalCyclesCompleted: 34,
      totalTargetCycles: 80,
    });
    expect(snapshot.summary.statusCounts.Queued).toBe(1);
    const pitC = snapshot.lanes[2];
    expect(pitC.assignedCount).toBe(2);
    expect(pitC.assignments.map((row) => row.truckUnitId)).toEqual([
      "DT-108",
      "DT-102",
    ]);
    expect(snapshot.recommendations).toEqual([]);
    expect(snapshot.unassignedAvailable).toEqual([]);
  });

  it("ranks every available unassigned truck and never recommends a maintenance hold", () => {
    const snapshot = buildDispatchSnapshot({
      shiftId: "day",
      assignments: [
        assignment(3, {
          truckUnitId: "DT-105",
          route: "Pit B -> Jetty",
          status: "Dumping",
          cyclesCompleted: 8,
        }),
        assignment(4, {
          truckUnitId: "DT-108",
          route: "Pit C -> ROM Stockpile",
          status: "Idle",
          cyclesCompleted: 5,
        }),
      ],
      units: SHIFTS.day.units,
      generatedAt: "2027-01-01T08:00:00.000Z",
    });
    expect(snapshot.unassignedAvailable.map((truck) => truck.unitId)).toEqual([
      "DT-101",
      "DT-102",
      "DT-109",
    ]);
    expect(snapshot.maintenanceHold.map((truck) => truck.unitId)).toEqual([
      "DT-104",
    ]);
    expect(snapshot.recommendations).toHaveLength(3);
    expect(
      snapshot.recommendations.every(
        (recommendation) =>
          recommendation.route === "Pit A -> ROM Stockpile" &&
          recommendation.score === 95 &&
          recommendation.confidence === "High"
      )
    ).toBe(true);
    expect(
      snapshot.recommendations.some(
        (recommendation) => recommendation.truckUnitId === "DT-104"
      )
    ).toBe(false);
  });

  it("warns when the best lane's loading unit is Maintenance Due", () => {
    const units = SHIFTS.night.units
      .filter(
        (unit) =>
          unit.id === "DT-104" ||
          unit.id === "DT-105" ||
          unit.type === "Excavator"
      )
      .concat({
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
        note: "Hydraulic pressure dip",
      });
    const snapshot = buildDispatchSnapshot({
      shiftId: "night",
      assignments: [],
      units,
      generatedAt: "2027-01-01T08:00:00.000Z",
    });
    expect(snapshot.unassignedAvailable.map((truck) => truck.unitId)).toEqual([
      "DT-105",
    ]);
    expect(snapshot.maintenanceHold.map((truck) => truck.unitId)).toEqual([
      "DT-104",
    ]);
    expect(snapshot.lanes).toHaveLength(1);
    expect(snapshot.lanes[0].loader).toMatchObject({
      unitId: "EX-07",
      status: "Maintenance Due",
    });
    expect(snapshot.recommendations[0]).toMatchObject({
      truckUnitId: "DT-105",
      route: "Pit B -> Jetty",
      score: 60,
      confidence: "Medium",
      loaderId: "EX-07",
      loaderStatus: "Maintenance Due",
    });
    expect(snapshot.recommendations[0].warnings).toContain(
      "Loading unit EX-07 is Maintenance Due; queue delays are likely."
    );
  });
});
