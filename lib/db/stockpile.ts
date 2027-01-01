import type {
  QualitySample,
  QualitySampleSource,
  StockpileMovement,
  StockpileMovementType,
} from "@/lib/stockpile";
import { query } from "./client";

interface StockpileMovementRow {
  id: string;
  occurred_at: Date | string;
  movement_type: string;
  reference: string;
  description: string;
  quantity_mt: string;
  balance_after_mt: string;
  source: string;
  recorded_by: string | null;
}

interface QualitySampleRow {
  id: string;
  sampled_at: Date | string;
  sample_source: string;
  reference: string;
  gar_kcal: number;
  moisture_pct: string;
  ash_pct: string;
  sulphur_pct: string;
  notes: string;
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

function toNumber(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function listStockpileMovements(): Promise<StockpileMovement[]> {
  const rows = await query<StockpileMovementRow>(
    `SELECT id, occurred_at, movement_type, reference, description,
            quantity_mt, balance_after_mt, source, recorded_by
       FROM stockpile_movements
      ORDER BY occurred_at ASC, id ASC`
  );
  return rows.map((row) => ({
    id: String(row.id),
    occurredAt: toIso(row.occurred_at),
    movementType: row.movement_type as StockpileMovementType,
    reference: row.reference,
    description: row.description,
    quantityMT: toNumber(row.quantity_mt),
    balanceAfterMT: toNumber(row.balance_after_mt),
    source: row.source === "manual" ? "manual" : "seed",
    recordedBy: row.recorded_by,
  }));
}

export async function listQualitySamples(): Promise<QualitySample[]> {
  const rows = await query<QualitySampleRow>(
    `SELECT id, sampled_at, sample_source, reference, gar_kcal,
            moisture_pct, ash_pct, sulphur_pct, notes
       FROM coal_quality_samples
      ORDER BY sampled_at DESC, id DESC`
  );
  return rows.map((row) => ({
    id: String(row.id),
    sampledAt: toIso(row.sampled_at),
    sampleSource: row.sample_source as QualitySampleSource,
    reference: row.reference,
    garKcal: Number(row.gar_kcal),
    moisturePct: toNumber(row.moisture_pct),
    ashPct: toNumber(row.ash_pct),
    sulphurPct: toNumber(row.sulphur_pct),
    notes: row.notes,
  }));
}
