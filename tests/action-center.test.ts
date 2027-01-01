import { describe, expect, it } from "vitest";
import {
  actionCategoryPermission,
  buildActionCenter,
  formatCompactRupiah,
  type ActionStateMap,
  type AssignableUser,
} from "@/lib/action-center";
import { SHIFTS, INITIAL_WORK_ORDERS } from "@/lib/fleet-data";
import { can } from "@/lib/rbac";
import type { OpsState } from "@/lib/ops-store";

const USERS: AssignableUser[] = [
  {
    id: "u-andi",
    name: "Andi Saputra",
    role: "field_supervisor",
    roleLabel: "Field Supervisor",
    title: "Field Supervisor — Pit A/B",
  },
  {
    id: "u-sari",
    name: "Sari Wulandari",
    role: "ops_planner",
    roleLabel: "Ops Planner",
    title: "Ops Planner & Dispatch",
  },
  {
    id: "u-rudi",
    name: "Rudi Hartono",
    role: "manager",
    roleLabel: "Operations Manager",
    title: "Operations Manager",
  },
];

function makeState(overrides: Partial<OpsState> = {}): OpsState {
  return {
    version: 2,
    shiftId: "day",
    unitsByShift: {
      day: SHIFTS.day.units,
      night: SHIFTS.night.units,
    },
    workOrders: INITIAL_WORK_ORDERS,
    trips: [],
    fuelIssues: [],
    fieldChecks: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        code: "FC-1001",
        shiftId: "day",
        unitId: "DT-104",
        checkType: "Dump Truck Pre-Start (P2H)",
        inspectorId: null,
        inspectorName: "Andi Saputra",
        status: "Open",
        notes: "Rear right tyre sidewall cut — cords visible.",
        failedCount: 1,
        workOrderId: "WO-2041",
        checkedAt: "2027-01-01T02:15:00.000Z",
        verifiedBy: null,
        verifiedAt: null,
        items: [
          {
            id: "item-1",
            itemKey: "tyres_wheels",
            label: "Tyres & wheels",
            result: "fail",
            note: "Rear right tyre sidewall cut — cords visible.",
            photoUrl: "/demo-evidence/tyre-cut.svg",
          },
        ],
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        code: "FC-1003",
        shiftId: "day",
        unitId: "EX-07",
        checkType: "Excavator Pre-Start (P2H)",
        inspectorId: null,
        inspectorName: "Andi Saputra",
        status: "Verified",
        notes: "Hydraulic seep noted at boom cylinder seal.",
        failedCount: 1,
        workOrderId: "WO-2042",
        checkedAt: "2027-01-01T02:40:00.000Z",
        verifiedBy: "u-sari",
        verifiedAt: "2027-01-01T03:10:00.000Z",
        items: [
          {
            id: "item-2",
            itemKey: "hydraulics",
            label: "Hydraulics",
            result: "fail",
            note: "Hydraulic seep noted at boom cylinder seal.",
            photoUrl: "/demo-evidence/hose-seep.svg",
          },
        ],
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        code: "FC-1002",
        shiftId: "day",
        unitId: "DT-109",
        checkType: "Dump Truck Pre-Start (P2H)",
        inspectorId: null,
        inspectorName: "Andi Saputra",
        status: "Closed",
        notes: "Closed after workshop check.",
        failedCount: 1,
        workOrderId: null,
        checkedAt: "2026-12-31T23:00:00.000Z",
        verifiedBy: "u-sari",
        verifiedAt: "2026-12-31T23:30:00.000Z",
        items: [],
      },
    ],
    shipments: [
      {
        id: "BGE-3005",
        bargeName: "BG Anjungan 11",
        tugName: "TB Anjungan 01",
        jetty: "Jetty 1",
        destination: "Muara Berau",
        coalMT: 8500,
        qualityGAR: 4200,
        ashPct: 5.1,
        moisturePct: 28,
        sulphurPct: 0.7,
        status: "Loading",
        laycanStart: "2027-01-02",
        laycanEnd: "2027-01-04",
        demurrageUSD: 0,
        remarks: "",
      },
      {
        id: "BGE-3002",
        bargeName: "BG Anjungan 09",
        tugName: "TB Anjungan 02",
        jetty: "Jetty 2",
        destination: "Muara Berau",
        coalMT: 8200,
        qualityGAR: 4210,
        ashPct: 5.0,
        moisturePct: 28.1,
        sulphurPct: 0.72,
        status: "At anchorage",
        laycanStart: "2026-12-29",
        laycanEnd: "2026-12-31",
        demurrageUSD: 18500,
        remarks: "Awaiting tug window",
      },
      {
        id: "BGE-3004",
        bargeName: "BG Anjungan 10",
        tugName: "TB Anjungan 03",
        jetty: "Jetty 1",
        destination: "Muara Berau",
        coalMT: 8100,
        qualityGAR: 4200,
        ashPct: 5.1,
        moisturePct: 28,
        sulphurPct: 0.7,
        status: "Transshipped",
        laycanStart: "2026-12-26",
        laycanEnd: "2026-12-28",
        demurrageUSD: 5000,
        remarks: "",
      },
    ],
    dailyKpis: [],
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
      updatedAt: "2027-01-01T05:20:54.141Z",
    },
    dieselPrice: 14500,
    ...overrides,
  };
}

