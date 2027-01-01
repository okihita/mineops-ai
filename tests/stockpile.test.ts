import { describe, expect, it } from "vitest";
import {
  COAL_SPEC,
  assessCoalQuality,
  buildStockpileSnapshot,
  formatQualitySamplesCsv,
  formatStockpileMovementsCsv,
  validateQualitySampleInput,
  validateStockpileAdjustment,
  type QualitySample,
  type StockpileMovement,
} from "@/lib/stockpile";
import type { PortMetrics } from "@/lib/ops-store";

const NOW = "2027-01-01T10:00:00.000Z";

const METRICS: PortMetrics = {
  stockpileMT: 12480,
  crushedMTToday: 3840,
  weighedMTToday: 3895,
  bargeLoadedMTToday: 7800,
  qualityGAR: 4210,
  moisturePct: 28.2,
  ashPct: 5.1,
  sulphurPct: 0.74,
  draftSurveyVariancePct: 0.42,
  updatedAt: "2027-01-01T05:20:54.141Z",
};

function movement(
  id: number,
  occurredAt: string,
  movementType: StockpileMovement["movementType"],
  reference: string,
  quantityMT: number,
  balanceAfterMT: number
): StockpileMovement {
  return {
    id: String(id),
    occurredAt,
    movementType,
    reference,
    description: `${movementType} ${reference}`,
    quantityMT,
    balanceAfterMT,
    source: "seed",
    recordedBy: null,
  };
}

const MOVEMENTS: StockpileMovement[] = [
  movement(1, "2026-12-08T02:00:00.000Z", "Opening", "OPEN-0001", 17180, 17180),
  movement(2, "2026-12-23T01:00:00.000Z", "Receipt", "CR-0924", 3760, 20940),
  movement(3, "2026-12-23T06:00:00.000Z", "Load", "BGE-3003", -7500, 13440),
  movement(4, "2026-12-25T02:00:00.000Z", "Receipt", "CR-0926", 3680, 17120),
  movement(5, "2026-12-26T05:00:00.000Z", "Load", "BGE-3004", -8100, 9020),
  movement(6, "2026-12-27T00:00:00.000Z", "Receipt", "CR-0928", 3900, 12920),
  movement(7, "2026-12-27T04:00:00.000Z", "Adjustment", "ADJ-DIP-01", 120, 13040),
  movement(8, "2026-12-28T03:00:00.000Z", "Receipt", "CR-0929", 3840, 16880),
  movement(9, "2026-12-29T06:00:00.000Z", "Load", "BGE-3006", -7900, 8980),
  movement(10, "2026-12-30T02:00:00.000Z", "Receipt", "CR-1001", 3700, 12680),
  movement(11, "2026-12-31T03:00:00.000Z", "Receipt", "CR-1002", 3760, 16440),
  movement(12, "2027-01-01T05:00:00.000Z", "Receipt", "CR-1003", 3840, 20280),
  movement(13, "2027-01-01T08:00:00.000Z", "Load", "BGE-3005", -7800, 12480),
];

function sample(
  id: number,
  sampledAt: string,
  sampleSource: QualitySample["sampleSource"],
  garKcal: number,
  moisturePct: number,
  ashPct: number,
  sulphurPct: number
): QualitySample {
  return {
    id: String(id),
    sampledAt,
    sampleSource,
    reference: `S-${id}`,
    garKcal,
    moisturePct,
    ashPct,
    sulphurPct,
    notes: "",
  };
}

const SAMPLES: QualitySample[] = [
  sample(1, "2026-12-03T03:00:00.000Z", "ROM", 4185, 29.1, 5.2, 0.72),
  sample(2, "2026-12-19T03:00:00.000Z", "Stockpile", 4195, 29.6, 5.2, 0.74),
  sample(3, "2026-12-30T03:00:00.000Z", "Stockpile", 4205, 28.5, 5.0, 0.72),
  sample(4, "2027-01-01T05:00:00.000Z", "Stockpile", 4210, 28.2, 5.1, 0.74),
];

