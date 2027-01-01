import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";
import {
  listWeighbridgeBatches,
  listWeighbridgeTickets,
} from "@/lib/db/weighbridge";
import { can } from "@/lib/rbac";
import {
  WEIGHBRIDGE_MAX_IMPORT_ROWS,
  buildWeighbridgeSnapshot,
  validateWeighbridgeBatch,
  type WeighbridgeIssue,
} from "@/lib/weighbridge";

const rawTicketSchema = z.object({
  ticketNo: z.string().max(80),
  occurredAt: z.string().max(64),
  shiftId: z.string().max(16),
  unitId: z.string().max(24),
  route: z.string().max(160),
  destination: z.string().max(40),
  grossMT: z.union([z.number().finite(), z.string().max(24)]),
  tareMT: z.union([z.number().finite(), z.string().max(24)]),
});

const bodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("manual"),
    ticket: rawTicketSchema,
  }),
  z.object({
    mode: z.literal("import"),
    filename: z.string().trim().min(1).max(160),
    tickets: z
      .array(rawTicketSchema)
      .min(1)
      .max(WEIGHBRIDGE_MAX_IMPORT_ROWS),
  }),
]);

function roundMT(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const [state, tickets, batches] = await Promise.all([
      buildOpsState(),
      listWeighbridgeTickets(),
      listWeighbridgeBatches(),
    ]);
    return NextResponse.json(
      buildWeighbridgeSnapshot({
        tickets,
        batches,
        metrics: state.portMetrics,
        generatedAt: new Date().toISOString(),
      })
    );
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
      throw new ApiError(
        400,
        "Provide a manual ticket or a CSV batch of 1–500 valid rows."
      );
    }

    if (parsed.data.mode === "manual") {
      if (!can(auth.user.role, "trip:create")) {
        return NextResponse.json(
          { error: `Role ${auth.user.role} cannot perform trip:create` },
          { status: 403 }
        );
      }
      const validation = validateWeighbridgeBatch([parsed.data.ticket]);
      if (validation.issues.length > 0 || !validation.normalized[0]) {
        return NextResponse.json(
          {
            error:
              validation.issues[0]?.message ??
              "Ticket details are invalid.",
            errors: validation.issues,
          },
          { status: 400 }
        );
      }
      const ticket = validation.normalized[0];
      const outcome = await withTransaction(async (client) => {
        const existing = await client.query<{ id: string }>(
          `SELECT id FROM weighbridge_tickets WHERE ticket_no = $1`,
          [ticket.ticketNo]
        );
        if (existing.rows.length > 0) {
          return { ok: false as const };
        }
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO weighbridge_tickets
            (ticket_no, occurred_at, shift_id, unit_id, route, destination,
             gross_mt, tare_mt, net_mt, source, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'manual', $10)
           RETURNING id`,
          [
            ticket.ticketNo,
            ticket.occurredAt,
            ticket.shiftId,
            ticket.unitId,
            ticket.route,
            ticket.destination,
            ticket.grossMT,
            ticket.tareMT,
            ticket.netMT,
            auth.user.id,
          ]
        );
        const ticketId = String(inserted.rows[0]?.id ?? "");
        await writeAudit(
          client,
          auth.user,
          "weighbridge.ticket_logged",
          "weighbridge_ticket",
          ticket.ticketNo,
          {
            ticketId,
            occurredAt: ticket.occurredAt,
            shiftId: ticket.shiftId,
            unitId: ticket.unitId,
            route: ticket.route,
            destination: ticket.destination,
            grossMT: ticket.grossMT,
            tareMT: ticket.tareMT,
            netMT: ticket.netMT,
          }
        );
        return {
          ok: true as const,
          ticketId,
          ticketNo: ticket.ticketNo,
          netMT: ticket.netMT,
        };
      });
      if (!outcome.ok) {
        return NextResponse.json(
          {
            error: `Ticket ${ticket.ticketNo} already exists in the weighbridge register.`,
          },
          { status: 409 }
        );
      }
      return NextResponse.json(outcome, { status: 201 });
    }

    if (!can(auth.user.role, "port:update")) {
      return NextResponse.json(
        { error: `Role ${auth.user.role} cannot perform port:update` },
        { status: 403 }
      );
    }
    const validation = validateWeighbridgeBatch(parsed.data.tickets);
    if (validation.issues.length > 0) {
      return NextResponse.json(
        {
          error: `${validation.issues.length} row${
            validation.issues.length === 1 ? "" : "s"
          } need attention before import.`,
          errors: validation.issues,
        },
        { status: 400 }
      );
    }
    const tickets = validation.normalized;
    const filename =
      parsed.data.filename.replace(/[\\/]/g, "_").slice(0, 160) ||
      "weighbridge-import.csv";
    const totalNetMT = roundMT(
      tickets.reduce((sum, ticket) => sum + ticket.netMT, 0)
    );

    const outcome = await withTransaction(async (client) => {
      const codes = tickets.map((ticket) => ticket.ticketNo);
      const existing = await client.query<{ ticket_no: string }>(
        `SELECT ticket_no FROM weighbridge_tickets WHERE ticket_no = ANY($1::text[])`,
        [codes]
      );
      if (existing.rows.length > 0) {
        const existingSet = new Set(existing.rows.map((row) => row.ticket_no));
        const errors: WeighbridgeIssue[] = [];
        tickets.forEach((ticket, index) => {
          if (existingSet.has(ticket.ticketNo)) {
            errors.push({
              row: index + 1,
              ticketNo: ticket.ticketNo,
              field: "ticket_no",
              message: "Ticket already exists in the weighbridge register.",
            });
          }
        });
        return { ok: false as const, errors };
      }
      const batchResult = await client.query<{ id: string }>(
        `INSERT INTO weighbridge_import_batches
          (filename, row_count, total_net_mt, created_by)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [filename, tickets.length, totalNetMT, auth.user.id]
      );
      const batchId = String(batchResult.rows[0]?.id ?? "");
      for (const ticket of tickets) {
        await client.query(
          `INSERT INTO weighbridge_tickets
            (ticket_no, occurred_at, shift_id, unit_id, route, destination,
             gross_mt, tare_mt, net_mt, source, import_batch_id, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'import', $10, $11)`,
          [
            ticket.ticketNo,
            ticket.occurredAt,
            ticket.shiftId,
            ticket.unitId,
            ticket.route,
            ticket.destination,
            ticket.grossMT,
            ticket.tareMT,
            ticket.netMT,
            batchId,
            auth.user.id,
          ]
        );
      }
      await writeAudit(
        client,
        auth.user,
        "weighbridge.imported",
        "weighbridge_import_batches",
        batchId,
        {
          filename,
          rowCount: tickets.length,
          totalNetMT,
          firstTicket: tickets[0]?.ticketNo ?? null,
          lastTicket: tickets[tickets.length - 1]?.ticketNo ?? null,
        }
      );
      return {
        ok: true as const,
        batchId,
        rowCount: tickets.length,
        totalNetMT,
        filename,
      };
    });
    if (!outcome.ok) {
      return NextResponse.json(
        {
          error:
            "Duplicate ticket numbers already exist in the weighbridge register; no rows were imported.",
          errors: outcome.errors,
        },
        { status: 409 }
      );
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      return NextResponse.json(
        {
          error:
            "A ticket number in this batch was just added by another user; no rows were imported.",
        },
        { status: 409 }
      );
    }
    return apiErrorResponse(error);
  }
}
