import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import {
  AUDIT_EXPORT_LIMIT,
  auditCategory,
  escapeLikePattern,
  formatAuditCsv,
  paginationBounds,
  witaDate,
  type AuditEvent,
  type AuditListResponse,
  type AuditPageSize,
} from "@/lib/audit-trail";
import { query } from "@/lib/db/client";

const querySchema = z.object({
  q: z.string().trim().max(120).default(""),
  category: z
    .string()
    .regex(/^[a-z_]{1,32}$/, "Invalid category.")
    .default("all"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z
    .string()
    .regex(/^(20|50|100)$/, "Invalid page size.")
    .transform((value) => Number(value) as AuditPageSize)
    .default(20),
  format: z.enum(["json", "csv"]).default("json"),
});

interface AuditRow {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: unknown;
  created_at: Date | string;
}

interface AuditStatsRow {
  total_events: number | string;
  today_events: number | string;
  actors: number | string;
  latest_at: Date | string | null;
}

interface CategoryRow {
  category: string;
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? new Date(0).toISOString()
    : date.toISOString();
}

function toMetadata(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function mapEvent(row: AuditRow): AuditEvent {
  return {
    id: String(row.id),
    actorId: row.actor_id,
    actorName: row.actor_name ?? "System",
    actorRole: row.actor_role,
    action: row.action,
    actionCategory: auditCategory(row.action),
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: toMetadata(row.metadata),
    createdAt: toIso(row.created_at),
  };
}

const EVENT_COLUMNS = `a.id, a.actor_id, a.actor_name, a.actor_role, a.action,
  a.entity_type, a.entity_id, a.metadata, a.created_at`;

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const params = request.nextUrl.searchParams;
    const parsed = querySchema.safeParse({
      q: params.get("q") ?? "",
      category: params.get("category") ?? "all",
      page: params.get("page") ?? "1",
      pageSize: params.get("pageSize") ?? "20",
      format: params.get("format") ?? "json",
    });
    if (!parsed.success) {
      throw new ApiError(400, "Choose valid audit filters.");
    }
    const { q, category, page, pageSize, format } = parsed.data;

    const conditions: string[] = [];
    const values: unknown[] = [];
    if (q.length > 0) {
      values.push(`%${escapeLikePattern(q)}%`);
      const idx = values.length;
      conditions.push(
        `(COALESCE(a.actor_name, '') ILIKE $${idx} OR a.action ILIKE $${idx} OR COALESCE(a.entity_id, '') ILIKE $${idx} OR a.entity_type ILIKE $${idx} OR a.metadata::text ILIKE $${idx})`
      );
    }
    if (category !== "all") {
      values.push(category);
      conditions.push(`split_part(a.action, '.', 1) = $${values.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    if (format === "csv") {
      const rows = await query<AuditRow>(
        `SELECT ${EVENT_COLUMNS}
           FROM audit_log a
           ${where}
          ORDER BY a.created_at DESC, a.id DESC
          LIMIT $${values.length + 1}`,
        [...values, AUDIT_EXPORT_LIMIT]
      );
      const csv = formatAuditCsv(rows.map(mapEvent));
      const filename = `mineops-audit-${category}-${witaDate(
        new Date().toISOString()
      )}.csv`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const totalRows = await query<{ total: string }>(
      `SELECT count(*)::text AS total FROM audit_log a ${where}`,
      values
    );
    const total = Number(totalRows[0]?.total ?? 0);
    const bounds = paginationBounds(total, page, pageSize);

    const [eventRows, statsRows, categoryRows] = await Promise.all([
      query<AuditRow>(
        `SELECT ${EVENT_COLUMNS}
           FROM audit_log a
           ${where}
          ORDER BY a.created_at DESC, a.id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, pageSize, bounds.offset]
      ),
      query<AuditStatsRow>(
        `SELECT count(*)::int AS total_events,
                count(*) FILTER (
                  WHERE (created_at AT TIME ZONE 'Asia/Makassar')::date
                      = (now() AT TIME ZONE 'Asia/Makassar')::date
                )::int AS today_events,
                count(DISTINCT actor_name)::int AS actors,
                max(created_at) AS latest_at
           FROM audit_log`
      ),
      query<CategoryRow>(
        `SELECT split_part(action, '.', 1) AS category
           FROM audit_log
          GROUP BY split_part(action, '.', 1)
          ORDER BY count(*) DESC, category ASC`
      ),
    ]);

    const stats = statsRows[0];
    const response: AuditListResponse = {
      generatedAt: new Date().toISOString(),
      filters: { q, category, page: bounds.page, pageSize },
      stats: {
        totalEvents: Number(stats?.total_events ?? 0),
        todayEvents: Number(stats?.today_events ?? 0),
        actors: Number(stats?.actors ?? 0),
        latestAt: stats?.latest_at ? toIso(stats.latest_at) : null,
      },
      categories: categoryRows.map((row) => row.category),
      total,
      page: bounds.page,
      pageSize,
      totalPages: bounds.totalPages,
      events: eventRows.map(mapEvent),
    };
    return NextResponse.json(response);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
