import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { escapeLikePattern, witaTime } from "@/lib/audit-trail";
import {
  SEARCH_MIN_QUERY,
  buildSearchGroups,
  isSearchableQuery,
  normalizeSearchQuery,
  truncateSearchText,
  type SearchResponse,
  type SearchResultItem,
} from "@/lib/command-palette";
import { query } from "@/lib/db/client";

const querySchema = z.object({
  q: z.string().max(120).default(""),
});

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? new Date(0).toISOString()
    : date.toISOString();
}

function fmtMT(value: number | string): string {
  return `${Number(value).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })} MT`;
}

function routeLabel(route: string): string {
  return route.replace("->", "→");
}

function shiftLabel(shiftId: string): string {
  return shiftId === "night" ? "Night" : "Day";
}

interface EquipmentRow {
  unit_id: string;
  model: string;
  type: string;
  route: string;
  status: string;
}

interface WorkOrderRow {
  id: string;
  unit_id: string;
  priority: string;
  issue: string;
  status: string;
}

interface FieldCheckRow {
  check_code: string;
  unit_id: string;
  check_type: string;
  status: string;
  failed_count: number;
  inspector_name: string;
  checked_at: Date | string;
}

interface TicketRow {
  ticket_no: string;
  unit_id: string;
  route: string;
  destination: string;
  shift_id: string;
  net_mt: string | number;
  occurred_at: Date | string;
}

interface TripRow {
  trip_code: string;
  unit_id: string;
  route: string;
  shift_id: string;
  payload_mt: string | number;
  occurred_at: Date | string;
}

interface ShipmentRow {
  id: string;
  barge_name: string;
  tug_name: string;
  destination: string;
  status: string;
  coal_mt: string | number;
}

interface MovementRow {
  reference: string;
  movement_type: string;
  description: string;
  quantity_mt: string | number;
  balance_after_mt: string | number;
}

