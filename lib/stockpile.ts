import type { PortMetrics } from "./ops-store";

export const STOCKPILE_WINDOWS = [7, 14, 30] as const;
export type StockpileWindow = (typeof STOCKPILE_WINDOWS)[number];

export const WEIGHBRIDGE_TOLERANCE_PCT = 1.5;
export const DRAFT_SURVEY_TOLERANCE_PCT = 0.5;

/** Illustrative export specs; not a real buyer contract. */
export const COAL_SPEC = {
  garMin: 4200,
  moistureMax: 30,
  ashMax: 7,
  sulphurMax: 0.8,
} as const;

export const ADJUSTMENT_REASONS = [
  "Dip survey correction",
  "Stocktake variance",
  "Moisture correction",
  "Handling loss",
  "Other",
] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

export const MAX_ADJUSTMENT_MT = 5000;
const MAX_NOTE_LENGTH = 500;

export const QUALITY_SAMPLE_SOURCES = [
  "ROM",
  "Stockpile",
  "Barge loading",
] as const;
export type QualitySampleSource = (typeof QUALITY_SAMPLE_SOURCES)[number];

/** Input guardrails for manually recorded coal quality samples. */
export const QUALITY_INPUT_LIMITS = {
  garMin: 2000,
  garMax: 6500,
  moistureMin: 5,
  moistureMax: 45,
  ashMin: 1,
  ashMax: 25,
  sulphurMin: 0.05,
  sulphurMax: 3,
  referenceMin: 2,
  referenceMax: 40,
  notesMax: 500,
  futureSkewMinutes: 10,
} as const;

export type StockpileMovementType = "Opening" | "Receipt" | "Load" | "Adjustment";

export interface StockpileMovement {
  id: string;
  occurredAt: string;
  movementType: StockpileMovementType;
  reference: string;
  description: string;
  quantityMT: number;
  balanceAfterMT: number;
  source: "seed" | "manual";
  recordedBy: string | null;
}

export interface QualitySample {
  id: string;
  sampledAt: string;
  sampleSource: QualitySampleSource;
  reference: string;
  garKcal: number;
  moisturePct: number;
  ashPct: number;
  sulphurPct: number;
  notes: string;
}

export interface QualitySpecResult {
  key: "gar" | "moisture" | "ash" | "sulphur";
  label: string;
  actual: number;
  threshold: number;
  direction: "min" | "max";
  unit: string;
  pass: boolean;
  margin: number;
}

export interface CoalQualityAssessment {
  results: QualitySpecResult[];
  passed: number;
  total: number;
  allPass: boolean;
}

export interface StockpileSummary {
  stockpileMT: number;
  ledgerOpeningMT: number;
  ledgerClosingMT: number;
  windowReceiptsMT: number;
  windowLoadsMT: number;
  windowAdjustmentsMT: number;
  windowNetMT: number;
  movementCount: number;
  crushedMTToday: number;
  weighedMTToday: number;
  bargeLoadedMTToday: number;
  todayNetMT: number;
  weighbridgeVarianceMT: number;
  weighbridgeVariancePct: number;
  weighbridgeWithinTolerance: boolean;
  draftSurveyVariancePct: number;
  draftWithinTolerance: boolean;
  latestGAR: number;
  latestMoisturePct: number;
  latestAshPct: number;
  latestSulphurPct: number;
}

export interface StockpileSnapshot {
  generatedAt: string;
  windowDays: StockpileWindow;
  summary: StockpileSummary;
  movements: StockpileMovement[];
  qualitySamples: QualitySample[];
  latestQuality: {
    sample: QualitySample | null;
    assessment: CoalQualityAssessment | null;
  };
  qualityBreachCount: number;
  specs: typeof COAL_SPEC;
  tolerances: {
    weighbridgePct: number;
    draftSurveyPct: number;
  };
}

export interface BuildStockpileSnapshotInput {
  movements: StockpileMovement[];
  qualitySamples: QualitySample[];
  metrics: PortMetrics | null;
  windowDays: StockpileWindow;
  generatedAt?: string;
}

export interface StockpileAdjustmentInput {
  deltaMT: number;
  note: string;
  stockpileMT: number;
}

export type StockpileAdjustmentValidation =
  | { ok: true; nextStockpileMT: number; deltaMT: number; note: string }
  | { ok: false; error: string };

export interface QualitySampleInput {
  sampledAt: string;
  sampleSource: string;
  reference: string;
  garKcal: number;
  moisturePct: number;
  ashPct: number;
  sulphurPct: number;
  notes: string;
}

