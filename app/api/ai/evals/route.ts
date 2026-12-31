import { connection, NextRequest, NextResponse } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { query, withTransaction } from "@/lib/db/client";
import { runAiEvalSuite } from "@/lib/ai-eval";

interface EvalRunRow {
  id: number;
  total: number;
  passed: number;
  failed: number;
  pass_rate: number;
  created_at: Date;
  created_by_name: string | null;
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requirePermission(request, "ai_governance:view");
  if (auth.error) return auth.error;
  try {
    const live = runAiEvalSuite();
    const latestResult = await query<EvalRunRow>(
      `SELECT r.id, r.total, r.passed, r.failed, r.pass_rate::float AS pass_rate,
              r.created_at, u.name AS created_by_name
         FROM ai_eval_runs r
         LEFT JOIN users u ON u.id = r.created_by
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT 1`
    );
    const latestRow = latestResult[0] ?? null;
    return NextResponse.json({
      live,
      latest: latestRow
        ? {
            id: Number(latestRow.id),
            total: latestRow.total,
            passed: latestRow.passed,
            failed: latestRow.failed,
            passRate: Number(latestRow.pass_rate),
            createdAt: latestRow.created_at.toISOString(),
            createdByName: latestRow.created_by_name,
          }
        : null,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requirePermission(request, "ai:evaluate");
  if (auth.error) return auth.error;
  try {
    const result = runAiEvalSuite();
    if (result.total <= 0) {
      throw new ApiError(500, "Evaluation suite has no cases.");
    }
    const run = await withTransaction(async (client) => {
      const inserted = await client.query<{
        id: number;
        created_at: Date;
      }>(
        `INSERT INTO ai_eval_runs (total, passed, failed, pass_rate, results, created_by)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id, created_at`,
        [
          result.total,
          result.passed,
          result.failed,
          result.passRate,
          JSON.stringify(result.cases),
          auth.user.id,
        ]
      );
      const row = inserted.rows[0];
      await writeAudit(client, auth.user, "ai.eval_run", "ai_eval_run", String(row.id), {
        total: result.total,
        passed: result.passed,
        passRate: result.passRate,
      });
      return row;
    });

    return NextResponse.json({
      run: {
        id: Number(run.id),
        total: result.total,
        passed: result.passed,
        failed: result.failed,
        passRate: result.passRate,
        createdAt: run.created_at.toISOString(),
        createdByName: auth.user.name,
      },
      result,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
