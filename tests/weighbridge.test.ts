import { describe, expect, it } from "vitest";
import {
  WEIGHBRIDGE_CSV_TEMPLATE,
  buildWeighbridgeSnapshot,
  normalizeWeighbridgeTimestamp,
  parseWeighbridgeCsv,
  validateWeighbridgeBatch,
  validateWeighbridgeTicket,
  type RawWeighbridgeTicketInput,
  type WeighbridgeTicket,
  type WeighbridgeImportBatch,
} from "@/lib/weighbridge";
import type { PortMetrics } from "@/lib/ops-store";

const METRICS: PortMetrics = {
  stockpileMT: 12480,
  crushedMTToday: 175,
  weighedMTToday: 180,
  bargeLoadedMTToday: 0,
  qualityGAR: 4210,
  moisturePct: 28.2,
  ashPct: 5.1,
  sulphurPct: 0.74,
  draftSurveyVariancePct: 0.42,
  updatedAt: "2027-01-01T10:00:00.000Z",
};

function ticket(
  id: number,
  overrides: Partial<WeighbridgeTicket> = {}
): WeighbridgeTicket {
  return {
    id: String(id),
    ticketNo: `WB-270101-00${id}`,
    occurredAt: "2027-01-01T02:00:00.000Z",
    shiftId: "day",
    unitId: "DT-101",
    route: "ROM Stockpile -> Jetty",
    destination: "Jetty stockpile",
    grossMT: 70,
    tareMT: 22,
    netMT: 48,
    source: "import",
    batchId: "1",
    batchFilename: "batch.csv",
    ...overrides,
  };
}

const BATCHES: WeighbridgeImportBatch[] = [
  {
    id: "1",
    filename: "old.csv",
    rowCount: 10,
    totalNetMT: 500,
    createdAt: "2026-12-31T03:00:00.000Z",
    createdByName: "Sari Wulandari",
  },
  {
    id: "2",
    filename: "new.csv",
    rowCount: 2,
    totalNetMT: 120,
    createdAt: "2027-01-01T04:00:00.000Z",
    createdByName: "Rudi Hartono",
  },
];

describe("buildWeighbridgeSnapshot", () => {
  it("totals tickets, sorts newest first and reconciles against port metrics", () => {
    const snapshot = buildWeighbridgeSnapshot({
      tickets: [
        ticket(1, {
          occurredAt: "2027-01-01T01:00:00.000Z",
          shiftId: "night",
          source: "seed",
          unitId: "DT-102",
          grossMT: 84.5,
          tareMT: 23.5,
          netMT: 61,
        }),
        ticket(2, {
          occurredAt: "2027-01-01T03:00:00.000Z",
          source: "import",
          grossMT: 78.2,
          tareMT: 24.2,
          netMT: 54,
        }),
        ticket(3, {
          occurredAt: "2027-01-01T02:00:00.000Z",
          source: "manual",
          unitId: "DT-104",
          grossMT: 88.4,
          tareMT: 23.4,
          netMT: 65,
        }),
      ],
      batches: BATCHES,
      metrics: METRICS,
      generatedAt: "2027-01-01T10:00:00.000Z",
    });
    expect(snapshot.tickets.map((row) => row.id)).toEqual(["2", "3", "1"]);
    expect(snapshot.latestBatch?.id).toBe("2");
    expect(snapshot.summary).toMatchObject({
      ticketCount: 3,
      grossMT: 251.1,
      tareMT: 71.1,
      netMT: 180,
      avgNetMT: 60,
      dayCount: 2,
      nightCount: 1,
      manualCount: 1,
      importCount: 1,
      seedCount: 1,
      batchCount: 2,
      truckCount: 3,
      portWeighedMT: 180,
      crushedMTToday: 175,
      ticketVsPortMT: 0,
      portVarianceMT: 5,
      portVariancePct: 2.86,
      portWithinTolerance: false,
    });
    expect(snapshot.tolerancePct).toBe(1.5);
    expect(snapshot.maxImportRows).toBe(500);
  });

  it("handles an empty register and missing port metrics", () => {
    const snapshot = buildWeighbridgeSnapshot({
      tickets: [],
      batches: [],
      metrics: null,
      generatedAt: "2027-01-01T10:00:00.000Z",
    });
    expect(snapshot.summary).toMatchObject({
      ticketCount: 0,
      grossMT: 0,
      tareMT: 0,
      netMT: 0,
      avgNetMT: 0,
      dayCount: 0,
      nightCount: 0,
      manualCount: 0,
      importCount: 0,
      seedCount: 0,
      batchCount: 0,
      truckCount: 0,
      portWeighedMT: 0,
      crushedMTToday: 0,
      ticketVsPortMT: 0,
      portVarianceMT: 0,
      portVariancePct: 0,
      portWithinTolerance: true,
    });
    expect(snapshot.latestBatch).toBeNull();
    expect(snapshot.tickets).toEqual([]);
  });
});