describe("buildActionCenter", () => {
  it("derives the seeded shift's exceptions in deterministic priority order", () => {
    const snapshot = buildActionCenter(makeState(), {
      shiftId: "day",
      users: USERS,
      generatedAt: "2027-01-01T06:00:00.000Z",
    });

    expect(snapshot.actions.map((action) => action.key)).toEqual([
      "maintenance_DT-104",
      "maintenance_EX-07",
      "field_check_FC-1001",
      "hauling_idle_recovery",
      "production_target_gap",
      "fuel_excess_recovery",
      "port_demurrage_BGE-3002",
      "field_check_FC-1003",
    ]);
    expect(snapshot.summary).toEqual({
      total: 8,
      open: 8,
      acknowledged: 0,
      resolved: 0,
      active: 8,
      criticalActive: 2,
      highActive: 5,
      watchActive: 1,
      assignedActive: 0,
      unassignedActive: 8,
    });
    expect(snapshot.exposure).toEqual({
      gapMT: 360,
      tripsToTarget: 7,
      idleRecoveryMT: 92,
      fuelExcessLiters: 154.4,
      fuelExcessCostIDR: 2238800,
      demurrageUSD: 18500,
    });
    expect(snapshot.assignees).toEqual(USERS);
  });

  it("maps maintenance and operational drivers to severity, model and evidence", () => {
    const snapshot = buildActionCenter(makeState(), {
      shiftId: "day",
      users: USERS,
    });
    const byKey = new Map(snapshot.actions.map((action) => [action.key, action]));

    const dt104 = byKey.get("maintenance_DT-104")!;
    expect(dt104.category).toBe("Maintenance");
    expect(dt104.severity).toBe("Critical");
    expect(dt104.model).toBe("predictive-baseline-v1");
    expect(dt104.impactLabel).toBe("2 h service remaining");
    expect(dt104.evidence.some((line) => line.includes("WO-2041"))).toBe(true);

    const idle = byKey.get("hauling_idle_recovery")!;
    expect(idle.category).toBe("Hauling");
    expect(idle.severity).toBe("High");
    expect(idle.impactLabel).toBe("+92 MT capacity");
    expect(idle.detail).toContain("DT-108");
    expect(idle.detail).toContain("74 min idle");

    const gap = byKey.get("production_target_gap")!;
    expect(gap.category).toBe("Production");
    expect(gap.severity).toBe("High");
    expect(gap.impactLabel).toBe("360 MT gap");
    expect(gap.detail).toContain("3,840 MT vs 4,200 MT");

    const fuel = byKey.get("fuel_excess_recovery")!;
    expect(fuel.category).toBe("Fuel");
    expect(fuel.severity).toBe("High");
    expect(fuel.impactLabel).toBe("Rp 2.24M/shift");
    expect(fuel.evidence).toHaveLength(2);
    expect(fuel.detail).toContain("154.4 L/shift");
  });

  it("raises per-check P2H and port exceptions only when thresholds or evidence apply", () => {
    const snapshot = buildActionCenter(makeState(), {
      shiftId: "day",
      users: USERS,
    });
    const byKey = new Map(snapshot.actions.map((action) => [action.key, action]));

    const openCheck = byKey.get("field_check_FC-1001")!;
    expect(openCheck.category).toBe("Field Safety");
    expect(openCheck.severity).toBe("High");
    expect(openCheck.title).toContain("Verify FC-1001");
    expect(openCheck.impactLabel).toBe("1 failed item");
    expect(openCheck.evidence).toContain("Linked work order WO-2041");

    const verifiedCheck = byKey.get("field_check_FC-1003")!;
    expect(verifiedCheck.severity).toBe("Watch");
    expect(verifiedCheck.title).toContain("Close out FC-1003");
    expect(byKey.has("field_check_FC-1002")).toBe(false);

    const demurrage = byKey.get("port_demurrage_BGE-3002")!;
    expect(demurrage.category).toBe("Port");
    expect(demurrage.severity).toBe("High");
    expect(demurrage.impactLabel).toBe("$18,500 exposure");
    expect(demurrage.detail).toContain("At anchorage");
    expect(demurrage.evidence.some((line) => line.includes("Demurrage $18,500"))).toBe(
      true
    );
    expect(byKey.has("port_demurrage_BGE-3004")).toBe(false);
    expect(byKey.has("port_draft_variance")).toBe(false);

    const drifted = buildActionCenter(
      makeState({
        portMetrics: {
          ...makeState().portMetrics!,
          draftSurveyVariancePct: 0.9,
        },
      }),
      { shiftId: "day", users: USERS }
    );
    const variance = drifted.actions.find(
      (action) => action.key === "port_draft_variance"
    )!;
    expect(variance.severity).toBe("High");
    expect(variance.impactLabel).toBe("0.9% variance");
    expect(variance.detail).toContain("tolerance ±0.5%");
  });

  it("merges persisted follow-up state and enriches assignees without losing counts", () => {
    const states: ActionStateMap = {
      "maintenance_DT-104": {
        actionKey: "maintenance_DT-104",
        status: "acknowledged",
        assigneeId: "u-sari",
        acknowledgedById: "u-sari",
        acknowledgedAt: "2027-01-01T07:00:00.000Z",
        resolvedById: null,
        resolvedAt: null,
        resolutionNote: null,
        updatedAt: "2027-01-01T07:00:00.000Z",
      },
      "field_check_FC-1001": {
        actionKey: "field_check_FC-1001",
        status: "resolved",
        assigneeId: "u-sari",
        acknowledgedById: "u-sari",
        acknowledgedAt: "2027-01-01T07:10:00.000Z",
        resolvedById: "u-rudi",
        resolvedAt: "2027-01-01T08:00:00.000Z",
        resolutionNote: "WO-2041 closed after injector clean; tyre replaced.",
        updatedAt: "2027-01-01T08:00:00.000Z",
      },
      "port_demurrage_BGE-3002": {
        actionKey: "port_demurrage_BGE-3002",
        status: "open",
        assigneeId: "u-andi",
        acknowledgedById: null,
        acknowledgedAt: null,
        resolvedById: null,
        resolvedAt: null,
        resolutionNote: null,
        updatedAt: "2027-01-01T07:20:00.000Z",
      },
    };

    const snapshot = buildActionCenter(makeState(), {
      shiftId: "day",
      users: USERS,
      actionStates: states,
    });
    expect(snapshot.summary).toEqual({
      total: 8,
      open: 6,
      acknowledged: 1,
      resolved: 1,
      active: 7,
      criticalActive: 2,
      highActive: 4,
      watchActive: 1,
      assignedActive: 2,
      unassignedActive: 5,
    });
    const byKey = new Map(snapshot.actions.map((action) => [action.key, action]));
    const acked = byKey.get("maintenance_DT-104")!;
    expect(acked.status).toBe("acknowledged");
    expect(acked.assignee?.name).toBe("Sari Wulandari");
    expect(acked.acknowledgedBy?.roleLabel).toBe("Ops Planner");
    expect(acked.acknowledgedAt).toBe("2027-01-01T07:00:00.000Z");

    const resolved = byKey.get("field_check_FC-1001")!;
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolvedBy?.name).toBe("Rudi Hartono");
    expect(resolved.resolutionNote).toContain("WO-2041 closed");
    expect(resolved.acknowledgedBy?.name).toBe("Sari Wulandari");
    expect(byKey.get("port_demurrage_BGE-3002")?.assignee?.name).toBe(
      "Andi Saputra"
    );
  });

  it("gates follow-up with the existing domain permissions by category", () => {
    expect(actionCategoryPermission("Maintenance")).toBe("work_order:update");
    expect(actionCategoryPermission("Field Safety")).toBe("field_check:verify");
    expect(actionCategoryPermission("Port")).toBe("port:update");
    expect(actionCategoryPermission("Fuel")).toBe("fuel_issue:create");
    expect(actionCategoryPermission("Hauling")).toBe("trip:create");
    expect(actionCategoryPermission("Production")).toBe("trip:create");

    const field = "field_supervisor" as const;
    matchGuard(field, false);
    expect(can("ops_planner", "work_order:update")).toBe(true);
    expect(can("ops_planner", "field_check:verify")).toBe(true);
    expect(can("ops_planner", "port:update")).toBe(true);
    expect(can("manager", "work_order:update")).toBe(true);
    expect(can("manager", "field_check:verify")).toBe(true);
    expect(can("manager", "port:update")).toBe(true);
  });

  it("builds night-shift snapshots with the selected shift and formats rupiah", () => {
    const night = buildActionCenter(makeState(), {
      shiftId: "night",
      users: USERS,
    });
    expect(night.shiftId).toBe("night");
    expect(night.shiftLabel).toBe(SHIFTS.night.label);
    expect(night.exposure.gapMT).toBeGreaterThanOrEqual(0);
    expect(night.actions.every((action) => action.key.length > 0)).toBe(true);
    expect(formatCompactRupiah(2238800)).toBe("Rp 2.24M");
    expect(formatCompactRupiah(0)).toBe("Rp 0");
  });
});

function matchGuard(
  role: "field_supervisor",
  expectedMaintenance: boolean
): void {
  expect(can(role, "work_order:update")).toBe(expectedMaintenance);
  expect(can(role, "field_check:verify")).toBe(false);
  expect(can(role, "port:update")).toBe(false);
  expect(can(role, "fuel_issue:create")).toBe(true);
  expect(can(role, "trip:create")).toBe(true);
}
