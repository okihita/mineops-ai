import {
  ROLE_LABELS,
  isUserRole,
  type UserRole,
} from "@/lib/rbac";
import type {
  ActionStateMap,
  ActionStateRecord,
  ActionStatus,
  AssignableUser,
} from "@/lib/action-center";
import { query } from "./client";

interface ActionRow {
  action_key: string;
  status: string;
  assignee_id: string | null;
  acknowledged_by: string | null;
  acknowledged_at: Date | string | null;
  resolved_by: string | null;
  resolved_at: Date | string | null;
  resolution_note: string | null;
  updated_at: Date | string | null;
}

interface UserRow {
  id: string;
  name: string;
  role: string;
  title: string;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function listActionStates(): Promise<ActionStateMap> {
  const rows = await query<ActionRow>(
    `SELECT action_key, status, assignee_id, acknowledged_by, acknowledged_at,
            resolved_by, resolved_at, resolution_note, updated_at
       FROM ops_actions`
  );
  const map: ActionStateMap = {};
  for (const row of rows) {
    const status = (["open", "acknowledged", "resolved"] as const).includes(
      row.status as ActionStatus
    )
      ? (row.status as ActionStatus)
      : "open";
    const record: ActionStateRecord = {
      actionKey: row.action_key,
      status,
      assigneeId: row.assignee_id,
      acknowledgedById: row.acknowledged_by,
      acknowledgedAt: toIso(row.acknowledged_at),
      resolvedById: row.resolved_by,
      resolvedAt: toIso(row.resolved_at),
      resolutionNote: row.resolution_note,
      updatedAt: toIso(row.updated_at),
    };
    map[row.action_key] = record;
  }
  return map;
}

function mapUser(row: UserRow): AssignableUser | null {
  if (!isUserRole(row.role)) return null;
  const role: UserRole = row.role;
  return {
    id: row.id,
    name: row.name,
    role,
    roleLabel: ROLE_LABELS[role],
    title: row.title,
  };
}

export async function listAssignableUsers(): Promise<AssignableUser[]> {
  const rows = await query<UserRow>(
    `SELECT id, name, role, title
       FROM users
      ORDER BY CASE role
                 WHEN 'field_supervisor' THEN 0
                 WHEN 'ops_planner' THEN 1
                 WHEN 'manager' THEN 2
                 ELSE 3
               END,
               name`
  );
  return rows
    .map(mapUser)
    .filter((user): user is AssignableUser => user !== null);
}

export async function getAssignableUser(
  id: string
): Promise<AssignableUser | null> {
  const rows = await query<UserRow>(
    `SELECT id, name, role, title FROM users WHERE id = $1`,
    [id]
  );
  if (!rows[0]) return null;
  return mapUser(rows[0]);
}