export interface NormalizedQualitySample {
  sampledAt: string;
  sampleSource: QualitySampleSource;
  reference: string;
  garKcal: number;
  moisturePct: number;
  ashPct: number;
  sulphurPct: number;
  notes: string;
}

export type QualitySampleValidation =
  | { ok: true; sample: NormalizedQualitySample }
  | { ok: false; error: string };

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function validateStockpileAdjustment(
  input: StockpileAdjustmentInput
): StockpileAdjustmentValidation {
  const { deltaMT, stockpileMT } = input;
  const note = input.note.trim();
  if (!Number.isFinite(deltaMT) || deltaMT === 0) {
    return { ok: false, error: "Enter a non-zero adjustment in MT." };
  }
  if (!Number.isFinite(stockpileMT) || stockpileMT < 0) {
    return { ok: false, error: "Current stockpile balance is invalid." };
  }
  const roundedDelta = round(deltaMT, 2);
  if (Math.abs(deltaMT - roundedDelta) > 1e-9) {
    return { ok: false, error: "Use at most two decimal places." };
  }
  if (Math.abs(roundedDelta) > MAX_ADJUSTMENT_MT) {
    return {
      ok: false,
      error: `Adjustment must be within ±${MAX_ADJUSTMENT_MT.toLocaleString("en-US")} MT.`,
    };
  }
  if (note.length < 4) {
    return {
      ok: false,
      error: "Add a short reason note (at least 4 characters).",
    };
  }
  if (note.length > MAX_NOTE_LENGTH) {
    return {
      ok: false,
      error: `Keep the note under ${MAX_NOTE_LENGTH} characters.`,
    };
  }
  const nextStockpileMT = round(stockpileMT + roundedDelta, 2);
  if (nextStockpileMT < 0) {
    return {
      ok: false,
      error: "Adjustment would make the stockpile negative.",
    };
  }
  return { ok: true, nextStockpileMT, deltaMT: roundedDelta, note };
}

function parseNumberValue(value: number): boolean {
  return Number.isFinite(value);
}

function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

