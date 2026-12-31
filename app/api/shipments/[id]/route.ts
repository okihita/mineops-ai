import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";
import type { ShipmentStatus } from "@/lib/ops-store";

const patchSchema = z.object({
  status: z.enum(["Loading", "Sailed", "At anchorage", "Transshipped"]),
});

const NEXT_STATUS: Record<ShipmentStatus, ShipmentStatus | null> = {
  Loading: "Sailed",
  Sailed: "At anchorage",
  "At anchorage": "Transshipped",
  Transshipped: null,
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requirePermission(request, "port:update");
  if (auth.error) return auth.error;
  try {
    const { id } = await params;
    const parsedId = z
      .string()
      .regex(/^[A-Za-z0-9-]{2,40}$/)
      .safeParse(id);
    if (!parsedId.success) {
      throw new ApiError(404, "Shipment not found.");
    }
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid shipment status.");
    }
    const nextStatus = parsed.data.status;

    await withTransaction(async (client) => {
      const existing = await client.query<{
        barge_name: string;
        status: ShipmentStatus;
      }>(
        `SELECT barge_name, status FROM barge_shipments WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const row = existing.rows[0];
      if (!row) throw new ApiError(404, "Shipment not found.");
      const expected = NEXT_STATUS[row.status];
      if (!expected) {
        throw new ApiError(400, "This barge has already been transshipped.");
      }
      if (nextStatus !== expected) {
        throw new ApiError(
          400,
          `Barge ${row.barge_name} is ${row.status}; the next valid status is ${expected}.`
        );
      }
      await client.query(
        `UPDATE barge_shipments SET status = $2, updated_at = now() WHERE id = $1`,
        [id, nextStatus]
      );
      await writeAudit(
        client,
        auth.user,
        "shipment.status_updated",
        "barge_shipment",
        row.barge_name,
        { shipmentId: id, previousStatus: row.status, status: nextStatus }
      );
    });

    return NextResponse.json({ state: await buildOpsState() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
