import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse, ApiError } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { getActiveDieselPrice, withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";

const tripSchema = z.object({
  shiftId: z.enum(["day", "night"]),
  unitId: z.string().min(2).max(24),
  payloadMT: z.number().positive().max(150),
  fuelLiters: z.number().positive().max(2000),
});

export async function POST(request: NextRequest) {
  const auth = await requirePermission(request, "trip:create");
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = tripSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Enter a valid shift, unit, payload and fuel amount.");
    }
    const { shiftId, unitId, payloadMT, fuelLiters } = parsed.data;

    const tripCode = await withTransaction(async (client) => {
      const unit = await client.query<{ status: string }>(
        `SELECT status FROM shift_units WHERE shift_id = $1 AND unit_id = $2 FOR UPDATE`,
        [shiftId, unitId]
      );
      if (unit.rows.length === 0) {
        throw new ApiError(400, "Unit is not assigned to the selected shift.");
      }
      if (unit.rows[0].status === "Maintenance Due") {
        throw new ApiError(400, "Maintenance Due units stay in the workshop and cannot haul.");
      }
      const dieselPrice = await getActiveDieselPrice(client);
      const codeResult = await client.query<{ code: string }>(
        `SELECT 'TRP-M-' || lpad(nextval('trip_manual_seq')::text, 4, '0') AS code`
      );
      const code = codeResult.rows[0].code;

      await client.query(
        `INSERT INTO trips
          (trip_code, shift_id, unit_id, route, payload_mt, fuel_liters, diesel_price_idr, source, created_by)
         SELECT $1, $2, unit_id, route, $3, $4, $5, 'manual', $6
           FROM shift_units
          WHERE shift_id = $2 AND unit_id = $7`,
        [code, shiftId, payloadMT, fuelLiters, dieselPrice, auth.user.id, unitId]
      );
      await client.query(
        `UPDATE shift_units
            SET trips = trips + 1,
                payload_mt = payload_mt + $3,
                fuel_liters = fuel_liters + $4
          WHERE shift_id = $1 AND unit_id = $2`,
        [shiftId, unitId, payloadMT, fuelLiters]
      );
      await writeAudit(client, auth.user, "trip.created", "trip", code, {
        shiftId,
        unitId,
        payloadMT,
        fuelLiters,
        dieselPrice,
      });
      return code;
    });

    return NextResponse.json({
      state: await buildOpsState(),
      tripId: tripCode,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