export function validateQualitySampleInput(
  input: QualitySampleInput,
  nowMs: number = Date.now()
): QualitySampleValidation {
  const limits = QUALITY_INPUT_LIMITS;
  const sampledAtMs = Date.parse(input.sampledAt);
  if (!input.sampledAt.trim() || Number.isNaN(sampledAtMs)) {
    return {
      ok: false,
      error: "Sampling time must be a valid date-time (ISO with zone or WITA local time).",
    };
  }
  if (sampledAtMs > nowMs + limits.futureSkewMinutes * 60_000) {
    return {
      ok: false,
      error: "Sampling time cannot be more than 10 minutes in the future.",
    };
  }
  if (
    !(QUALITY_SAMPLE_SOURCES as readonly string[]).includes(input.sampleSource)
  ) {
    return {
      ok: false,
      error: "Sample source must be ROM, Stockpile or Barge loading.",
    };
  }
  const reference = input.reference.trim();
  if (reference.length < limits.referenceMin) {
    return {
      ok: false,
      error: "Enter a sample reference (at least 2 characters).",
    };
  }
  if (reference.length > limits.referenceMax) {
    return {
      ok: false,
      error: "Keep the sample reference under 40 characters.",
    };
  }
  if (!parseNumberValue(input.garKcal)) {
    return {
      ok: false,
      error: "Enter a GAR value between 2,000 and 6,500 kcal/kg.",
    };
  }
  if (
    !Number.isInteger(input.garKcal) ||
    input.garKcal < limits.garMin ||
    input.garKcal > limits.garMax
  ) {
    return {
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    };
  }
  if (!parseNumberValue(input.moisturePct) || !hasAtMostTwoDecimals(input.moisturePct)) {
    return {
      ok: false,
      error: "Moisture must be a number with up to two decimals.",
    };
  }
  if (input.moisturePct < limits.moistureMin || input.moisturePct > limits.moistureMax) {
    return {
      ok: false,
      error: "Moisture must be between 5% and 45%.",
    };
  }
  if (!parseNumberValue(input.ashPct) || !hasAtMostTwoDecimals(input.ashPct)) {
    return {
      ok: false,
      error: "Ash must be a number with up to two decimals.",
    };
  }
  if (input.ashPct < limits.ashMin || input.ashPct > limits.ashMax) {
    return { ok: false, error: "Ash must be between 1% and 25%." };
  }
  if (
    !parseNumberValue(input.sulphurPct) ||
    !hasAtMostTwoDecimals(input.sulphurPct)
  ) {
    return {
      ok: false,
      error: "Sulphur must be a number with up to two decimals.",
    };
  }
  if (
    input.sulphurPct < limits.sulphurMin ||
    input.sulphurPct > limits.sulphurMax
  ) {
    return { ok: false, error: "Sulphur must be between 0.05% and 3%." };
  }
  const notes = input.notes.trim();
  if (notes.length > limits.notesMax) {
    return { ok: false, error: "Keep sample remarks under 500 characters." };
  }
  return {
    ok: true,
    sample: {
      sampledAt: new Date(sampledAtMs).toISOString(),
      sampleSource: input.sampleSource as QualitySampleSource,
      reference,
      garKcal: input.garKcal,
      moisturePct: input.moisturePct,
      ashPct: input.ashPct,
      sulphurPct: input.sulphurPct,
      notes,
    },
  };
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function formatStockpileMovementsCsv(
  movements: StockpileMovement[]
): string {
  const header = [
    "id",
    "occurred_at",
    "movement_type",
    "reference",
    "description",
    "quantity_mt",
    "balance_after_mt",
    "source",
    "recorded_by",
  ];
  const rows = movements.map((movement) =>
    [
      movement.id,
      movement.occurredAt,
      movement.movementType,
      movement.reference,
      movement.description,
      movement.quantityMT,
      movement.balanceAfterMT,
      movement.source,
      movement.recordedBy ?? "",
    ]
      .map(csvCell)
      .join(",")
  );
  return `${[header.join(","), ...rows].join("\r\n")}\r\n`;
}

export function formatQualitySamplesCsv(samples: QualitySample[]): string {
  const header = [
    "id",
    "sampled_at",
    "sample_source",
    "reference",
    "gar_kcal",
    "moisture_pct",
    "ash_pct",
    "sulphur_pct",
    "spec_passed",
    "spec_total",
    "spec_all_pass",
    "notes",
  ];
  const rows = samples.map((sample) => {
    const assessment = assessCoalQuality(sample);
    return [
      sample.id,
      sample.sampledAt,
      sample.sampleSource,
      sample.reference,
      sample.garKcal,
      sample.moisturePct,
      sample.ashPct,
      sample.sulphurPct,
      assessment.passed,
      assessment.total,
      assessment.allPass ? "true" : "false",
      sample.notes,
    ]
      .map(csvCell)
      .join(",");
  });
  return `${[header.join(","), ...rows].join("\r\n")}\r\n`;
}

export function assessCoalQuality(
  sample: Pick<
    QualitySample,
    "garKcal" | "moisturePct" | "ashPct" | "sulphurPct"
  >
): CoalQualityAssessment {
  const results: QualitySpecResult[] = [
    {
      key: "gar",
      label: "GAR",
      actual: sample.garKcal,
      threshold: COAL_SPEC.garMin,
      direction: "min",
      unit: "kcal/kg",
      pass: sample.garKcal >= COAL_SPEC.garMin,
      margin: round(sample.garKcal - COAL_SPEC.garMin, 0),
    },
    {
      key: "moisture",
      label: "Total moisture",
      actual: sample.moisturePct,
      threshold: COAL_SPEC.moistureMax,
      direction: "max",
      unit: "%",
      pass: sample.moisturePct <= COAL_SPEC.moistureMax,
      margin: round(COAL_SPEC.moistureMax - sample.moisturePct, 2),
    },
    {
      key: "ash",
      label: "Ash",
      actual: sample.ashPct,
      threshold: COAL_SPEC.ashMax,
      direction: "max",
      unit: "%",
      pass: sample.ashPct <= COAL_SPEC.ashMax,
      margin: round(COAL_SPEC.ashMax - sample.ashPct, 2),
    },
    {
      key: "sulphur",
      label: "Sulphur",
      actual: sample.sulphurPct,
      threshold: COAL_SPEC.sulphurMax,
      direction: "max",
      unit: "%",
      pass: sample.sulphurPct <= COAL_SPEC.sulphurMax,
      margin: round(COAL_SPEC.sulphurMax - sample.sulphurPct, 2),
    },
  ];
  const passed = results.filter((result) => result.pass).length;
  return {
    results,
    passed,
    total: results.length,
    allPass: passed === results.length,
  };
}

export function buildStockpileSnapshot(
  input: BuildStockpileSnapshotInput
): StockpileSnapshot {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const generatedMs = new Date(generatedAt).getTime();
  const windowMs = input.windowDays * 24 * 60 * 60 * 1000;
  const cutoffMs = generatedMs - windowMs;

  const inWindowMovements = input.movements
    .filter((movement) => {
      const time = new Date(movement.occurredAt).getTime();
      return Number.isFinite(time) && time >= cutoffMs;
    })
    .slice()
    .sort(
      (a, b) =>
        new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime() ||
        Number(a.id) - Number(b.id)
    );

  const inWindowSamples = input.qualitySamples
    .filter((sample) => {
      const time = new Date(sample.sampledAt).getTime();
      return Number.isFinite(time) && time >= cutoffMs;
    })
    .slice()
    .sort(
      (a, b) =>
        new Date(b.sampledAt).getTime() - new Date(a.sampledAt).getTime() ||
        Number(b.id) - Number(a.id)
    );

  const metrics = input.metrics;
  const ledgerClosingMT =
    inWindowMovements.length > 0
      ? inWindowMovements[inWindowMovements.length - 1].balanceAfterMT
      : (metrics?.stockpileMT ?? 0);
  const firstMovement = inWindowMovements[0];
  const ledgerOpeningMT =
    firstMovement?.movementType === "Opening"
      ? firstMovement.balanceAfterMT
      : firstMovement
        ? round(firstMovement.balanceAfterMT - firstMovement.quantityMT, 2)
        : ledgerClosingMT;
  const stockpileMT = metrics
    ? metrics.stockpileMT
    : input.movements.length > 0
      ? input.movements.reduce((latest, movement) =>
          new Date(movement.occurredAt).getTime() >
          new Date(latest.occurredAt).getTime()
            ? movement
            : latest
        ).balanceAfterMT
      : ledgerClosingMT;

  const windowReceiptsMT = round(
    inWindowMovements
      .filter((movement) => movement.movementType === "Receipt")
      .reduce((sum, movement) => sum + movement.quantityMT, 0),
    2
  );
  const windowLoadsMT = round(
    Math.abs(
      inWindowMovements
        .filter((movement) => movement.movementType === "Load")
        .reduce((sum, movement) => sum + movement.quantityMT, 0)
    ),
    2
  );
  const windowAdjustmentsMT = round(
    inWindowMovements
      .filter((movement) => movement.movementType === "Adjustment")
      .reduce((sum, movement) => sum + movement.quantityMT, 0),
    2
  );
  const windowNetMT = round(ledgerClosingMT - ledgerOpeningMT, 2);

  const crushedMTToday = metrics?.crushedMTToday ?? 0;
  const weighedMTToday = metrics?.weighedMTToday ?? 0;
  const bargeLoadedMTToday = metrics?.bargeLoadedMTToday ?? 0;
  const weighbridgeVarianceMT = round(weighedMTToday - crushedMTToday, 2);
  const weighbridgeVariancePct =
    crushedMTToday > 0
      ? round((weighbridgeVarianceMT / crushedMTToday) * 100, 2)
      : 0;
  const draftSurveyVariancePct = metrics?.draftSurveyVariancePct ?? 0;

  const latestSample = inWindowSamples[0] ?? null;
  const latestAssessment = latestSample
    ? assessCoalQuality(latestSample)
    : null;
  const qualityBreachCount = inWindowSamples.filter(
    (sample) => !assessCoalQuality(sample).allPass
  ).length;

  const summary: StockpileSummary = {
    stockpileMT,
    ledgerOpeningMT,
    ledgerClosingMT,
    windowReceiptsMT,
    windowLoadsMT,
    windowAdjustmentsMT,
    windowNetMT,
    movementCount: inWindowMovements.length,
    crushedMTToday,
    weighedMTToday,
    bargeLoadedMTToday,
    todayNetMT: round(crushedMTToday - bargeLoadedMTToday, 2),
    weighbridgeVarianceMT,
    weighbridgeVariancePct,
    weighbridgeWithinTolerance:
      Math.abs(weighbridgeVariancePct) <= WEIGHBRIDGE_TOLERANCE_PCT,
    draftSurveyVariancePct,
    draftWithinTolerance:
      Math.abs(draftSurveyVariancePct) <= DRAFT_SURVEY_TOLERANCE_PCT,
    latestGAR: latestSample?.garKcal ?? metrics?.qualityGAR ?? 0,
    latestMoisturePct: latestSample?.moisturePct ?? metrics?.moisturePct ?? 0,
    latestAshPct: latestSample?.ashPct ?? metrics?.ashPct ?? 0,
    latestSulphurPct: latestSample?.sulphurPct ?? metrics?.sulphurPct ?? 0,
  };

  return {
    generatedAt,
    windowDays: input.windowDays,
    summary,
    movements: inWindowMovements,
    qualitySamples: inWindowSamples,
    latestQuality: {
      sample: latestSample,
      assessment: latestAssessment,
    },
    qualityBreachCount,
    specs: COAL_SPEC,
    tolerances: {
      weighbridgePct: WEIGHBRIDGE_TOLERANCE_PCT,
      draftSurveyPct: DRAFT_SURVEY_TOLERANCE_PCT,
    },
  };
}
