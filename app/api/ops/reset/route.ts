import { NextRequest, NextResponse } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { getPool, query } from "@/lib/db/client";
import { seedDatabase } from "@/lib/db/seed";
import { buildOpsState } from "@/lib/db/ops-state";

export async function POST(request: NextRequest) {
  const auth = await requirePermission(request, "demo:reset");
  if (auth.error) return auth.error;
  try {
    const recent = await query<{ created_at: Date }>(
      `SELECT created_at FROM audit_log WHERE action = 'demo.reset' ORDER BY created_at DESC LIMIT 1`
    );
    if (recent[0]) {
      const elapsed = Date.now() - new Date(recent[0].created_at).getTime();
      if (elapsed < 10_000) {
        throw new ApiError(429, "Reset was just run. Wait a few seconds and try again.");
      }
    }

    await seedDatabase(getPool());
    await writeAudit(null, auth.user, "demo.reset", "demo_dataset", "seed");
    return NextResponse.json({ state: await buildOpsState() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
