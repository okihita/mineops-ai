import type { PortMetrics } from "./ops-store";
import { WEIGHBRIDGE_TOLERANCE_PCT } from "./stockpile";

export const WEIGHBRIDGE_DESTINATIONS = [
  "Jetty stockpile",
  "ROM stockpile",
  "Barge loading",
] as const;
export type WeighbridgeDestination = (typeof WEIGHBRIDGE_DESTINATIONS)[number];

export const WEIGHBRIDGE_SHIFTS = ["day", "night"] as const;
export type WeighbridgeShift = (typeof WEIGHBRIDGE_SHIFTS)[number];

export const WEIGHBRIDGE_SOURCES = ["seed", "manual", "import"] as const;
export type WeighbridgeSource = (typeof WEIGHBRIDGE_SOURCES)[number];

export const WEIGHBRIDGE_CSV_HEADERS = [
  "ticket_no",
  "occurred_at",
  "shift_id",
  "unit_id",
  "route",
  "destination",
  "gross_mt",
  "tare_mt",
] as const;

export const WEIGHBRIDGE_MAX_IMPORT_ROWS = 500;

/** Dump trucks in the demo roster (day/night shifts share these units). */
export const WEIGHBRIDGE_TRUCKS = [
  "DT-101",
  "DT-102",
  "DT-104",
  "DT-105",
  "DT-108",
  "DT-109",
] as const;

export const WEIGHBRIDGE_ROUTES = [
  "ROM Stockpile -> Jetty",
  "Pit A -> ROM Stockpile",
  "Pit B -> Jetty",
  "Pit C -> ROM Stockpile",
] as const;

export const WEIGHBRIDGE_CSV_TEMPLATE = `${WEIGHBRIDGE_CSV_HEADERS.join(",")}
WB-DEMO-001,2027-01-01T08:15:00+08:00,day,DT-101,ROM Stockpile -> Jetty,Jetty stockpile,77.45,23.4
WB-DEMO-002,2027-01-01T08:27:00+08:00,day,DT-102,ROM Stockpile -> Jetty,Jetty stockpile,76.9,22.8
WB-DEMO-003,2027-01-01T08:41:00+08:00,day,DT-104,ROM Stockpile -> Jetty,Jetty stockpile,78.2,24.1
`;

export interface WeighbridgeTicket {
  id: string;
  ticketNo: string;
  occurredAt: string;
  shiftId: WeighbridgeShift;
  unitId: string;
  route: string;
  destination: WeighbridgeDestination;
  grossMT: number;
  tareMT: number;
  netMT: number;
  source: WeighbridgeSource;
  batchId: string | null;
  batchFilename: string | null;
}

export interface WeighbridgeImportBatch {
  id: string;
  filename: string;
  rowCount: number;
  totalNetMT: number;
  createdAt: string;
  createdByName: string | null;
}

export interface RawWeighbridgeTicketInput {
  ticketNo: string;
  occurredAt: string;
  shiftId: string;
  unitId: string;
  route: string;
  destination: string;
  grossMT: number | string;
  tareMT: number | string;
}

export interface WeighbridgeTicketInput {
  ticketNo: string;
  occurredAt: string;
  shiftId: WeighbridgeShift;
  unitId: string;
  route: string;
  destination: WeighbridgeDestination;
  grossMT: number;
  tareMT: number;
  netMT: number;
}

export interface WeighbridgeIssue {
  row: number;
  ticketNo?: string;
  field?: string;
  message: string;
}

export interface WeighbridgeTicketValidation {
  ok: boolean;
  ticket: WeighbridgeTicketInput | null;
  issues: WeighbridgeIssue[];
}

export interface WeighbridgeCsvPreviewRow {
  row: number;
  ticketNo: string;
  occurredAt: string;
  shiftId: string;
  unitId: string;
  route: string;
  destination: string;
  grossMT: string;
  tareMT: string;
  netMT: string;
  status: "ready" | "error";
  errors: string[];
}

export interface WeighbridgeCsvParseResult {
  headers: string[];
  headerErrors: string[];
  rows: WeighbridgeCsvPreviewRow[];
  errors: WeighbridgeIssue[];
  normalized: WeighbridgeTicketInput[];
  validCount: number;
  totalRows: number;
  totalNetMT: number;
  ok: boolean;
}