interface QualityRow {
  reference: string;
  sample_source: string;
  gar_kcal: number;
  moisture_pct: string | number;
  ash_pct: string | number;
  sulphur_pct: string | number;
  sampled_at: Date | string;
}

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const parsed = querySchema.safeParse({
      q: request.nextUrl.searchParams.get("q") ?? "",
    });
    if (!parsed.success) {
      throw new ApiError(400, "Search query must be 120 characters or fewer.");
    }
    const q = normalizeSearchQuery(parsed.data.q);
    if (!isSearchableQuery(q)) {
      const empty: SearchResponse = {
        q,
        minQuery: SEARCH_MIN_QUERY,
        groups: [],
        total: 0,
      };
      return NextResponse.json(empty);
    }
    const pattern = `%${escapeLikePattern(q)}%`;

    const [
      equipmentRows,
      workOrderRows,
      fieldCheckRows,
      ticketRows,
      tripRows,
      shipmentRows,
      movementRows,
      qualityRows,
    ] = await Promise.all([
      query<EquipmentRow>(
        `SELECT DISTINCT ON (unit_id) unit_id, model, type, route, status
           FROM shift_units
          WHERE unit_id ILIKE $1
             OR model ILIKE $1
             OR route ILIKE $1
             OR status ILIKE $1
          ORDER BY unit_id ASC, (shift_id = 'day') DESC
          LIMIT 5`,
        [pattern]
      ),
      query<WorkOrderRow>(
        `SELECT id, unit_id, priority, issue, status
           FROM work_orders
          WHERE id ILIKE $1
             OR unit_id ILIKE $1
             OR priority ILIKE $1
             OR issue ILIKE $1
             OR status ILIKE $1
          ORDER BY (status <> 'Resolved') DESC,
                   CASE priority WHEN 'Critical' THEN 0 WHEN 'High' THEN 1 ELSE 2 END,
                   id ASC
          LIMIT 5`,
        [pattern]
      ),
      query<FieldCheckRow>(
        `SELECT check_code, unit_id, check_type, status, failed_count,
                inspector_name, checked_at
           FROM field_checks
          WHERE check_code ILIKE $1
             OR unit_id ILIKE $1
             OR check_type ILIKE $1
             OR status ILIKE $1
             OR inspector_name ILIKE $1
             OR notes ILIKE $1
          ORDER BY checked_at DESC
          LIMIT 5`,
        [pattern]
      ),
      query<TicketRow>(
        `SELECT ticket_no, unit_id, route, destination, shift_id, net_mt, occurred_at
           FROM weighbridge_tickets
          WHERE ticket_no ILIKE $1
             OR unit_id ILIKE $1
             OR route ILIKE $1
             OR destination ILIKE $1
          ORDER BY occurred_at DESC, id DESC
          LIMIT 5`,
        [pattern]
      ),
      query<TripRow>(
        `SELECT trip_code, unit_id, route, shift_id, payload_mt, occurred_at
           FROM trips
          WHERE trip_code ILIKE $1
             OR unit_id ILIKE $1
             OR route ILIKE $1
             OR shift_id ILIKE $1
          ORDER BY occurred_at DESC, id DESC
          LIMIT 5`,
        [pattern]
      ),
      query<ShipmentRow>(
        `SELECT id, barge_name, tug_name, destination, status, coal_mt
           FROM barge_shipments
          WHERE id ILIKE $1
             OR barge_name ILIKE $1
             OR tug_name ILIKE $1
             OR destination ILIKE $1
             OR status ILIKE $1
          ORDER BY updated_at DESC
          LIMIT 5`,
        [pattern]
      ),
      query<MovementRow>(
        `SELECT reference, movement_type, description, quantity_mt, balance_after_mt
           FROM stockpile_movements
          WHERE reference ILIKE $1
             OR movement_type ILIKE $1
             OR description ILIKE $1
          ORDER BY occurred_at DESC, id DESC
          LIMIT 5`,
        [pattern]
      ),
      query<QualityRow>(
        `SELECT reference, sample_source, gar_kcal, moisture_pct, ash_pct,
                sulphur_pct, sampled_at
           FROM coal_quality_samples
          WHERE reference ILIKE $1
             OR sample_source ILIKE $1
             OR notes ILIKE $1
          ORDER BY sampled_at DESC, id DESC
          LIMIT 5`,
        [pattern]
      ),
    ]);

    const items: SearchResultItem[] = [];

    for (const row of equipmentRows.slice(0, 5)) {
      items.push({
        id: `equipment:${row.unit_id}`,
        group: "equipment",
        title: `${row.unit_id} · ${row.model}`,
        subtitle: `${row.type} · ${row.status} · ${routeLabel(row.route)}`,
        meta: "Fleet & Units",
        href: `/fleet?q=${encodeURIComponent(row.unit_id)}`,
      });
    }
    for (const row of workOrderRows) {
      items.push({
        id: `work_order:${row.id}`,
        group: "work_orders",
        title: `${row.id} · ${row.unit_id}`,
        subtitle: truncateSearchText(row.issue),
        meta: `${row.priority} · ${row.status}`,
        href: `/maintenance?q=${encodeURIComponent(row.id)}`,
      });
    }
    for (const row of fieldCheckRows) {
      const failed = Number(row.failed_count);
      items.push({
        id: `field_check:${row.check_code}`,
        group: "field_checks",
        title: `${row.check_code} · ${row.unit_id}`,
        subtitle: `${row.check_type} · ${failed} failed item${failed === 1 ? "" : "s"} · ${row.inspector_name}`,
        meta: `${row.status} · ${witaTime(toIso(row.checked_at))} WITA`,
        href: `/field-checks?q=${encodeURIComponent(row.check_code)}`,
      });
    }
    for (const row of ticketRows) {
      items.push({
        id: `ticket:${row.ticket_no}`,
        group: "tickets",
        title: `${row.ticket_no} · ${row.unit_id}`,
        subtitle: `${routeLabel(row.route)} · ${row.destination}`,
        meta: `${fmtMT(row.net_mt)} · ${shiftLabel(row.shift_id)} · ${witaTime(toIso(row.occurred_at))} WITA`,
        href: `/weighbridge?q=${encodeURIComponent(row.ticket_no)}`,
      });
    }
    for (const row of tripRows) {
      items.push({
        id: `trip:${row.trip_code}`,
        group: "trips",
        title: `${row.trip_code} · ${row.unit_id}`,
        subtitle: routeLabel(row.route),
        meta: `${fmtMT(row.payload_mt)} · ${shiftLabel(row.shift_id)} · ${witaTime(toIso(row.occurred_at))} WITA`,
        href: `/trips?q=${encodeURIComponent(row.trip_code)}`,
      });
    }
    for (const row of shipmentRows) {
      items.push({
        id: `shipment:${row.id}`,
        group: "shipments",
        title: `${row.id} · ${row.barge_name}`,
        subtitle: `${row.tug_name} → ${row.destination}`,
        meta: `${row.status} · ${fmtMT(row.coal_mt)}`,
        href: `/port?q=${encodeURIComponent(row.id)}`,
      });
    }
    for (const row of movementRows) {
      const quantity = Number(row.quantity_mt);
      const signed = `${quantity > 0 ? "+" : ""}${quantity.toLocaleString("en-US", {
        maximumFractionDigits: 2,
      })} MT`;
      items.push({
        id: `movement:${row.reference}:${row.movement_type}:${row.description}`,
        group: "stockpile",
        title: `${row.reference} · ${row.movement_type}`,
        subtitle: truncateSearchText(row.description),
        meta: `${signed} → balance ${fmtMT(row.balance_after_mt)}`,
        href: "/stockpile",
      });
    }
    for (const row of qualityRows) {
      items.push({
        id: `quality:${row.reference}:${row.sample_source}`,
        group: "quality",
        title: `${row.reference || "Sample"} · ${row.sample_source}`,
        subtitle: `GAR ${row.gar_kcal} · TM ${Number(row.moisture_pct)}% · Ash ${Number(row.ash_pct)}% · S ${Number(row.sulphur_pct)}%`,
        meta: `Quality sample · ${witaTime(toIso(row.sampled_at))} WITA`,
        href: "/stockpile",
      });
    }

    const response: SearchResponse = {
      q,
      minQuery: SEARCH_MIN_QUERY,
      groups: buildSearchGroups(items),
      total: items.length,
    };
    return NextResponse.json(response);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
