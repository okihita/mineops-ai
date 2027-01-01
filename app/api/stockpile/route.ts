import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission, requireUser } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";
import {
  listQualitySamples,
  listStockpileMovements,
} from "@/lib/db/stockpile";
import {
  ADJUSTMENT_REASONS,
  buildStockpileSnapshot,
  validateStockpileAdjustment,
  type StockpileWindow,
} from "@/lib/stockpile";

const windowSchema = z.enum(["7", "14", "30"]);

const adjustmentSchema = z.object({
  deltaMT: z.number().finite(),
  reason: z.enum(ADJUSTMENT_REASONS),
  note: z.string().trim().max(500),
});

async function loadSnapshot(days: StockpileWindow) {
  const [state, movements, qualitySamples] = await Promise.all([
    buildOpsState(),
    listStockpileMovements(),
    listQualitySamples(),
  ]);
  return buildStockpileSnapshot({
    movements,
    qualitySamples,
    metrics: state.portMetrics,
    windowDays: days,
    generatedAt: new Date().toISOString(),
  });
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  const parsed = windowSchema.safeParse(
    request.nextUrl.searchParams.get("days") ?? "30"
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose a valid stockpile window." },
      { status: 400 }
    );
  }
  try {
    const snapshot = await loadSnapshot(Number(parsed.data) as StockpileWindow);
    return NextResponse.json(snapshot);
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const auth = await requirePermission(request, "port:update");
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = adjustmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid stockpile adjustment.");
    }

    let nextStockpileMT = 0;
    let movementId = "";
    await withTransaction(async (client) => {
      const portResult = await client.query<{
        id: number;
        stockpile_mt: string;
      }>(
        `SELECT id, stockpile_mt
           FROM port_metrics
          ORDER BY id
          LIMIT 1
          FOR UPDATE`
      );
      const row = portResult.rows[0];
      if (!row) {
        throw new ApiError(500, "Port metrics row is missing.");
      }
      const currentStockpileMT = Number(row.stockpile_mt);
      const validation = validateStockpileAdjustment({
        deltaMT: parsed.data.deltaMT,
        note: parsed.data.note,
        stockpileMT: currentStockpileMT,
      });
      if (!validation.ok) {
        throw new ApiError(400, validation.error);
      }
      nextStockpileMT = validation.nextStockpileMT;

      await client.query(
        `UPDATE port_metrics
            SET stockpile_mt = $2,
                updated_at = now()
          WHERE id = $1`,
        [row.id, nextStockpileMT]
      );
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO stockpile_movements
          (occurred_at, movement_type, reference, description, quantity_mt,
           balance_after_mt, source, recorded_by)
         VALUES (now(), 'Adjustment', $1, $2, $3, $4, 'manual', $5)
         RETURNING id`,
        [
          parsed.data.reason,
          validation.note,
          validation.deltaMT,
          nextStockpileMT,
          auth.user.id,
        ]
      );
      movementId = String(inserted.rows[0]?.id ?? "");
      await writeAudit(
        client,
        auth.user,
        "stockpile.adjusted",
        "stockpile",
        movementId,
        {
          reference: parsed.data.reason,
          note: validation.note,
          deltaMT: validation.deltaMT,
          previousStockpileMT: currentStockpileMT,
          nextStockpileMT,
        }
      );
    });

    return NextResponse.json({
      ok: true,
      movementId,
      stockpileMT: nextStockpileMT,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