describe("buildStockpileSnapshot", () => {
  it("reconciles opening + receipts + adjustments - loads to the closing balance", () => {
    const snapshot = buildStockpileSnapshot({
      movements: MOVEMENTS,
      qualitySamples: SAMPLES,
      metrics: METRICS,
      windowDays: 30,
      generatedAt: NOW,
    });
    expect(snapshot.windowDays).toBe(30);
    expect(snapshot.summary).toMatchObject({
      stockpileMT: 12480,
      ledgerOpeningMT: 17180,
      ledgerClosingMT: 12480,
      windowReceiptsMT: 26480,
      windowLoadsMT: 31300,
      windowAdjustmentsMT: 120,
      windowNetMT: -4700,
      movementCount: 13,
      crushedMTToday: 3840,
      weighedMTToday: 3895,
      bargeLoadedMTToday: 7800,
      todayNetMT: -3960,
      weighbridgeVarianceMT: 55,
      weighbridgeVariancePct: 1.43,
      weighbridgeWithinTolerance: true,
      draftSurveyVariancePct: 0.42,
      draftWithinTolerance: true,
      latestGAR: 4210,
      latestMoisturePct: 28.2,
      latestAshPct: 5.1,
      latestSulphurPct: 0.74,
    });
    expect(snapshot.summary.ledgerOpeningMT + snapshot.summary.windowReceiptsMT + snapshot.summary.windowAdjustmentsMT - snapshot.summary.windowLoadsMT).toBe(
      snapshot.summary.ledgerClosingMT
    );
    expect(snapshot.movements[0].reference).toBe("OPEN-0001");
    expect(snapshot.movements[12].balanceAfterMT).toBe(12480);
  });

  it("recomputes opening balance and window totals when older movements roll out", () => {
    const snapshot = buildStockpileSnapshot({
      movements: MOVEMENTS,
      qualitySamples: SAMPLES,
      metrics: METRICS,
      windowDays: 7,
      generatedAt: NOW,
    });
    // Movements strictly inside 2026-12-25T10:00Z onward: rows 5 through 13.
    expect(snapshot.summary.movementCount).toBe(9);
    expect(snapshot.summary.ledgerOpeningMT).toBe(17120);
    expect(snapshot.summary.ledgerClosingMT).toBe(12480);
    expect(snapshot.summary.windowReceiptsMT).toBe(19040);
    expect(snapshot.summary.windowLoadsMT).toBe(23800);
    expect(snapshot.summary.windowAdjustmentsMT).toBe(120);
    expect(snapshot.summary.windowNetMT).toBe(-4640);
    expect(snapshot.movements[0].reference).toBe("BGE-3004");

    const fourteen = buildStockpileSnapshot({
      movements: MOVEMENTS,
      qualitySamples: SAMPLES,
      metrics: METRICS,
      windowDays: 14,
      generatedAt: NOW,
    });
    expect(fourteen.summary.movementCount).toBe(12);
    expect(fourteen.summary.ledgerOpeningMT).toBe(17180);
    expect(fourteen.summary.ledgerClosingMT).toBe(12480);
    expect(fourteen.summary.windowReceiptsMT).toBe(26480);
    expect(fourteen.summary.windowLoadsMT).toBe(31300);
    expect(fourteen.summary.windowAdjustmentsMT).toBe(120);
    expect(fourteen.movements[0].reference).toBe("CR-0924");
  });

  it("evaluates latest quality sample and counts spec breaches inside the window", () => {
    const snapshot = buildStockpileSnapshot({
      movements: MOVEMENTS,
      qualitySamples: SAMPLES,
      metrics: METRICS,
      windowDays: 30,
      generatedAt: NOW,
    });
    expect(snapshot.qualitySamples).toHaveLength(4);
    expect(snapshot.qualitySamples[0].reference).toBe("S-4");
    expect(snapshot.latestQuality.sample?.garKcal).toBe(4210);
    expect(snapshot.latestQuality.assessment).toMatchObject({
      passed: 4,
      total: 4,
      allPass: true,
    });
    expect(snapshot.qualityBreachCount).toBe(2);

    const recent = buildStockpileSnapshot({
      movements: MOVEMENTS,
      qualitySamples: SAMPLES,
      metrics: METRICS,
      windowDays: 7,
      generatedAt: NOW,
    });
    expect(recent.qualitySamples).toHaveLength(2);
    expect(recent.qualityBreachCount).toBe(0);
    expect(recent.latestQuality.sample?.reference).toBe("S-4");
  });

  it("falls back to the latest ledger balance when port metrics are absent", () => {
    const snapshot = buildStockpileSnapshot({
      movements: MOVEMENTS,
      qualitySamples: [],
      metrics: null,
      windowDays: 30,
      generatedAt: NOW,
    });
    expect(snapshot.summary.stockpileMT).toBe(12480);
    expect(snapshot.summary.crushedMTToday).toBe(0);
    expect(snapshot.summary.weighbridgeVarianceMT).toBe(0);
    expect(snapshot.summary.weighbridgeWithinTolerance).toBe(true);
    expect(snapshot.latestQuality.sample).toBeNull();
    expect(snapshot.latestQuality.assessment).toBeNull();
    expect(snapshot.summary.latestGAR).toBe(0);

    const empty = buildStockpileSnapshot({
      movements: [],
      qualitySamples: [],
      metrics: null,
      windowDays: 7,
      generatedAt: NOW,
    });
    expect(empty.summary.stockpileMT).toBe(0);
    expect(empty.summary.movementCount).toBe(0);
    expect(empty.movements).toEqual([]);
  });
});