export interface WeighbridgeSummary {
  ticketCount: number;
  grossMT: number;
  tareMT: number;
  netMT: number;
  avgNetMT: number;
  dayCount: number;
  nightCount: number;
  manualCount: number;
  importCount: number;
  seedCount: number;
  batchCount: number;
  truckCount: number;
  portWeighedMT: number;
  crushedMTToday: number;
  ticketVsPortMT: number;
  portVarianceMT: number;
  portVariancePct: number;
  portWithinTolerance: boolean;
}

export interface WeighbridgeSnapshot {
  generatedAt: string;
  summary: WeighbridgeSummary;
  tickets: WeighbridgeTicket[];
  batches: WeighbridgeImportBatch[];
  latestBatch: WeighbridgeImportBatch | null;
  destinations: typeof WEIGHBRIDGE_DESTINATIONS;
  maxImportRows: number;
  tolerancePct: number;
}

export interface BuildWeighbridgeSnapshotInput {
  tickets: WeighbridgeTicket[];
  batches: WeighbridgeImportBatch[];
  metrics: PortMetrics | null;
  generatedAt?: string;
}

const TICKET_NO_PATTERN = /^[A-Z0-9][A-Z0-9._-]{2,31}$/;
const UNIT_PATTERN = /^DT-\d{3}$/;
const LOCAL_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const ZONED_TIME_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function toNumber(value: number | string): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

/**
 * Normalises weighbridge timestamps to UTC ISO strings. Timestamps without a
 * zone are interpreted as WITA (UTC+8), matching the site shift clock.
 */
