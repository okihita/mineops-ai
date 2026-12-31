import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";

const patchSchema = z.object({
  status: z.enum(["Open", "In Progress", "Resolved"]),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requirePermission(request, "work_order:update");
  if (auth.error) return auth.error;
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid work-order status.");
    }
    const status = parsed.data.status;

    await withTransaction(async (client) => {
      const existing = await client.query<{ unit_id: string }>(
        `SELECT unit_id FROM work_orders WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (existing.rows.length === 0) {
        throw new ApiError(404, "Work order not found.");
      }
      await client.query(
        `UPDATE work_orders
            SET status = $2,
                updated_at = now(),
                resolved_at = CASE WHEN $2 = 'Resolved' THEN now() ELSE NULL END
          WHERE id = $1`,
        [id, status]
      );
      await writeAudit(client, auth.user, "work_order.updated", "work_order", id, {
        status,
        unitId: existing.rows[0].unit_id,
      });
    });

    return NextResponse.json({ state: await buildOpsState() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