describe("validateWeighbridgeTicket", () => {
  it("normalises a valid WITA-local ticket and computes net tonnes", () => {
    const result = validateWeighbridgeTicket(
      {
        ticketNo: "wb-270101-073",
        occurredAt: "2027-01-01T14:30",
        shiftId: "DAY",
        unitId: "dt-101",
        route: " ROM Stockpile -> Jetty ",
        destination: "jetty stockpile",
        grossMT: "78.45",
        tareMT: 23.4,
      },
      2
    );
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.ticket).toEqual({
      ticketNo: "WB-270101-073",
      occurredAt: "2027-01-01T06:30:00.000Z",
      shiftId: "day",
      unitId: "DT-101",
      route: "ROM Stockpile -> Jetty",
      destination: "Jetty stockpile",
      grossMT: 78.45,
      tareMT: 23.4,
      netMT: 55.05,
    });
  });

  it("reports each invalid field with its row number", () => {
    const result = validateWeighbridgeTicket(
      {
        ticketNo: "x",
        occurredAt: "2027-02-30T08:00",
        shiftId: "evening",
        unitId: "EX-07",
        route: "A",
        destination: "Elsewhere",
        grossMT: 40,
        tareMT: 40,
      },
      7
    );
    expect(result.ok).toBe(false);
    expect(result.ticket).toBeNull();
    expect(result.issues.map((issue) => issue.row)).toEqual([
      7, 7, 7, 7, 7, 7, 7,
    ]);
    expect(result.issues.map((issue) => issue.field)).toEqual([
      "ticket_no",
      "occurred_at",
      "shift_id",
      "unit_id",
      "route",
      "destination",
      "net_mt",
    ]);
    expect(
      validateWeighbridgeTicket({
        ticketNo: "WB-270101-074",
        occurredAt: "2027-01-01T08:00:00+08:00",
        shiftId: "day",
        unitId: "DT-102",
        route: "ROM Stockpile -> Jetty",
        destination: "Jetty stockpile",
        grossMT: 99.999,
        tareMT: 22.5,
      }).issues[0].message
    ).toBe("Gross weight can have at most two decimals.");
  });

  it("normalises zoned timestamps and rejects date-only or impossible dates", () => {
    expect(normalizeWeighbridgeTimestamp("2027-01-01 08:15")).toBe(
      "2027-01-01T00:15:00.000Z"
    );
    expect(normalizeWeighbridgeTimestamp("2027-01-01T08:15:30+08:00")).toBe(
      "2027-01-01T00:15:30.000Z"
    );
    expect(normalizeWeighbridgeTimestamp("2027-01-01T00:15:00.000Z")).toBe(
      "2027-01-01T00:15:00.000Z"
    );
    expect(normalizeWeighbridgeTimestamp("2027-02-30T08:00")).toBeNull();
    expect(normalizeWeighbridgeTimestamp("2027-01-01")).toBeNull();
    expect(normalizeWeighbridgeTimestamp("2027-01-01T25:00")).toBeNull();
    expect(normalizeWeighbridgeTimestamp("not a date")).toBeNull();
  });
});

describe("validateWeighbridgeBatch", () => {
  const base: RawWeighbridgeTicketInput = {
    ticketNo: "WB-270101-201",
    occurredAt: "2027-01-01T09:00:00+08:00",
    shiftId: "day",
    unitId: "DT-101",
    route: "ROM Stockpile -> Jetty",
    destination: "Jetty stockpile",
    grossMT: 77.5,
    tareMT: 23.4,
  };

  it("collects validation issues, existing register hits and in-batch duplicates", () => {
    const result = validateWeighbridgeBatch(
      [
        base,
        { ...base, occurredAt: "2027-01-01T09:10:00+08:00" },
        {
          ...base,
          ticketNo: "WB-270101-202",
          unitId: "EX-07",
        },
        {
          ...base,
          ticketNo: "WB-270101-203",
          occurredAt: "2027-01-01T09:20:00+08:00",
        },
      ],
      {
        existingTicketNos: new Set(["WB-270101-203"]),
        rowNumbers: [2, 3, 4, 5],
      }
    );
    expect(result.normalized).toHaveLength(1);
    expect(result.normalized[0].ticketNo).toBe("WB-270101-201");
    expect(result.normalized[0].netMT).toBe(54.1);
    expect(result.issues).toHaveLength(3);
    expect(result.issues[0]).toMatchObject({
      row: 3,
      ticketNo: "WB-270101-201",
      field: "ticket_no",
    });
    expect(result.issues[0].message).toContain("first seen on row 2");
    expect(result.issues[1]).toMatchObject({ row: 4, field: "unit_id" });
    expect(result.issues[2]).toMatchObject({
      row: 5,
      field: "ticket_no",
    });
    expect(result.issues[2].message).toContain("already exists");
  });
});

