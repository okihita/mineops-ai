import type { ShiftId } from "@/lib/fleet-data";
import type {
  DispatchAssignment,
  DispatchStatus,
} from "@/lib/dispatch";
import { query } from "./client";

interface DispatchAssignmentRow {
  id: string;
  shift_id: string;
  truck_unit_id: string;
  route: string;
  status: string;
  cycles_completed: number;
  target_cycles: number;
  queue_position: number;
  assigned_by: string | null;
  updated_at: Date | string;
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? new Date(0).toISOString()
    : date.toISOString();
}

export async function listDispatchAssignments(): Promise<DispatchAssignment[]> {
  const rows = await query<DispatchAssignmentRow>(
    `SELECT id, shift_id, truck_unit_id, route, status, cycles_completed,
            target_cycles, queue_position, assigned_by, updated_at
       FROM dispatch_assignments
      ORDER BY shift_id ASC, route ASC, queue_position ASC, id ASC`
  );
  return rows.map((row) => ({
    id: String(row.id),
    shiftId: row.shift_id as ShiftId,
    truckUnitId: row.truck_unit_id,
    route: row.route,
    status: row.status as DispatchStatus,
    cyclesCompleted: Number(row.cycles_completed),
    targetCycles: Number(row.target_cycles),
    queuePosition: Number(row.queue_position),
    assignedBy: row.assigned_by,
    updatedAt: toIso(row.updated_at),
  }));
}
