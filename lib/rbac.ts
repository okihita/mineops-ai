export const USER_ROLES = [
  "field_supervisor",
  "ops_planner",
  "manager",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  field_supervisor: "Field Supervisor",
  ops_planner: "Ops Planner",
  manager: "Operations Manager",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  field_supervisor:
    "Captures P2H field checks with photos, logs trips and fuel issues from the pit.",
  ops_planner:
    "Runs dispatch: trips, fuel issues, work orders, field-check verification and port updates.",
  manager:
    "Full access: reports, AI governance and evaluation, pricing and guarded demo reset.",
};

export const PERMISSIONS = [
  "trip:create",
  "fuel_issue:create",
  "work_order:create",
  "work_order:update",
  "field_check:create",
  "field_check:verify",
  "attachment:create",
  "port:update",
  "settings:update",
  "demo:reset",
  "ai_governance:view",
  "ai:evaluate",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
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

export function can(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function permissionsFor(role: UserRole): Permission[] {
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}
