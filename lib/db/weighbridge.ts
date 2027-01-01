import type {
  WeighbridgeDestination,
  WeighbridgeImportBatch,
  WeighbridgeShift,
  WeighbridgeSource,
  WeighbridgeTicket,
} from "@/lib/weighbridge";
import { query } from "./client";

interface TicketRow {
  id: string;
  ticket_no: string;
  occurred_at: Date | string;
  shift_id: string;
  unit_id: string;
  route: string;
  destination: string;
  gross_mt: string;
  tare_mt: string;
  net_mt: string;
  source: string;
  import_batch_id: string | null;
  batch_filename: string | null;
}

interface BatchRow {
  id: string;
  filename: string;
  row_count: number;
  total_net_mt: string;
  created_at: Date | string;
  created_by_name: string | null;
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? new Date(0).toISOString()
    : date.toISOString();
}

function toNumber(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function listWeighbridgeTickets(): Promise<WeighbridgeTicket[]> {
  const rows = await query<TicketRow>(
    `SELECT t.id, t.ticket_no, t.occurred_at, t.shift_id, t.unit_id,
            t.route, t.destination, t.gross_mt, t.tare_mt, t.net_mt,
            t.source, t.import_batch_id, b.filename AS batch_filename
       FROM weighbridge_tickets t
       LEFT JOIN weighbridge_import_batches b ON b.id = t.import_batch_id
      ORDER BY t.occurred_at DESC, t.id DESC`
  );
  return rows.map((row) => ({
    id: String(row.id),
    ticketNo: row.ticket_no,
    occurredAt: toIso(row.occurred_at),
    shiftId: row.shift_id as WeighbridgeShift,
    unitId: row.unit_id,
    route: row.route,
    destination: row.destination as WeighbridgeDestination,
    grossMT: toNumber(row.gross_mt),
    tareMT: toNumber(row.tare_mt),
    netMT: toNumber(row.net_mt),
    source: row.source as WeighbridgeSource,
    batchId: row.import_batch_id ? String(row.import_batch_id) : null,
    batchFilename: row.batch_filename,
  }));
}

export async function listWeighbridgeBatches(): Promise<
  WeighbridgeImportBatch[]
> {
  const rows = await query<BatchRow>(
    `SELECT b.id, b.filename, b.row_count, b.total_net_mt, b.created_at,
            u.name AS created_by_name
       FROM weighbridge_import_batches b
       LEFT JOIN users u ON u.id = b.created_by
      ORDER BY b.created_at DESC, b.id DESC`
  );
  return rows.map((row) => ({
    id: String(row.id),
    filename: row.filename,
    rowCount: Number(row.row_count),
    totalNetMT: toNumber(row.total_net_mt),
    createdAt: toIso(row.created_at),
    createdByName: row.created_by_name ?? null,
  }));
}
