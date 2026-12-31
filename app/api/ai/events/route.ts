import { connection, NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guard";
import { query } from "@/lib/db/client";

interface SummaryRow {
  total: number;
  refusals: number;
  helpful_yes: number;
  feedback_count: number;
  avg_latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  actors: number;
}

interface IntentRow {
  intent: string | null;
  count: number;
  refusals: number;
  helpful_yes: number;
  feedback_count: number;
}

interface EventRow {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  route: string;
  question: string;
  intent: string | null;
  provider: string;
  model: string | null;
  answer: string;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  refusal: boolean;
  helpful: boolean | null;
  feedback_comment: string | null;
  created_at: Date;
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requirePermission(request, "ai_governance:view");
  if (auth.error) return auth.error;
  try {
    const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? 50);
    const limit = Number.isFinite(limitParam)
      ? Math.min(100, Math.max(1, Math.round(limitParam)))
      : 50;

    const [summaryResult, intentResult, eventsResult] = await Promise.all([
      query<SummaryRow>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE refusal)::int AS refusals,
                count(*) FILTER (WHERE helpful = true)::int AS helpful_yes,
                count(*) FILTER (WHERE helpful IS NOT NULL)::int AS feedback_count,
                COALESCE(ROUND(AVG(latency_ms))::int, 0) AS avg_latency_ms,
                COALESCE(SUM(tokens_in), 0)::int AS tokens_in,
                COALESCE(SUM(tokens_out), 0)::int AS tokens_out,
                COALESCE(SUM(cost_usd), 0)::float AS cost_usd,
                count(DISTINCT actor_id)::int AS actors
           FROM ai_events`
      ),
      query<IntentRow>(
        `SELECT intent,
                count(*)::int AS count,
                count(*) FILTER (WHERE refusal)::int AS refusals,
                count(*) FILTER (WHERE helpful = true)::int AS helpful_yes,
                count(*) FILTER (WHERE helpful IS NOT NULL)::int AS feedback_count
           FROM ai_events
          GROUP BY intent
          ORDER BY count DESC, intent ASC`
      ),
      query<EventRow>(
        `SELECT e.id, e.actor_id, u.name AS actor_name, u.role AS actor_role,
                e.route, e.question, e.intent, e.provider, e.model, e.answer,
                e.latency_ms, e.tokens_in, e.tokens_out, e.cost_usd,
                e.refusal, e.helpful, e.feedback_comment, e.created_at
           FROM ai_events e
           LEFT JOIN users u ON u.id = e.actor_id
          ORDER BY e.created_at DESC, e.id DESC
          LIMIT $1`,
        [limit]
      ),
    ]);

    const summaryRow = summaryResult[0] ?? {
      total: 0,
      refusals: 0,
      helpful_yes: 0,
      feedback_count: 0,
      avg_latency_ms: 0,
      tokens_in: 0,
      tokens_out: 0,
      cost_usd: 0,
      actors: 0,
    };

    return NextResponse.json({
      summary: {
        total: summaryRow.total,
        refusals: summaryRow.refusals,
        refusalRate:
          summaryRow.total > 0
            ? Number(((summaryRow.refusals / summaryRow.total) * 100).toFixed(1))
            : 0,
        helpfulYes: summaryRow.helpful_yes,
        feedbackCount: summaryRow.feedback_count,
        helpfulRate:
          summaryRow.feedback_count > 0
            ? Number(
                ((summaryRow.helpful_yes / summaryRow.feedback_count) * 100).toFixed(
                  1
                )
              )
            : null,
        avgLatencyMs: summaryRow.avg_latency_ms,
        tokensIn: summaryRow.tokens_in,
        tokensOut: summaryRow.tokens_out,
        costUsd: Number(summaryRow.cost_usd),
        actors: summaryRow.actors,
      },
      intents: intentResult.map((row) => ({
        intent: row.intent ?? "unknown",
        count: row.count,
        refusals: row.refusals,
        helpfulYes: row.helpful_yes,
        feedbackCount: row.feedback_count,
      })),
      events: eventsResult.map((row) => ({
        id: Number(row.id),
        actorId: row.actor_id,
        actorName: row.actor_name,
        actorRole: row.actor_role,
        route: row.route,
        question: row.question,
        intent: row.intent,
        provider: row.provider,
        model: row.model,
        answer: row.answer,
        latencyMs: row.latency_ms,
        tokensIn: row.tokens_in,
        tokensOut: row.tokens_out,
        costUsd: Number(row.cost_usd),
        refusal: row.refusal,
        helpful: row.helpful,
        feedbackComment: row.feedback_comment,
        createdAt: row.created_at.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Unexpected server error" },
      { status: 500 }
    );
  }
}
