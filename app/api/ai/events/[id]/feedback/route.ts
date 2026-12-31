import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";

const bodySchema = z.object({
  helpful: z.boolean(),
  comment: z.string().trim().max(300).optional().default(""),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const { id } = await params;
    const eventId = Number(id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      throw new ApiError(404, "AI event not found.");
    }
    const body = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose helpful or not helpful.");
    }
    const { helpful, comment } = parsed.data;

    await withTransaction(async (client) => {
      const updated = await client.query<{ id: number; intent: string | null }>(
        `UPDATE ai_events
            SET helpful = $2, feedback_comment = $3
          WHERE id = $1
          RETURNING id, intent`,
        [eventId, helpful, comment || null]
      );
      if (!updated.rows[0]) {
        throw new ApiError(404, "AI event not found.");
      }
      await writeAudit(client, auth.user, "ai.feedback_recorded", "ai_event", String(eventId), {
        helpful,
        intent: updated.rows[0].intent,
        hasComment: comment.length > 0,
      });
    });

    return NextResponse.json({ id: eventId, helpful, comment });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
