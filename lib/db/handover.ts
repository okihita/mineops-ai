import type { ShiftId } from "@/lib/fleet-data";
import {
  headlineFromHandoverReport,
  witaDateString,
  type HandoverStatus,
  type ShiftHandover,
} from "@/lib/handover";
import {
  buildHandoverReport,
  type HandoverReport,
} from "@/lib/reporting";
import { query } from "./client";
import { buildOpsState } from "./ops-state";

interface ShiftHandoverRow {
  id: string;
  shift_id: string;
  report_date: string | Date;
  status: string;
  coal_mt: string;
  target_mt: string;
  attainment_pct: string;
  gap_mt: string;
  risk_count: number;
  open_action_count: number;
  prepared_note: string;
  prepared_by: string | null;
  prepared_by_name: string | null;
  prepared_at: Date | string;
  acknowledged_by: string | null;
  acknowledged_by_name: string | null;
  acknowledged_note: string | null;
  acknowledged_at: Date | string | null;
  supersedes_id: string | null;
  created_at: Date | string;
  snapshot: unknown;
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? new Date(0).toISOString()
    : date.toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function toDateString(value: string | Date): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function mapShiftHandover(row: ShiftHandoverRow): ShiftHandover {
  return {
    id: String(row.id),
    shiftId: row.shift_id as ShiftId,
    reportDate: toDateString(row.report_date),
    status: row.status as HandoverStatus,
    coalMT: Number(row.coal_mt),
    targetMT: Number(row.target_mt),
    attainmentPct: Number(row.attainment_pct),
    gapMT: Number(row.gap_mt),
    riskCount: Number(row.risk_count),
    openActionCount: Number(row.open_action_count),
    preparedNote: row.prepared_note ?? "",
    preparedBy: row.prepared_by,
    preparedByName: row.prepared_by_name ?? "Former user",
    preparedAt: toIso(row.prepared_at),
    acknowledgedBy: row.acknowledged_by,
    acknowledgedByName: row.acknowledged_by_name,
    acknowledgedNote: row.acknowledged_note,
    acknowledgedAt: toIsoOrNull(row.acknowledged_at),
    supersedesId: row.supersedes_id ? String(row.supersedes_id) : null,
    createdAt: toIso(row.created_at),
    snapshot:
      row.snapshot && typeof row.snapshot === "object"
        ? (row.snapshot as HandoverReport)
        : null,
  };
}

export async function listShiftHandovers(
  shiftId: ShiftId,
  limit = 16
): Promise<ShiftHandover[]> {
  const rows = await query<ShiftHandoverRow>(
    `SELECT h.id, h.shift_id, to_char(h.report_date, 'YYYY-MM-DD') AS report_date, h.status, h.coal_mt, h.target_mt,
            h.attainment_pct, h.gap_mt, h.risk_count, h.open_action_count,
            h.prepared_note, h.prepared_by, p.name AS prepared_by_name,
            h.prepared_at, h.acknowledged_by, a.name AS acknowledged_by_name,
            h.acknowledged_note, h.acknowledged_at, h.supersedes_id, h.created_at, h.snapshot
       FROM shift_handovers h
       LEFT JOIN users p ON p.id = h.prepared_by
       LEFT JOIN users a ON a.id = h.acknowledged_by
      WHERE h.shift_id = $1
      ORDER BY h.report_date DESC, h.id DESC
      LIMIT $2`,
    [shiftId, limit]
  );
  return rows.map(mapShiftHandover);
}

/**
 * Seed one Published handover for today's day shift after the demo dataset has
 * committed, so the sign-off workflow has an authentic awaiting state on first
 * load. Uses the same builder as the API; snapshot is real seeded evidence.
 */
export async function seedInitialHandover(): Promise<void> {
  const generatedAt = new Date().toISOString();
  const reportDate = witaDateString(new Date(generatedAt));
  const existing = await query<{ id: string }>(
    `SELECT id
       FROM shift_handovers
      WHERE shift_id = 'day' AND report_date = $1
        AND status IN ('Published', 'Acknowledged')
      LIMIT 1`,
    [reportDate]
  );
  if (existing.length > 0) return;
  const state = await buildOpsState();
  const report = buildHandoverReport(state, {
    shiftId: "day",
    generatedAt,
    preparedBy: { name: "Sari Wulandari", roleLabel: "Ops Planner" },
  });
  const headline = headlineFromHandoverReport(report);
  const users = await query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1`,
    ["sari.planner@demo.mineops.id"]
  );
  const preparedBy = users[0]?.id ?? null;
  await query(
    `INSERT INTO shift_handovers
      (shift_id, report_date, status, coal_mt, target_mt, attainment_pct,
       gap_mt, risk_count, open_action_count, snapshot, prepared_note,
       prepared_by, prepared_at)
     VALUES ('day', $1, 'Published', $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11)`,
    [
      reportDate,
      headline.coalMT,
      headline.targetMT,
      headline.attainmentPct,
      headline.gapMT,
      headline.riskCount,
      headline.openActionCount,
      JSON.stringify(report),
      "Seeded example — verify DT-104 injector service and the Pit B excavator hydraulic check before the next barge loading window.",
      preparedBy,
      generatedAt,
    ]
  );
}
