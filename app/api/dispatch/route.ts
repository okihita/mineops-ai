import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { listDispatchAssignments } from "@/lib/db/dispatch";
import { buildOpsState } from "@/lib/db/ops-state";
import {
  advanceDispatchAssignment,
  buildDispatchSnapshot,
  deriveTargetCycles,
  validateDispatchAssign,
  type DispatchStatus,
} from "@/lib/dispatch";
import { SHIFTS, type ShiftId, type UnitStatus } from "@/lib/fleet-data";
import { can } from "@/lib/rbac";

const shiftSchema = z.enum(["day", "night"]);

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign"),
    shiftId: shiftSchema,
    truckUnitId: z.string().min(2).max(24),
    route: z.string().min(3).max(80),
  }),
  z.object({
    action: z.literal("unassign"),
    shiftId: shiftSchema,
    truckUnitId: z.string().min(2).max(24),
  }),
  z.object({
    action: z.literal("advance"),
    shiftId: shiftSchema,
    truckUnitId: z.string().min(2).max(24),
  }),
]);

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  const parsed = shiftSchema.safeParse(
    request.nextUrl.searchParams.get("shift") ?? "day"
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose a valid dispatch shift." },
      { status: 400 }
    );
  }
  const shiftId = parsed.data as ShiftId;
  try {
    const [state, assignments] = await Promise.all([
      buildOpsState(),
      listDispatchAssignments(),
    ]);
    return NextResponse.json(
      buildDispatchSnapshot({
        shiftId,
        assignments: assignments.filter(
          (assignment) => assignment.shiftId === shiftId
        ),
        units: state.unitsByShift[shiftId],
        generatedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid dispatch action.");
    }
    const data = parsed.data;
    const shiftId = data.shiftId as ShiftId;
    const requiredPermission =
      data.action === "advance" ? "trip:create" : "port:update";
    if (!can(auth.user.role, requiredPermission)) {
      return NextResponse.json(
        { error: `Role ${auth.user.role} cannot perform ${requiredPermission}` },
        { status: 403 }
      );
    }

    if (data.action === "assign") {
      const outcome = await withTransaction(async (client) => {
        const truckResult = await client.query<{
          unit_id: string;
          type: string;
          route: string;
          status: string;
        }>(
          `SELECT unit_id, type, route, status
             FROM shift_units
            WHERE shift_id = $1 AND unit_id = $2
            FOR UPDATE`,
          [shiftId, data.truckUnitId]
        );
        const truck = truckResult.rows[0];
        if (!truck || truck.type !== "Dump Truck") {
          throw new ApiError(
            400,
            "Truck is not a dump truck on the active shift roster."
          );
        }
        const routesResult = await client.query<{ route: string }>(
          `SELECT DISTINCT route
             FROM shift_units
            WHERE shift_id = $1 AND type = 'Dump Truck'`,
          [shiftId]
        );
        const allowedRoutes = routesResult.rows.map((row) => row.route);
        const validation = validateDispatchAssign({
          truckStatus: truck.status as UnitStatus,
          allowedRoutes,
          route: data.route,
        });
        if (validation) throw new ApiError(400, validation);

        const availableResult = await client.query<{ count: string }>(
          `SELECT count(*)::text AS count
             FROM shift_units
            WHERE shift_id = $1
              AND type = 'Dump Truck'
              AND status <> 'Maintenance Due'`,
          [shiftId]
        );
        const targetCycles = deriveTargetCycles(
          SHIFTS[shiftId].targetMT,
          Number(availableResult.rows[0]?.count ?? 0)
        );
        const existingResult = await client.query<{
          id: string;
          route: string;
          status: string;
          cycles_completed: number;
        }>(
          `SELECT id, route, status, cycles_completed
             FROM dispatch_assignments
            WHERE shift_id = $1 AND truck_unit_id = $2
            FOR UPDATE`,
          [shiftId, data.truckUnitId]
        );
        const existing = existingResult.rows[0];
        if (existing && existing.route === data.route) {
          throw new ApiError(
            400,
            `Truck ${data.truckUnitId} is already assigned to ${data.route}.`
          );
        }
        const nextQueue = await client.query<{ next: number }>(
          `SELECT COALESCE(MAX(queue_position), 0) + 1 AS next
             FROM dispatch_assignments
            WHERE shift_id = $1 AND route = $2`,
          [shiftId, data.route]
        );
        const queuePosition = Number(nextQueue.rows[0]?.next ?? 1);

        if (existing) {
          await client.query(
            `UPDATE dispatch_assignments
                SET route = $2,
                    status = 'Queued',
                    cycles_completed = 0,
                    target_cycles = $3,
                    queue_position = $4,
                    assigned_by = $5,
                    updated_at = now()
              WHERE id = $1`,
            [
              existing.id,
              data.route,
              targetCycles,
              queuePosition,
              auth.user.id,
            ]
          );
          await writeAudit(
            client,
            auth.user,
            "dispatch.reassigned",
            "dispatch_assignment",
            `${shiftId}:${data.truckUnitId}`,
            {
              truckUnitId: data.truckUnitId,
              previousRoute: existing.route,
              previousStatus: existing.status,
              previousCyclesCompleted: Number(existing.cycles_completed),
              route: data.route,
              targetCycles,
              queuePosition,
            }
          );
          return {
            action: "reassigned",
            truckUnitId: data.truckUnitId,
            route: data.route,
            targetCycles,
            queuePosition,
          };
        }

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO dispatch_assignments
            (shift_id, truck_unit_id, route, status, cycles_completed,
             target_cycles, queue_position, assigned_by)
           VALUES ($1, $2, $3, 'Queued', 0, $4, $5, $6)
           RETURNING id`,
          [
            shiftId,
            data.truckUnitId,
            data.route,
            targetCycles,
            queuePosition,
            auth.user.id,
          ]
        );
        await writeAudit(
          client,
          auth.user,
          "dispatch.assigned",
          "dispatch_assignment",
          `${shiftId}:${data.truckUnitId}`,
          {
            assignmentId: String(inserted.rows[0]?.id ?? ""),
            truckUnitId: data.truckUnitId,
            route: data.route,
            targetCycles,
            queuePosition,
          }
        );
        return {
          action: "assigned",
          truckUnitId: data.truckUnitId,
          route: data.route,
          targetCycles,
          queuePosition,
        };
      });
      return NextResponse.json({ ok: true, ...outcome });
    }

    if (data.action === "unassign") {
      const outcome = await withTransaction(async (client) => {
        const deleted = await client.query<{
          id: string;
          route: string;
          status: string;
          cycles_completed: number;
          target_cycles: number;
          queue_position: number;
        }>(
          `DELETE FROM dispatch_assignments
            WHERE shift_id = $1 AND truck_unit_id = $2
            RETURNING id, route, status, cycles_completed, target_cycles, queue_position`,
          [shiftId, data.truckUnitId]
        );
        const row = deleted.rows[0];
        if (!row) {
          throw new ApiError(
            404,
            "Truck is not assigned on the selected shift."
          );
        }
        await writeAudit(
          client,
          auth.user,
          "dispatch.unassigned",
          "dispatch_assignment",
          `${shiftId}:${data.truckUnitId}`,
          {
            assignmentId: String(row.id),
            truckUnitId: data.truckUnitId,
            previousRoute: row.route,
            previousStatus: row.status,
            previousCyclesCompleted: Number(row.cycles_completed),
            previousTargetCycles: Number(row.target_cycles),
            previousQueuePosition: Number(row.queue_position),
          }
        );
        return {
          action: "unassigned",
          truckUnitId: data.truckUnitId,
          previousRoute: row.route,
        };
      });
      return NextResponse.json({ ok: true, ...outcome });
    }

    const outcome = await withTransaction(async (client) => {
      const current = await client.query<{
        id: string;
        route: string;
        status: DispatchStatus;
        cycles_completed: number;
        target_cycles: number;
      }>(
        `SELECT id, route, status, cycles_completed, target_cycles
           FROM dispatch_assignments
          WHERE shift_id = $1 AND truck_unit_id = $2
          FOR UPDATE`,
        [shiftId, data.truckUnitId]
      );
      const row = current.rows[0];
      if (!row) {
        throw new ApiError(
          404,
          "Truck is not assigned on the selected shift."
        );
      }
      const next = advanceDispatchAssignment({
        status: row.status,
        cyclesCompleted: Number(row.cycles_completed),
      });
      await client.query(
        `UPDATE dispatch_assignments
            SET status = $2,
                cycles_completed = $3,
                updated_at = now()
          WHERE id = $1`,
        [row.id, next.status, next.cyclesCompleted]
      );
      await writeAudit(
        client,
        auth.user,
        "dispatch.advanced",
        "dispatch_assignment",
        `${shiftId}:${data.truckUnitId}`,
        {
          assignmentId: String(row.id),
          truckUnitId: data.truckUnitId,
          route: row.route,
          fromStatus: row.status,
          toStatus: next.status,
          cyclesCompleted: next.cyclesCompleted,
          targetCycles: Number(row.target_cycles),
          cycleCompleted: next.cycleCompleted,
        }
      );
      return {
        action: "advanced",
        truckUnitId: data.truckUnitId,
        route: row.route,
        fromStatus: row.status,
        ...next,
      };
    });
    return NextResponse.json({ ok: true, ...outcome });
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      return NextResponse.json(
        { error: "Truck was assigned by another user at the same time." },
        { status: 409 }
      );
    }
    return apiErrorResponse(error);
  }
}
