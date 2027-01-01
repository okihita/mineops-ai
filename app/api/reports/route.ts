import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { buildOpsState } from "@/lib/db/ops-state";
import { ROLE_LABELS } from "@/lib/rbac";
import {
  buildHandoverReport,
  buildPerformanceReport,
  type PerformanceShiftFilter,
  type PerformanceWindow,
} from "@/lib/reporting";

const querySchema = z.object({
  window: z.enum(["7", "30"]).default("7"),
  shift: z.enum(["all", "day", "night"]).default("all"),
  handoverShift: z.enum(["day", "night"]).default("day"),
});

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const parsed = querySchema.safeParse({
      window: request.nextUrl.searchParams.get("window") ?? undefined,
      shift: request.nextUrl.searchParams.get("shift") ?? undefined,
      handoverShift:
        request.nextUrl.searchParams.get("handoverShift") ?? undefined,
    });
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid report filter.");
    }
    const windowDays = Number(parsed.data.window) as PerformanceWindow;
    const shiftFilter = parsed.data.shift as PerformanceShiftFilter;
    const handoverShift = parsed.data.handoverShift as "day" | "night";

    const state = await buildOpsState();
    const generatedAt = new Date().toISOString();
    const performance = buildPerformanceReport(state.dailyKpis, {
      windowDays,
      shift: shiftFilter,
    });
    const handover = buildHandoverReport(state, {
      shiftId: handoverShift,
      generatedAt,
      preparedBy: {
        name: auth.user.name,
        roleLabel: ROLE_LABELS[auth.user.role],
      },
    });

    return NextResponse.json({
      generatedAt,
      filters: { windowDays, shift: shiftFilter, handoverShift },
      performance,
      handover,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
