import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";

const patchSchema = z.object({
  status: z.enum(["Verified", "Closed"]),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requirePermission(request, "field_check:verify");
  if (auth.error) return auth.error;
  try {
    const { id } = await params;
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) {
      throw new ApiError(404, "Field check not found.");
    }
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose Verified or Closed.");
    }
    const nextStatus = parsed.data.status;

    await withTransaction(async (client) => {
      const existing = await client.query<{
        check_code: string;
        status: string;
        unit_id: string;
      }>(
        `SELECT check_code, status, unit_id FROM field_checks WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const row = existing.rows[0];
      if (!row) throw new ApiError(404, "Field check not found.");
      if (row.status === "Closed") {
        throw new ApiError(400, "Closed field checks cannot be changed.");
      }
      if (nextStatus === "Closed" && row.status === "Open") {
        throw new ApiError(400, "Verify the field check before closing it.");
      }
      if (nextStatus === "Verified" && row.status === "Verified") {
        throw new ApiError(400, "Field check is already verified.");
      }
      await client.query(
        `UPDATE field_checks
            SET status = $2, verified_by = $3, verified_at = now()
          WHERE id = $1`,
        [id, nextStatus, auth.user.id]
      );
      await writeAudit(
        client,
        auth.user,
        "field_check.verified",
        "field_check",
        row.check_code,
        { status: nextStatus, unitId: row.unit_id, previousStatus: row.status }
      );
    });

    return NextResponse.json({ state: await buildOpsState() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
