import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { listShiftHandovers } from "@/lib/db/handover";
import { buildOpsState } from "@/lib/db/ops-state";
import type { ShiftId } from "@/lib/fleet-data";
import {
  canAcknowledgeHandover,
  canPublishHandover,
  headlineFromHandoverReport,
  validateHandoverAcknowledge,
  validateHandoverNote,
  witaDateString,
  type HandoverStatus,
} from "@/lib/handover";
import { ROLE_LABELS } from "@/lib/rbac";
import { buildHandoverReport } from "@/lib/reporting";

const shiftSchema = z.enum(["day", "night"]);

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("publish"),
    shiftId: shiftSchema,
    note: z.string().max(4000).default(""),
  }),
  z.object({
    action: z.literal("acknowledge"),
    id: z
      .union([z.string(), z.number()])
      .transform((value) => String(value))
      .refine((value) => /^\d{1,20}$/.test(value), "Invalid handover id."),
    note: z.string().max(2000).default(""),
  }),
]);

function reportDateString(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  const parsed = shiftSchema.safeParse(
    request.nextUrl.searchParams.get("shift") ?? "day"
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose a valid handover shift." },
      { status: 400 }
    );
  }
  const shiftId = parsed.data as ShiftId;
  try {
    const handovers = await listShiftHandovers(shiftId);
    return NextResponse.json({
      shiftId,
      today: witaDateString(),
      handovers,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid handover action.");
    }
    const data = parsed.data;

    if (data.action === "publish") {
      if (!canPublishHandover(auth.user.role)) {
        return NextResponse.json(
          { error: `Role ${auth.user.role} cannot perform port:update` },
          { status: 403 }
        );
      }
      const noteError = validateHandoverNote(data.note);
      if (noteError) throw new ApiError(400, noteError);
      const note = data.note.trim();
      const shiftId = data.shiftId as ShiftId;
      const generatedAt = new Date().toISOString();
      const reportDate = witaDateString(new Date(generatedAt));
      const state = await buildOpsState();
      const report = buildHandoverReport(state, {
        shiftId,
        generatedAt,
        preparedBy: {
          name: auth.user.name,
          roleLabel: ROLE_LABELS[auth.user.role],
        },
      });
      const headline = headlineFromHandoverReport(report);

      const outcome = await withTransaction(async (client) => {
        const activeResult = await client.query<{
          id: string;
          status: HandoverStatus;
        }>(
          `SELECT id, status
             FROM shift_handovers
            WHERE shift_id = $1
              AND report_date = $2
              AND status IN ('Published', 'Acknowledged')
            FOR UPDATE`,
          [shiftId, reportDate]
        );
        const activeRows = activeResult.rows;
        if (activeRows.some((row) => row.status === "Acknowledged")) {
          throw new ApiError(
            409,
            "This shift's handover is already acknowledged and locked. Publish a fresh snapshot for a new shift or date instead."
          );
        }
        const previous = activeRows.find((row) => row.status === "Published");
        if (previous) {
          await client.query(
            `UPDATE shift_handovers SET status = 'Superseded' WHERE id = $1`,
            [previous.id]
          );
        }
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO shift_handovers
            (shift_id, report_date, status, coal_mt, target_mt, attainment_pct,
             gap_mt, risk_count, open_action_count, snapshot, prepared_note,
             prepared_by, prepared_at, supersedes_id)
           VALUES ($1, $2, 'Published', $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
           RETURNING id`,
          [
            shiftId,
            reportDate,
            headline.coalMT,
            headline.targetMT,
            headline.attainmentPct,
            headline.gapMT,
            headline.riskCount,
            headline.openActionCount,
            JSON.stringify(report),
            note,
            auth.user.id,
            generatedAt,
            previous?.id ?? null,
          ]
        );
        const handoverId = String(inserted.rows[0]?.id ?? "");
        if (previous) {
          await writeAudit(
            client,
            auth.user,
            "handover.superseded",
            "shift_handover",
            String(previous.id),
            {
              handoverId: String(previous.id),
              supersededBy: handoverId,
              shiftId,
              reportDate,
            }
          );
        }
        await writeAudit(
          client,
          auth.user,
          "handover.published",
          "shift_handover",
          handoverId,
          {
            handoverId,
            shiftId,
            reportDate,
            coalMT: headline.coalMT,
            targetMT: headline.targetMT,
            gapMT: headline.gapMT,
            riskCount: headline.riskCount,
            openActionCount: headline.openActionCount,
            supersedesId: previous?.id ? String(previous.id) : null,
            noteLength: note.length,
          }
        );
        return {
          handoverId,
          shiftId,
          reportDate,
          status: "Published",
          supersedesId: previous?.id ? String(previous.id) : null,
        };
      });
      return NextResponse.json({ ok: true, ...outcome }, { status: 201 });
    }

    if (!canAcknowledgeHandover(auth.user.role)) {
      return NextResponse.json(
        { error: `Role ${auth.user.role} cannot perform trip:create` },
        { status: 403 }
      );
    }
    const note = data.note.trim();
    const outcome = await withTransaction(async (client) => {
      const rowResult = await client.query<{
        id: string;
        shift_id: string;
        report_date: Date | string;
        status: HandoverStatus;
        prepared_by: string | null;
      }>(
        `SELECT id, shift_id, to_char(report_date, 'YYYY-MM-DD') AS report_date, status, prepared_by
           FROM shift_handovers
          WHERE id = $1
          FOR UPDATE`,
        [data.id]
      );
      const row = rowResult.rows[0];
      if (!row) throw new ApiError(404, "Handover not found.");
      if (row.status === "Acknowledged") {
        throw new ApiError(
          409,
          "Handover is already acknowledged and locked."
        );
      }
      const issue = validateHandoverAcknowledge({
        status: row.status,
        preparedById: row.prepared_by,
        actorId: auth.user.id,
        note,
      });
      if (issue) {
        throw new ApiError(400, issue);
      }
      await client.query(
        `UPDATE shift_handovers
            SET status = 'Acknowledged',
                acknowledged_by = $2,
                acknowledged_note = $3,
                acknowledged_at = now()
          WHERE id = $1`,
        [row.id, auth.user.id, note.length > 0 ? note : null]
      );
      const reportDate = reportDateString(row.report_date);
      await writeAudit(
        client,
        auth.user,
        "handover.acknowledged",
        "shift_handover",
        String(row.id),
        {
          handoverId: String(row.id),
          shiftId: row.shift_id,
          reportDate,
          preparedById: row.prepared_by,
          noteLength: note.length,
        }
      );
      return {
        handoverId: String(row.id),
        shiftId: row.shift_id,
        reportDate,
        status: "Acknowledged",
      };
    });
    return NextResponse.json({ ok: true, ...outcome });
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      return NextResponse.json(
        {
          error:
            "Another handover was published at the same time. Refresh and try again.",
        },
        { status: 409 }
      );
    }
    return apiErrorResponse(error);
  }
}
