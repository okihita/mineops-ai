import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import {
  SHIPMENT_DESTINATIONS,
  SHIPMENT_JETTIES,
  buildNewShipment,
} from "@/lib/shipment";
import type { ShipmentStatus } from "@/lib/ops-store";

const bodySchema = z.object({
  bargeName: z.string().min(1).max(120),
  tugName: z.string().min(1).max(120),
  jetty: z.enum(SHIPMENT_JETTIES),
  destination: z.enum(SHIPMENT_DESTINATIONS),
  coalMT: z.number().finite(),
  qualityGAR: z.number().finite(),
  moisturePct: z.number().finite(),
  ashPct: z.number().finite(),
  sulphurPct: z.number().finite(),
  laycanStart: z.string().min(1).max(20),
  laycanEnd: z.string().min(1).max(20),
  remarks: z.string().max(800).default(""),
});

export async function POST(request: NextRequest) {
  await connection();
  const auth = await requirePermission(request, "port:update");
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        "Enter a valid barge name, tug, jetty, destination, cargo, quality and laycan window."
      );
    }
    const data = parsed.data;

    const shipment = await withTransaction(async (client) => {
      await client.query(
        "LOCK TABLE barge_shipments IN SHARE ROW EXCLUSIVE MODE"
      );
      const existing = await client.query<{
        id: string;
        barge_name: string;
        status: ShipmentStatus;
      }>(
        `SELECT id, barge_name, status FROM barge_shipments ORDER BY id`
      );
      const validation = buildNewShipment(
        {
          bargeName: data.bargeName,
          tugName: data.tugName,
          jetty: data.jetty,
          destination: data.destination,
          coalMT: data.coalMT,
          qualityGAR: data.qualityGAR,
          ashPct: data.ashPct,
          moisturePct: data.moisturePct,
          sulphurPct: data.sulphurPct,
          laycanStart: data.laycanStart,
          laycanEnd: data.laycanEnd,
          remarks: data.remarks,
        },
        existing.rows.map((row) => String(row.id)),
        existing.rows
          .filter((row) => row.status !== "Transshipped")
          .map((row) => row.barge_name)
      );
      if (!validation.ok) throw new ApiError(400, validation.error);
      const plan = validation.shipment;
      await client.query(
        `INSERT INTO barge_shipments
          (id, barge_name, tug_name, jetty, destination, coal_mt, quality_gar,
           ash_pct, moisture_pct, sulphur_pct, status, laycan_start, laycan_end,
           demurrage_usd, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          plan.id,
          plan.bargeName,
          plan.tugName,
          plan.jetty,
          plan.destination,
          plan.coalMT,
          plan.qualityGAR,
          plan.ashPct,
          plan.moisturePct,
          plan.sulphurPct,
          plan.status,
          plan.laycanStart,
          plan.laycanEnd,
          plan.demurrageUSD,
          plan.remarks,
        ]
      );
      await writeAudit(
        client,
        auth.user,
        "shipment.created",
        "barge_shipment",
        plan.id,
        {
          shipmentId: plan.id,
          bargeName: plan.bargeName,
          tugName: plan.tugName,
          jetty: plan.jetty,
          destination: plan.destination,
          coalMT: plan.coalMT,
          qualityGAR: plan.qualityGAR,
          laycanStart: plan.laycanStart,
          laycanEnd: plan.laycanEnd,
          status: plan.status,
        }
      );
      return plan;
    });

    return NextResponse.json({ ok: true, shipment }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
