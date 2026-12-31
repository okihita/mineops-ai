import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";

const priceSchema = z.object({
  price: z.coerce.number().finite().min(5000, "Price is too low").max(100000, "Price is too high"),
});

export async function PUT(request: NextRequest) {
  const auth = await requirePermission(request, "settings:update");
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = priceSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Enter a diesel price between Rp 5,000 and Rp 100,000 per litre.");
    }
    const price = Math.round(parsed.data.price);

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO fuel_prices (price_idr_per_litre, effective_from, created_by)
         VALUES ($1, now(), $2)`,
        [price, auth.user.id]
      );
      await writeAudit(client, auth.user, "fuel_price.updated", "fuel_price", String(price), {
        price_idr_per_litre: price,
      });
    });

    return NextResponse.json({ state: await buildOpsState() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
