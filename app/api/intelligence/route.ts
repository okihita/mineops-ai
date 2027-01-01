import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { query } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";
import { SHIFTS, type ShiftId } from "@/lib/fleet-data";
import {
  INTELLIGENCE_MODEL,
  buildOpsIntelligence,
} from "@/lib/ops-intelligence";

const shiftSchema = z.enum(["day", "night"]);

function parseShift(value: string | null): ShiftId {
  const parsed = shiftSchema.safeParse(value ?? "day");
  if (!parsed.success) {
    throw new ApiError(400, "Choose a valid shift.");
  }
  return parsed.data;
}

async function compute(shiftId: ShiftId) {
  const state = await buildOpsState();
  return buildOpsIntelligence({
    shiftId,
    units: state.unitsByShift[shiftId],
    workOrders: state.workOrders,
    fieldChecks: state.fieldChecks,
    dieselPrice: state.dieselPrice,
  });
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const shiftId = parseShift(request.nextUrl.searchParams.get("shift"));
    const intelligence = await compute(shiftId);
    return NextResponse.json({
      shiftId,
      generatedAt: new Date().toISOString(),
      intelligence,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const startedAt = Date.now();
    const body = await request.json().catch(() => ({}));
    const parsed = z.object({ shiftId: shiftSchema }).safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid shift.");
    }
    const shiftId = parsed.data.shiftId;
    const intelligence = await compute(shiftId);
    const latencyMs = Math.max(0, Date.now() - startedAt);

    try {
      await query(
        `INSERT INTO ai_events
          (actor_id, route, question, intent, provider, model, answer, latency_ms, tokens_in, tokens_out, cost_usd, refusal)
         VALUES ($1, 'intelligence', $2, 'ops_intelligence', 'local', $3, $4, $5, 0, 0, 0, false)`,
        [
          auth.user.id,
          `Operations intelligence assessment · ${SHIFTS[shiftId].label}`,
          INTELLIGENCE_MODEL,
          intelligence.brief.slice(0, 4000),
          latencyMs,
        ]
      );
    } catch (error) {
      console.error("Failed to log ai_event for intelligence", error);
    }

    return NextResponse.json({
      shiftId,
      generatedAt: new Date().toISOString(),
      intelligence,
      logged: true,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
