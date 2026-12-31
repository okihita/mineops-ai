import { getPool } from "./client";
import {
  OPS_STATE_VERSION,
  type BargeShipment,
  type DailyKpi,
  type FieldCheck,
  type FieldCheckItem,
  type FuelIssue,
  type OpsState,
  type TripRecord,
} from "@/lib/ops-store";
import type {
  FleetUnit,
  MaintenanceOrder,
  ShiftId,
  UnitStatus,
} from "@/lib/fleet-data";

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

export async function buildOpsState(): Promise<OpsState> {
  const pool = getPool();

  const [
    unitRows,
    workOrderRows,
    tripRows,
    fuelRows,
    priceRows,
    checkRows,
    itemRows,
    shipmentRows,
    dailyRows,
    portRows,
  ] = await Promise.all([
    pool.query<{
      shift_id: ShiftId;
      unit_id: string;
      model: string;
      type: FleetUnit["type"];
      route: string;
      trips: number;
      payload_mt: string;
      fuel_liters: string;
      baseline_l_per_mt: string;
      idle_minutes: number;
      cycle_minutes: number;
      engine_hours: string;
      service_interval_hours: string;
      status: UnitStatus;
      note: string;
    }>(`SELECT * FROM shift_units ORDER BY shift_id, unit_id`),
    pool.query<{
      id: string;
      unit_id: string;
      priority: MaintenanceOrder["priority"];
      issue: string;
      assigned_to: string;
      status: MaintenanceOrder["status"];
      created_at: Date;
    }>(
      `SELECT id, unit_id, priority, issue, assigned_to, status, created_at
         FROM work_orders
        ORDER BY (status = 'Resolved') ASC, created_at DESC, id DESC`
    ),
    pool.query<{
      trip_code: string;
      shift_id: ShiftId;
      unit_id: string;
      route: string;
      payload_mt: string;
      fuel_liters: string;
      diesel_price_idr: number;
      source: "seed" | "manual";
      occurred_at: Date;
      created_by_name: string | null;
    }>(
      `SELECT t.trip_code, t.shift_id, t.unit_id, t.route, t.payload_mt, t.fuel_liters,
              t.diesel_price_idr, t.source, t.occurred_at, u.name AS created_by_name
         FROM trips t
         LEFT JOIN users u ON u.id = t.created_by
        ORDER BY (t.source = 'manual') DESC, t.occurred_at DESC, t.id DESC`
    ),
    pool.query<{
      issue_code: string;
      shift_id: ShiftId;
      unit_id: string;
      litres: string;
      diesel_price_idr: number;
      note: string;
      source: "seed" | "manual";
      occurred_at: Date;
      receipt_url: string | null;
      receipt_attachment_id: string | null;
    }>(
      `SELECT issue_code, shift_id, unit_id, litres, diesel_price_idr, note, source,
              occurred_at, receipt_url, receipt_attachment_id
         FROM fuel_issues
        ORDER BY occurred_at DESC, id DESC`
    ),
    pool.query<{ price_idr_per_litre: number }>(
      `SELECT price_idr_per_litre
         FROM fuel_prices
        WHERE effective_from <= now()
        ORDER BY effective_from DESC, id DESC
        LIMIT 1`
    ),
    pool.query<{
      id: string;
      check_code: string;
      shift_id: ShiftId;
      unit_id: string;
      check_type: string;
      inspector_id: string | null;
      inspector_name: string;
      status: FieldCheck["status"];
      notes: string;
      failed_count: number;
      work_order_id: string | null;
      checked_at: Date;
      verified_by_name: string | null;
      verified_at: Date | null;
    }>(
      `SELECT fc.*, vu.name AS verified_by_name
         FROM field_checks fc
         LEFT JOIN users vu ON vu.id = fc.verified_by
        ORDER BY fc.checked_at DESC, fc.id DESC`
    ),
    pool.query<{
      id: string;
      check_id: string;
      item_key: string;
      label: string;
      result: FieldCheckItem["result"];
      note: string;
      photo_url: string | null;
      photo_attachment_id: string | null;
    }>(
      `SELECT id, check_id, item_key, label, result, note, photo_url, photo_attachment_id
         FROM field_check_items
        ORDER BY check_id, sort_order`
    ),
    pool.query<{
      id: string;
      barge_name: string;
      tug_name: string;
      jetty: string;
      destination: string;
      coal_mt: string;
      quality_gar: number;
      ash_pct: string;
      moisture_pct: string;
      sulphur_pct: string;
      status: BargeShipment["status"];
      laycan_start: string;
      laycan_end: string;
      demurrage_usd: string;
      remarks: string;
      updated_at: Date;
    }>(
      `SELECT id, barge_name, tug_name, jetty, destination, coal_mt, quality_gar,
              ash_pct, moisture_pct, sulphur_pct, status,
              to_char(laycan_start, 'YYYY-MM-DD') AS laycan_start,
              to_char(laycan_end, 'YYYY-MM-DD') AS laycan_end,
              demurrage_usd, remarks, updated_at
         FROM barge_shipments
        ORDER BY (status = 'Transshipped') ASC, laycan_start DESC, id`
    ),
    pool.query<{
      kpi_date: string;
      shift_id: ShiftId;
      coal_mt: string;
      target_mt: string;
      ob_bcm: string;
      stripping_ratio: string;
      fuel_liters: string;
      diesel_price_idr: number;
      diesel_cost_idr: string;
      avg_cycle_min: number;
      active_units: number;
      total_units: number;
      anomaly_count: number;
      rainfall_mm: string;
      downtime_min: number;
    }>(
      `SELECT to_char(kpi_date, 'YYYY-MM-DD') AS kpi_date, shift_id, coal_mt, target_mt,
              ob_bcm, stripping_ratio, fuel_liters, diesel_price_idr, diesel_cost_idr,
              avg_cycle_min, active_units, total_units, anomaly_count, rainfall_mm, downtime_min
         FROM daily_kpis
        ORDER BY kpi_date ASC, shift_id`
    ),
    pool.query<{
      stockpile_mt: string;
      crushed_mt_today: string;
      weighed_mt_today: string;
      barge_loaded_mt_today: string;
      quality_gar: number;
      moisture_pct: string;
      ash_pct: string;
      sulphur_pct: string;
      draft_survey_variance_pct: string;
      updated_at: Date;
    }>(`SELECT * FROM port_metrics WHERE id = 1`),
  ]);

  const unitsByShift: Record<ShiftId, FleetUnit[]> = { day: [], night: [] };
  unitRows.rows.forEach((row) => {
    unitsByShift[row.shift_id].push({
      id: row.unit_id,
      model: row.model,
      type: row.type,
      route: row.route,
      trips: row.trips,
      payloadMT: toNumber(row.payload_mt),
      fuelLiters: toNumber(row.fuel_liters),
      baselineLitersPerMT: toNumber(row.baseline_l_per_mt),
      idleMinutes: row.idle_minutes,
      cycleMinutes: row.cycle_minutes,
      engineHours: toNumber(row.engine_hours),
      serviceIntervalHours: toNumber(row.service_interval_hours),
      status: row.status,
      note: row.note,
    });
  });

  const workOrders: MaintenanceOrder[] = workOrderRows.rows.map((row) => ({
    id: row.id,
    unitId: row.unit_id,
    priority: row.priority,
    issue: row.issue,
    assignedTo: row.assigned_to,
    status: row.status,
    createdAt: toIso(row.created_at),
  }));

  const trips: TripRecord[] = tripRows.rows.map((row) => ({
    id: row.trip_code,
    time: row.occurred_at.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }),
    shiftId: row.shift_id,
    unitId: row.unit_id,
    route: row.route,
    payloadMT: toNumber(row.payload_mt),
    fuelLiters: toNumber(row.fuel_liters),
    source: row.source,
    dieselPrice: row.diesel_price_idr,
    occurredAt: toIso(row.occurred_at),
    createdBy: row.created_by_name ?? undefined,
  }));

  const fuelIssues: FuelIssue[] = fuelRows.rows.map((row) => ({
    id: row.issue_code,
    time: row.occurred_at.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }),
    shiftId: row.shift_id,
    unitId: row.unit_id,
    litres: toNumber(row.litres),
    note: row.note,
    source: row.source,
    dieselPrice: row.diesel_price_idr,
    occurredAt: toIso(row.occurred_at),
    receiptUrl: row.receipt_attachment_id
      ? `/api/attachments/${row.receipt_attachment_id}/content`
      : row.receipt_url,
  }));

  const itemsByCheck = new Map<string, FieldCheckItem[]>();
  itemRows.rows.forEach((row) => {
    const list = itemsByCheck.get(row.check_id) ?? [];
    list.push({
      id: row.id,
      itemKey: row.item_key,
      label: row.label,
      result: row.result,
      note: row.note,
      photoUrl: row.photo_attachment_id
        ? `/api/attachments/${row.photo_attachment_id}/content`
        : row.photo_url,
    });
    itemsByCheck.set(row.check_id, list);
  });

  const fieldChecks: FieldCheck[] = checkRows.rows.map((row) => ({
    id: row.id,
    code: row.check_code,
    shiftId: row.shift_id,
    unitId: row.unit_id,
    checkType: row.check_type,
    inspectorId: row.inspector_id,
    inspectorName: row.inspector_name,
    status: row.status,
    notes: row.notes,
    failedCount: row.failed_count,
    workOrderId: row.work_order_id,
    checkedAt: toIso(row.checked_at),
    verifiedBy: row.verified_by_name,
    verifiedAt: row.verified_at ? toIso(row.verified_at) : null,
    items: itemsByCheck.get(row.id) ?? [],
  }));

  const shipments: BargeShipment[] = shipmentRows.rows.map((row) => ({
    id: row.id,
    bargeName: row.barge_name,
    tugName: row.tug_name,
    jetty: row.jetty,
    destination: row.destination,
    coalMT: toNumber(row.coal_mt),
    qualityGAR: row.quality_gar,
    ashPct: toNumber(row.ash_pct),
    moisturePct: toNumber(row.moisture_pct),
    sulphurPct: toNumber(row.sulphur_pct),
    status: row.status,
    laycanStart: row.laycan_start,
    laycanEnd: row.laycan_end,
    demurrageUSD: toNumber(row.demurrage_usd),
    remarks: row.remarks,
    updatedAt: toIso(row.updated_at),
  }));

  const dailyKpis: DailyKpi[] = dailyRows.rows.map((row) => ({
    date: row.kpi_date,
    shiftId: row.shift_id,
    coalMT: toNumber(row.coal_mt),
    targetMT: toNumber(row.target_mt),
    obBCM: toNumber(row.ob_bcm),
    strippingRatio: toNumber(row.stripping_ratio),
    fuelLiters: toNumber(row.fuel_liters),
    dieselPrice: row.diesel_price_idr,
    dieselCostIDR: toNumber(row.diesel_cost_idr),
    avgCycleMinutes: row.avg_cycle_min,
    activeUnits: row.active_units,
    totalUnits: row.total_units,
    anomalyCount: row.anomaly_count,
    rainfallMM: toNumber(row.rainfall_mm),
    downtimeMinutes: row.downtime_min,
  }));

  const portRow = portRows.rows[0];
  return {
    version: OPS_STATE_VERSION,
    shiftId: "day",
    unitsByShift,
    workOrders,
    trips,
    fuelIssues,
    fieldChecks,
    shipments,
    dailyKpis,
    portMetrics: portRow
      ? {
          stockpileMT: toNumber(portRow.stockpile_mt),
          crushedMTToday: toNumber(portRow.crushed_mt_today),
          weighedMTToday: toNumber(portRow.weighed_mt_today),
          bargeLoadedMTToday: toNumber(portRow.barge_loaded_mt_today),
          qualityGAR: portRow.quality_gar,
          moisturePct: toNumber(portRow.moisture_pct),
          ashPct: toNumber(portRow.ash_pct),
          sulphurPct: toNumber(portRow.sulphur_pct),
          draftSurveyVariancePct: toNumber(portRow.draft_survey_variance_pct),
          updatedAt: toIso(portRow.updated_at),
        }
      : null,
    dieselPrice: priceRows.rows[0]?.price_idr_per_litre ?? 14500,
  };
}