describe("parseWeighbridgeCsv", () => {
  it("parses the exported template into ready preview rows and exact net tonnes", () => {
    const result = parseWeighbridgeCsv(WEIGHBRIDGE_CSV_TEMPLATE);
    expect(result.ok).toBe(true);
    expect(result.headerErrors).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(3);
    expect(result.validCount).toBe(3);
    expect(result.totalRows).toBe(3);
    expect(result.totalNetMT).toBe(162.25);
    expect(result.normalized[0]).toMatchObject({
      ticketNo: "WB-DEMO-001",
      occurredAt: "2027-01-01T00:15:00.000Z",
      netMT: 54.05,
    });
    expect(result.rows.map((row) => row.status)).toEqual([
      "ready",
      "ready",
      "ready",
    ]);
    expect(result.rows[0].netMT).toBe("54.05");
  });

  it("handles BOM, CRLF, blank lines and quoted route commas", () => {
    const csv =
      "\uFEFF\r\n" +
      "ticket_no,occurred_at,shift_id,unit_id,route,destination,gross_mt,tare_mt,notes\r\n" +
      'WB-Q-001,2027-01-01T08:15,day,DT-102,"ROM Stockpile, North -> Jetty",Jetty stockpile,77.1,23.1,quoted route\r\n' +
      "\r\n" +
      "WB-Q-002,2027-01-01T08:25:00+08:00,night,DT-109,ROM Stockpile -> Jetty,ROM stockpile,80.25,24.25,ok\r\n";
    const result = parseWeighbridgeCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.headers).toHaveLength(9);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      row: 3,
      ticketNo: "WB-Q-001",
      route: "ROM Stockpile, North -> Jetty",
      status: "ready",
      netMT: "54.00",
    });
    expect(result.rows[1]).toMatchObject({
      row: 5,
      ticketNo: "WB-Q-002",
      shiftId: "night",
      status: "ready",
      netMT: "56.00",
    });
    expect(result.totalNetMT).toBe(110);
  });

  it("flags missing headers, bad column counts, validation errors, duplicates and oversize batches", () => {
    const missing = parseWeighbridgeCsv("ticket_no,gross_mt\nWB-1,80");
    expect(missing.ok).toBe(false);
    expect(missing.headerErrors[0]).toContain("Missing CSV column");

    const csv = [
      "ticket_no,occurred_at,shift_id,unit_id,route,destination,gross_mt,tare_mt",
      "WB-D-001,2027-01-01T09:00,day,DT-101,ROM Stockpile -> Jetty,Jetty stockpile,77.4,23.4",
      "WB-D-001,2027-01-01T09:10,day,DT-101,ROM Stockpile -> Jetty,Jetty stockpile,77.4,23.4",
      "WB-D-002,2027-01-01T09:20,day,DT-101,ROM Stockpile -> Jetty,Jetty stockpile,77.4",
      "WB-D-003,2027-01-01T09:30,day,EX-07,ROM Stockpile -> Jetty,Jetty stockpile,77.4,23.4",
      "WB-D-004,2027-01-01T09:40,day,DT-102,ROM Stockpile -> Jetty,Jetty stockpile,77.4,23.4",
    ].join("\n");
    const result = parseWeighbridgeCsv(csv, new Set(["WB-D-004"]));
    expect(result.ok).toBe(false);
    expect(result.totalRows).toBe(5);
    expect(result.validCount).toBe(1);
    expect(result.errors.map((issue) => issue.field)).toEqual([
      "ticket_no",
      "csv",
      "unit_id",
      "ticket_no",
    ]);
    expect(result.rows.map((row) => row.status)).toEqual([
      "ready",
      "error",
      "error",
      "error",
      "error",
    ]);
    expect(result.rows[3].errors[0]).toContain("DT-###");
    expect(result.rows[4].errors[0]).toContain("already exists");

    const header =
      "ticket_no,occurred_at,shift_id,unit_id,route,destination,gross_mt,tare_mt";
    const rows = Array.from(
      { length: 501 },
      (_, index) =>
        `WB-BIG-${String(index + 1).padStart(3, "0")},2027-01-01T09:00,day,DT-101,ROM Stockpile -> Jetty,Jetty stockpile,77.4,23.4`
    );
    const oversize = parseWeighbridgeCsv([header, ...rows].join("\n"));
    expect(oversize.ok).toBe(false);
    expect(oversize.errors[0].message).toContain("batch limit is 500");
    expect(oversize.normalized).toEqual([]);
  });
});