export function normalizeWeighbridgeTimestamp(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const local = LOCAL_TIME_PATTERN.exec(trimmed);
  if (local) {
    const [, year, month, day, hour, minute, second = "00"] = local;
    const y = Number(year);
    const mo = Number(month);
    const d = Number(day);
    const h = Number(hour);
    const mi = Number(minute);
    const s = Number(second);
    if (h > 23 || mi > 59 || s > 59) return null;
    const utcMs = Date.UTC(y, mo - 1, d, h - 8, mi, s);
    const date = new Date(utcMs);
    if (Number.isNaN(date.getTime())) return null;
    // Verify the calendar date did not roll over (e.g. 2027-02-30).
    const localProbe = new Date(utcMs + 8 * 3_600_000);
    if (
      localProbe.getUTCFullYear() !== y ||
      localProbe.getUTCMonth() + 1 !== mo ||
      localProbe.getUTCDate() !== d ||
      localProbe.getUTCHours() !== h ||
      localProbe.getUTCMinutes() !== mi
    ) {
      return null;
    }
    return date.toISOString();
  }
  if (!ZONED_TIME_PATTERN.test(trimmed)) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function normalizeDestination(value: string): WeighbridgeDestination | null {
  const trimmed = value.trim().toLowerCase();
  return (
    WEIGHBRIDGE_DESTINATIONS.find(
      (destination) => destination.toLowerCase() === trimmed
    ) ?? null
  );
}

export function validateWeighbridgeTicket(
  raw: RawWeighbridgeTicketInput,
  row = 1
): WeighbridgeTicketValidation {
  const issues: WeighbridgeIssue[] = [];
  const rawTicketNo = raw.ticketNo.trim();
  const ticketNo = rawTicketNo.toUpperCase();
  if (!ticketNo) {
    issues.push({
      row,
      field: "ticket_no",
      message: "Ticket number is required.",
    });
  } else if (!TICKET_NO_PATTERN.test(ticketNo)) {
    issues.push({
      row,
      ticketNo,
      field: "ticket_no",
      message:
        "Ticket number must be 3–32 letters, digits, dots, dashes or underscores.",
    });
  }

  const occurredAt = normalizeWeighbridgeTimestamp(raw.occurredAt);
  if (!occurredAt) {
    issues.push({
      row,
      ticketNo,
      field: "occurred_at",
      message:
        "Weighing time must be a valid date-time (ISO with zone or WITA local time).",
    });
  }

  const shiftId = raw.shiftId.trim().toLowerCase();
  if (shiftId !== "day" && shiftId !== "night") {
    issues.push({
      row,
      ticketNo,
      field: "shift_id",
      message: "Shift must be day or night.",
    });
  }

  const unitId = raw.unitId.trim().toUpperCase();
  if (!unitId) {
    issues.push({
      row,
      ticketNo,
      field: "unit_id",
      message: "Truck unit is required.",
    });
  } else if (!UNIT_PATTERN.test(unitId)) {
    issues.push({
      row,
      ticketNo,
      field: "unit_id",
      message: "Unit must be a dump truck (DT-###).",
    });
  }

  const route = raw.route.trim();
  if (route.length < 3 || route.length > 80) {
    issues.push({
      row,
      ticketNo,
      field: "route",
      message: "Route must be 3–80 characters.",
    });
  }

  const destination = normalizeDestination(raw.destination);
  if (!destination) {
    issues.push({
      row,
      ticketNo,
      field: "destination",
      message: `Destination must be one of: ${WEIGHBRIDGE_DESTINATIONS.join(", ")}.`,
    });
  }

  const gross = toNumber(raw.grossMT);
  const tare = toNumber(raw.tareMT);
  if (gross === null) {
    issues.push({
      row,
      ticketNo,
      field: "gross_mt",
      message: "Gross weight must be a number.",
    });
  } else if (gross < 10 || gross > 150) {
    issues.push({
      row,
      ticketNo,
      field: "gross_mt",
      message: "Gross weight must be between 10 and 150 MT.",
    });
  } else if (!hasAtMostTwoDecimals(gross)) {
    issues.push({
      row,
      ticketNo,
      field: "gross_mt",
      message: "Gross weight can have at most two decimals.",
    });
  }
  if (tare === null) {
    issues.push({
      row,
      ticketNo,
      field: "tare_mt",
      message: "Tare weight must be a number.",
    });
  } else if (tare < 5 || tare > 50) {
    issues.push({
      row,
      ticketNo,
      field: "tare_mt",
      message: "Tare weight must be between 5 and 50 MT.",
    });
  } else if (!hasAtMostTwoDecimals(tare)) {
    issues.push({
      row,
      ticketNo,
      field: "tare_mt",
      message: "Tare weight can have at most two decimals.",
    });
  }

  let netMT = 0;
  if (gross !== null && tare !== null) {
    if (gross <= tare) {
      issues.push({
        row,
        ticketNo,
        field: "net_mt",
        message: "Gross weight must be greater than tare weight.",
      });
    } else {
      netMT = round(gross - tare, 2);
      if (netMT < 1 || netMT > 120) {
        issues.push({
          row,
          ticketNo,
          field: "net_mt",
          message: "Net weight must be between 1 and 120 MT.",
        });
      }
    }
  }

  if (issues.length > 0 || !occurredAt || !destination) {
    return { ok: false, ticket: null, issues };
  }
  return {
    ok: true,
    ticket: {
      ticketNo,
      occurredAt,
      shiftId: shiftId as WeighbridgeShift,
      unitId,
      route,
      destination,
      grossMT: round(gross as number, 2),
      tareMT: round(tare as number, 2),
      netMT,
    },
    issues: [],
  };
}

export interface WeighbridgeBatchValidationOptions {
  existingTicketNos?: Set<string>;
  rowNumbers?: number[];
}

export function validateWeighbridgeBatch(
  rows: RawWeighbridgeTicketInput[],
  options: WeighbridgeBatchValidationOptions = {}
): { normalized: WeighbridgeTicketInput[]; issues: WeighbridgeIssue[] } {
  const normalized: WeighbridgeTicketInput[] = [];
  const issues: WeighbridgeIssue[] = [];
  const seen = new Map<string, number>();
  const existing = options.existingTicketNos;

  rows.forEach((raw, index) => {
    const row = options.rowNumbers?.[index] ?? index + 1;
    const result = validateWeighbridgeTicket(raw, row);
    if (!result.ok || !result.ticket) {
      issues.push(...result.issues);
      return;
    }
    const ticket = result.ticket;
    if (existing?.has(ticket.ticketNo)) {
      issues.push({
        row,
        ticketNo: ticket.ticketNo,
        field: "ticket_no",
        message: "Ticket already exists in the weighbridge register.",
      });
      return;
    }
    const previous = seen.get(ticket.ticketNo);
    if (previous !== undefined) {
      issues.push({
        row,
        ticketNo: ticket.ticketNo,
        field: "ticket_no",
        message: `Duplicate ticket number in this batch (first seen on row ${previous}).`,
      });
      return;
    }
    seen.set(ticket.ticketNo, row);
    normalized.push(ticket);
  });

  return { normalized, issues };
}

function splitCsvLine(line: string): { fields: string[]; error?: string } {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (inQuotes) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"' && current.length === 0) {
      inQuotes = true;
    } else if (char === ",") {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  if (inQuotes) {
    return { fields, error: "Unclosed quoted field." };
  }
  fields.push(current);
  return { fields };
}

export function parseWeighbridgeCsv(
  text: string,
  existingTicketNos: Set<string> = new Set()
): WeighbridgeCsvParseResult {
  const empty: WeighbridgeCsvParseResult = {
    headers: [],
    headerErrors: [],
    rows: [],
    errors: [],
    normalized: [],
    validCount: 0,
    totalRows: 0,
    totalNetMT: 0,
    ok: false,
  };
  const cleaned = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = cleaned.split("\n");
  const headerIndex = lines.findIndex((line) => line.trim() !== "");
  if (headerIndex === -1) {
    return { ...empty, headerErrors: ["CSV is empty."] };
  }
  const headerSplit = splitCsvLine(lines[headerIndex]);
  if (headerSplit.error) {
    return { ...empty, headerErrors: [headerSplit.error] };
  }
  const headers = headerSplit.fields.map((header) => header.trim());
  const normalizedHeaders = headers.map((header) => header.toLowerCase());
  const columns = new Map<string, number>();
  normalizedHeaders.forEach((header, index) => {
    if (!columns.has(header)) columns.set(header, index);
  });
  const missing = WEIGHBRIDGE_CSV_HEADERS.filter(
    (required) => !columns.has(required)
  );
  if (missing.length > 0) {
    return {
      ...empty,
      headers,
      headerErrors: [`Missing CSV column${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}.`],
    };
  }
  const expectedFields = headers.length;
  const requiredIndex = (name: (typeof WEIGHBRIDGE_CSV_HEADERS)[number]) =>
    columns.get(name) ?? 0;

  const previewRows: WeighbridgeCsvPreviewRow[] = [];
  const errors: WeighbridgeIssue[] = [];
  const normalized: WeighbridgeTicketInput[] = [];
  let totalNetMT = 0;
  const seen = new Map<string, number>();
  const rawRows: Array<{
    preview: WeighbridgeCsvPreviewRow;
    raw: RawWeighbridgeTicketInput;
  }> = [];

  for (let lineIndex = headerIndex + 1; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (line.trim() === "") continue;
    const rowNumber = lineIndex + 1;
    const parsedLine = splitCsvLine(line);
    const basePreview: WeighbridgeCsvPreviewRow = {
      row: rowNumber,
      ticketNo: "",
      occurredAt: "",
      shiftId: "",
      unitId: "",
      route: "",
      destination: "",
      grossMT: "",
      tareMT: "",
      netMT: "",
      status: "error",
      errors: [],
    };
    if (parsedLine.error) {
      basePreview.errors = [parsedLine.error];
      errors.push({ row: rowNumber, field: "csv", message: parsedLine.error });
      previewRows.push(basePreview);
      continue;
    }
    if (parsedLine.fields.length !== expectedFields) {
      const message = `Expected ${expectedFields} columns, found ${parsedLine.fields.length}.`;
      basePreview.errors = [message];
      errors.push({ row: rowNumber, field: "csv", message });
      previewRows.push(basePreview);
      continue;
    }
    const field = (name: (typeof WEIGHBRIDGE_CSV_HEADERS)[number]) =>
      parsedLine.fields[requiredIndex(name)] ?? "";
    const raw: RawWeighbridgeTicketInput = {
      ticketNo: field("ticket_no"),
      occurredAt: field("occurred_at"),
      shiftId: field("shift_id"),
      unitId: field("unit_id"),
      route: field("route"),
      destination: field("destination"),
      grossMT: field("gross_mt"),
      tareMT: field("tare_mt"),
    };
    const grossNum = toNumber(raw.grossMT);
    const tareNum = toNumber(raw.tareMT);
    const preview: WeighbridgeCsvPreviewRow = {
      ...basePreview,
      ticketNo: raw.ticketNo.trim().toUpperCase(),
      occurredAt: raw.occurredAt.trim(),
      shiftId: raw.shiftId.trim(),
      unitId: raw.unitId.trim().toUpperCase(),
      route: raw.route.trim(),
      destination: raw.destination.trim(),
      grossMT: String(raw.grossMT).trim(),
      tareMT: String(raw.tareMT).trim(),
      netMT:
        grossNum !== null && tareNum !== null && grossNum > tareNum
          ? round(grossNum - tareNum, 2).toFixed(2)
          : "—",
    };
    previewRows.push(preview);
    rawRows.push({ preview, raw });
  }

  if (rawRows.length > WEIGHBRIDGE_MAX_IMPORT_ROWS) {
    const message = `CSV has ${rawRows.length} ticket rows; the batch limit is ${WEIGHBRIDGE_MAX_IMPORT_ROWS}.`;
    errors.push({ row: 0, field: "file", message });
    return {
      headers,
      headerErrors: [],
      rows: previewRows,
      errors,
      normalized: [],
      validCount: 0,
      totalRows: rawRows.length,
      totalNetMT: 0,
      ok: false,
    };
  }

  rawRows.forEach(({ preview, raw }) => {
    const validation = validateWeighbridgeTicket(raw, preview.row);
    if (!validation.ok || !validation.ticket) {
      preview.errors = validation.issues.map((issue) => issue.message);
      errors.push(...validation.issues);
      return;
    }
    const ticket = validation.ticket;
    preview.ticketNo = ticket.ticketNo;
    preview.netMT = ticket.netMT.toFixed(2);
    if (existingTicketNos.has(ticket.ticketNo)) {
      preview.errors = ["Ticket already exists in the weighbridge register."];
      errors.push({
        row: preview.row,
        ticketNo: ticket.ticketNo,
        field: "ticket_no",
        message: "Ticket already exists in the weighbridge register.",
      });
      return;
    }
    const previous = seen.get(ticket.ticketNo);
    if (previous !== undefined) {
      preview.errors = [
        `Duplicate ticket number in this CSV (first seen on row ${previous}).`,
      ];
      errors.push({
        row: preview.row,
        ticketNo: ticket.ticketNo,
        field: "ticket_no",
        message: `Duplicate ticket number in this CSV (first seen on row ${previous}).`,
      });
      return;
    }
    seen.set(ticket.ticketNo, preview.row);
    preview.status = "ready";
    normalized.push(ticket);
    totalNetMT = round(totalNetMT + ticket.netMT, 2);
  });

  errors.sort((a, b) => a.row - b.row);

  return {
    headers,
    headerErrors: [],
    rows: previewRows,
    errors,
    normalized,
    validCount: normalized.length,
    totalRows: previewRows.length,
    totalNetMT,
    ok:
      previewRows.length > 0 &&
      errors.length === 0 &&
      normalized.length === previewRows.length,
  };
}

export function buildWeighbridgeSnapshot(
  input: BuildWeighbridgeSnapshotInput
): WeighbridgeSnapshot {
  const tickets = input.tickets
    .slice()
    .sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime() ||
        Number(b.id) - Number(a.id)
    );
  const batches = input.batches
    .slice()
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        Number(b.id) - Number(a.id)
    );

  const grossMT = round(
    tickets.reduce((sum, ticket) => sum + ticket.grossMT, 0),
    2
  );
  const tareMT = round(
    tickets.reduce((sum, ticket) => sum + ticket.tareMT, 0),
    2
  );
  const netMT = round(
    tickets.reduce((sum, ticket) => sum + ticket.netMT, 0),
    2
  );
  const avgNetMT =
    tickets.length > 0 ? round(netMT / tickets.length, 2) : 0;
  const dayCount = tickets.filter((ticket) => ticket.shiftId === "day").length;
  const nightCount = tickets.filter((ticket) => ticket.shiftId === "night").length;
  const manualCount = tickets.filter((ticket) => ticket.source === "manual").length;
  const importCount = tickets.filter((ticket) => ticket.source === "import").length;
  const seedCount = tickets.filter((ticket) => ticket.source === "seed").length;
  const portWeighedMT = input.metrics?.weighedMTToday ?? 0;
  const crushedMTToday = input.metrics?.crushedMTToday ?? 0;
  const portVarianceMT = round(portWeighedMT - crushedMTToday, 2);
  const portVariancePct =
    crushedMTToday > 0
      ? round((portVarianceMT / crushedMTToday) * 100, 2)
      : 0;

  return {
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    summary: {
      ticketCount: tickets.length,
      grossMT,
      tareMT,
      netMT,
      avgNetMT,
      dayCount,
      nightCount,
      manualCount,
      importCount,
      seedCount,
      batchCount: batches.length,
      truckCount: new Set(tickets.map((ticket) => ticket.unitId)).size,
      portWeighedMT,
      crushedMTToday,
      ticketVsPortMT: round(netMT - portWeighedMT, 2),
      portVarianceMT,
      portVariancePct,
      portWithinTolerance:
        Math.abs(portVariancePct) <= WEIGHBRIDGE_TOLERANCE_PCT,
    },
    tickets,
    batches,
    latestBatch: batches[0] ?? null,
    destinations: WEIGHBRIDGE_DESTINATIONS,
    maxImportRows: WEIGHBRIDGE_MAX_IMPORT_ROWS,
    tolerancePct: WEIGHBRIDGE_TOLERANCE_PCT,
  };
}