describe("assessCoalQuality", () => {
  it("checks spec thresholds exactly and reports margins", () => {
    const pass = assessCoalQuality({
      garKcal: COAL_SPEC.garMin,
      moisturePct: COAL_SPEC.moistureMax,
      ashPct: COAL_SPEC.ashMax,
      sulphurPct: COAL_SPEC.sulphurMax,
    });
    expect(pass.allPass).toBe(true);
    expect(pass.passed).toBe(4);
    expect(pass.results.map((result) => result.margin)).toEqual([0, 0, 0, 0]);

    const fail = assessCoalQuality({
      garKcal: 4190,
      moisturePct: 30.4,
      ashPct: 7.2,
      sulphurPct: 0.83,
    });
    expect(fail.allPass).toBe(false);
    expect(fail.passed).toBe(0);
    expect(fail.results.map((result) => result.pass)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(fail.results[0].margin).toBe(-10);
    expect(fail.results[1].margin).toBe(-0.4);
  });
});

describe("validateStockpileAdjustment", () => {
  it("accepts signed deltas within bounds and computes the next balance", () => {
    expect(
      validateStockpileAdjustment({
        deltaMT: 120.5,
        note: "Draft survey dip correction after re-survey.",
        stockpileMT: 12480,
      })
    ).toEqual({
      ok: true,
      nextStockpileMT: 12600.5,
      deltaMT: 120.5,
      note: "Draft survey dip correction after re-survey.",
    });
    expect(
      validateStockpileAdjustment({
        deltaMT: -80,
        note: "Stocktake variance correction",
        stockpileMT: 12480,
      })
    ).toMatchObject({ ok: true, nextStockpileMT: 12400, deltaMT: -80 });
  });

  it("rejects invalid deltas, notes and negative results", () => {
    expect(
      validateStockpileAdjustment({
        deltaMT: 0,
        note: "No movement today",
        stockpileMT: 12480,
      })
    ).toMatchObject({ ok: false });
    expect(
      validateStockpileAdjustment({
        deltaMT: 1.234,
        note: "Too precise delta",
        stockpileMT: 12480,
      })
    ).toMatchObject({ ok: false, error: "Use at most two decimal places." });
    expect(
      validateStockpileAdjustment({
        deltaMT: 5001,
        note: "Over the adjustment cap",
        stockpileMT: 12480,
      })
    ).toMatchObject({ ok: false });
    expect(
      validateStockpileAdjustment({
        deltaMT: 10,
        note: "no",
        stockpileMT: 12480,
      })
    ).toMatchObject({ ok: false });
    expect(
      validateStockpileAdjustment({
        deltaMT: -4000,
        note: "Would drive stockpile below zero",
        stockpileMT: 3000,
      })
    ).toMatchObject({
      ok: false,
      error: "Adjustment would make the stockpile negative.",
    });
  });
});


describe("validateQualitySampleInput", () => {
  const NOW_MS = Date.parse("2027-01-01T10:00:00.000Z");
  const BASE = {
    sampledAt: "2027-01-01T09:30:00.000Z",
    sampleSource: "Stockpile",
    reference: "  STK-011  ",
    garKcal: 4280,
    moisturePct: 27.4,
    ashPct: 4.8,
    sulphurPct: 0.62,
    notes: "  Jetty composite after blending.  ",
  };

  it("normalizes a valid manual sample", () => {
    const result = validateQualitySampleInput(BASE, NOW_MS);
    expect(result).toEqual({
      ok: true,
      sample: {
        sampledAt: "2027-01-01T09:30:00.000Z",
        sampleSource: "Stockpile",
        reference: "STK-011",
        garKcal: 4280,
        moisturePct: 27.4,
        ashPct: 4.8,
        sulphurPct: 0.62,
        notes: "Jetty composite after blending.",
      },
    });
    if (result.ok) {
      expect(
        assessCoalQuality(result.sample).allPass
      ).toBe(true);
    }
  });

  it("rejects bad sampling time, future skew and source", () => {
    expect(
      validateQualitySampleInput({ ...BASE, sampledAt: "" }, NOW_MS)
    ).toMatchObject({
      ok: false,
      error:
        "Sampling time must be a valid date-time (ISO with zone or WITA local time).",
    });
    expect(
      validateQualitySampleInput({ ...BASE, sampledAt: "not-a-date" }, NOW_MS)
    ).toMatchObject({ ok: false });
    expect(
      validateQualitySampleInput(
        { ...BASE, sampledAt: "2027-01-01T10:11:00.000Z" },
        NOW_MS
      )
    ).toEqual({
      ok: false,
      error: "Sampling time cannot be more than 10 minutes in the future.",
    });
    expect(
      validateQualitySampleInput(
        { ...BASE, sampledAt: "2027-01-01T10:09:00.000Z" },
        NOW_MS
      )
    ).toMatchObject({ ok: true });
    expect(
      validateQualitySampleInput({ ...BASE, sampleSource: "Pit" }, NOW_MS)
    ).toEqual({
      ok: false,
      error: "Sample source must be ROM, Stockpile or Barge loading.",
    });
    expect(
      validateQualitySampleInput({ ...BASE, reference: " X " }, NOW_MS)
    ).toEqual({
      ok: false,
      error: "Enter a sample reference (at least 2 characters).",
    });
    expect(
      validateQualitySampleInput(
        { ...BASE, reference: "R".repeat(41) },
        NOW_MS
      )
    ).toEqual({
      ok: false,
      error: "Keep the sample reference under 40 characters.",
    });
  });

  it("rejects out-of-range readings, excess decimals and long remarks", () => {
    expect(
      validateQualitySampleInput(
        { ...BASE, garKcal: 1999 },
        NOW_MS
      )
    ).toEqual({
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    });
    expect(
      validateQualitySampleInput(
        { ...BASE, garKcal: 4200.5 },
        NOW_MS
      )
    ).toEqual({
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    });
    expect(
      validateQualitySampleInput(
        { ...BASE, moisturePct: 4.9 },
        NOW_MS
      )
    ).toEqual({ ok: false, error: "Moisture must be between 5% and 45%." });
    expect(
      validateQualitySampleInput(
        { ...BASE, moisturePct: 27.456 },
        NOW_MS
      )
    ).toEqual({
      ok: false,
      error: "Moisture must be a number with up to two decimals.",
    });
    expect(
      validateQualitySampleInput({ ...BASE, ashPct: 26 }, NOW_MS)
    ).toEqual({ ok: false, error: "Ash must be between 1% and 25%." });
    expect(
      validateQualitySampleInput({ ...BASE, sulphurPct: 0.04 }, NOW_MS)
    ).toEqual({ ok: false, error: "Sulphur must be between 0.05% and 3%." });
    expect(
      validateQualitySampleInput(
        { ...BASE, notes: "x".repeat(501) },
        NOW_MS
      )
    ).toEqual({
      ok: false,
      error: "Keep sample remarks under 500 characters.",
    });
    expect(
      validateQualitySampleInput(
        { ...BASE, garKcal: Number.NaN },
        NOW_MS
      )
    ).toMatchObject({ ok: false });
  });
});


describe("stockpile CSV exports", () => {
  it("formats ledger movements with CSV escaping and CRLF line endings", () => {
    const rows = [
      movement(1, "2026-12-22T00:00:00.000Z", "Opening", "OPEN-001", 0, 17180),
      {
        ...movement(2, "2027-01-01T08:00:00.000Z", "Receipt", "CR-1001", 3840, 12480),
        description: 'Receipt from crusher, "ROM-A"\nshift measure',
        recordedBy: "Sari Wulandari",
      },
    ];
    const csv = formatStockpileMovementsCsv(rows);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "id,occurred_at,movement_type,reference,description,quantity_mt,balance_after_mt,source,recorded_by"
    );
    expect(lines[1]).toBe(
      "1,2026-12-22T00:00:00.000Z,Opening,OPEN-001,Opening OPEN-001,0,17180,seed,"
    );
    expect(lines[2]).toBe(
      '2,2027-01-01T08:00:00.000Z,Receipt,CR-1001,"Receipt from crusher, ""ROM-A""\nshift measure",3840,12480,seed,Sari Wulandari'
    );
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(formatStockpileMovementsCsv([])).toBe(
      "id,occurred_at,movement_type,reference,description,quantity_mt,balance_after_mt,source,recorded_by\r\n"
    );
  });

  it("formats quality samples with spec compliance columns", () => {
    const samples: QualitySample[] = [
      {
        id: "10",
        sampledAt: "2027-01-01T14:15:01.595Z",
        sampleSource: "Stockpile",
        reference: "STK-010",
        garKcal: 4210,
        moisturePct: 28.2,
        ashPct: 5.1,
        sulphurPct: 0.74,
        notes: "Composite, jetty stockpile",
      },
      {
        id: "11",
        sampledAt: "2027-01-01T19:15:00.000Z",
        sampleSource: "Barge loading",
        reference: "BGE-3007 load",
        garKcal: 4100,
        moisturePct: 29.1,
        ashPct: 5.4,
        sulphurPct: 0.78,
        notes: 'Rain "affected" top layer',
      },
    ];
    const csv = formatQualitySamplesCsv(samples);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "id,sampled_at,sample_source,reference,gar_kcal,moisture_pct,ash_pct,sulphur_pct,spec_passed,spec_total,spec_all_pass,notes"
    );
    expect(lines[1]).toBe(
      '10,2027-01-01T14:15:01.595Z,Stockpile,STK-010,4210,28.2,5.1,0.74,4,4,true,"Composite, jetty stockpile"'
    );
    expect(lines[2]).toBe(
      '11,2027-01-01T19:15:00.000Z,Barge loading,BGE-3007 load,4100,29.1,5.4,0.78,3,4,false,"Rain ""affected"" top layer"'
    );
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});
