import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";

const createSchema = z.object({
  unitId: z.string().min(2).max(24),
  priority: z.enum(["Critical", "High", "Routine"]),
  issue: z.string().trim().min(5).max(500),
  assignedTo: z.string().trim().max(80).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requirePermission(request, "work_order:create");
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Enter a unit, priority and issue (at least 5 characters).");
    }
    const { unitId, priority, issue, assignedTo } = parsed.data;

    const orderId = await withTransaction(async (client) => {
      const unit = await client.query(
        `SELECT 1 FROM shift_units WHERE unit_id = $1 LIMIT 1`,
        [unitId]
      );
      if (unit.rows.length === 0) {
        throw new ApiError(400, "Select a unit from the fleet.");
      }
      const idResult = await client.query<{ id: string }>(
        `SELECT 'WO-' || nextval('work_order_seq')::text AS id`
      );
      const id = idResult.rows[0].id;
      await client.query(
        `INSERT INTO work_orders
          (id, unit_id, priority, issue, assigned_to, status, created_by)
         VALUES ($1,$2,$3,$4,$5,'Open',$6)`,
        [id, unitId, priority, issue, assignedTo || "Workshop team", auth.user.id]
      );
      await writeAudit(client, auth.user, "work_order.created", "work_order", id, {
        unitId,
        priority,
      });
      return id;
    });

    return NextResponse.json({
      state: await buildOpsState(),
      workOrderId: orderId,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
