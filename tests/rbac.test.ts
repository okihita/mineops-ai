import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  USER_ROLES,
  can,
  isUserRole,
  permissionsFor,
  type Permission,
} from "@/lib/rbac";

const EXPECTED_ROLE_PERMISSIONS: Record<string, Permission[]> = {
  field_supervisor: [
    "trip:create",
    "fuel_issue:create",
    "field_check:create",
    "attachment:create",
  ],
  ops_planner: [
    "trip:create",
    "fuel_issue:create",
    "work_order:create",
    "work_order:update",
    "field_check:create",
    "field_check:verify",
    "attachment:create",
    "port:update",
  ],
  manager: [...PERMISSIONS],
};

describe("RBAC", () => {
  it("defines the three demo roles with labels and descriptions", () => {
    expect(USER_ROLES).toEqual(["field_supervisor", "ops_planner", "manager"]);
    for (const role of USER_ROLES) {
      expect(ROLE_LABELS[role]).toBeTruthy();
      expect(ROLE_DESCRIPTIONS[role].length).toBeGreaterThan(20);
    }
  });

  it("enforces the exact permission matrix per role", () => {
    for (const role of USER_ROLES) {
      for (const permission of PERMISSIONS) {
        const expected = EXPECTED_ROLE_PERMISSIONS[role].includes(permission);
        expect(can(role, permission), `${role} ${permission}`).toBe(expected);
      }
      expect(permissionsFor(role).sort()).toEqual(
        [...EXPECTED_ROLE_PERMISSIONS[role]].sort()
      );
    }
  });

  it("denies unknown or missing roles", () => {
    expect(can(undefined, "trip:create")).toBe(false);
    expect(can(null, "ai_governance:view")).toBe(false);
    expect(can("admin" as never, "trip:create")).toBe(false);
  });

  it("restricts governance/evaluation/pricing/reset to Manager", () => {
    for (const permission of [
      "settings:update",
      "demo:reset",
      "ai_governance:view",
      "ai:evaluate",
    ] as Permission[]) {
      expect(can("field_supervisor", permission)).toBe(false);
      expect(can("ops_planner", permission)).toBe(false);
      expect(can("manager", permission)).toBe(true);
    }
  });

  it("keeps field supervisors out of work order and port mutations", () => {
    expect(can("field_supervisor", "work_order:create")).toBe(false);
    expect(can("field_supervisor", "work_order:update")).toBe(false);
    expect(can("field_supervisor", "field_check:verify")).toBe(false);
    expect(can("field_supervisor", "port:update")).toBe(false);
    expect(can("ops_planner", "port:update")).toBe(true);
    expect(can("ops_planner", "field_check:verify")).toBe(true);
  });

  it("returns a copy from permissionsFor", () => {
    const list = permissionsFor("manager");
    list.pop();
    expect(permissionsFor("manager")).toHaveLength(PERMISSIONS.length);
  });

  it("validates role strings", () => {
    expect(isUserRole("manager")).toBe(true);
    expect(isUserRole("ops_planner")).toBe(true);
    expect(isUserRole("admin")).toBe(false);
    expect(isUserRole(42)).toBe(false);
  });
});
