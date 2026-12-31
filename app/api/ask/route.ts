import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/guard";
import { query } from "@/lib/db/client";
import { answerOpsQuestion, parseAskRequest } from "@/lib/ops-assistant";

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  try {
    const startedAt = Date.now();
    const body = await req.json().catch(() => ({}));
    const input = parseAskRequest(body);
    const answer = answerOpsQuestion(input);
    const latencyMs = Math.max(0, Date.now() - startedAt);
    const refusal =
      answer.intent === "guard_scope" || answer.intent === "guard_action";

    try {
      await query(
        `INSERT INTO ai_events
          (actor_id, route, question, intent, provider, model, answer, latency_ms, tokens_in, tokens_out, cost_usd, refusal)
         VALUES ($1, 'ask', $2, $3, 'local', 'deterministic-v3', $4, $5, 0, 0, 0, $6)`,
        [
          auth.user.id,
          input.question || "(empty question)",
          answer.intent,
          answer.answer.slice(0, 4000),
          latencyMs,
          refusal,
        ]
      );
    } catch (error) {
      console.error("Failed to log ai_event", error);
    }

    return NextResponse.json(answer);
  } catch {
    return NextResponse.json(
      { error: "Failed to answer the question" },
      { status: 500 }
    );
  }
}
