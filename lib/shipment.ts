import type { BargeShipment } from "./ops-store";

export const SHIPMENT_JETTIES = [
  "Jetty A — Pit B river",
  "Jetty B — ROM conveyor",
] as const;
export type ShipmentJetty = (typeof SHIPMENT_JETTIES)[number];

export const SHIPMENT_DESTINATIONS = [
  "Muara Berau anchorage",
  "Taboneo anchorage",
] as const;
export type ShipmentDestination = (typeof SHIPMENT_DESTINATIONS)[number];

export const SHIPMENT_INPUT_LIMITS = {
  nameMin: 2,
  nameMax: 60,
  coalMin: 1000,
  coalMax: 15000,
  garMin: 2000,
  garMax: 6500,
  moistureMin: 5,
  moistureMax: 45,
  ashMin: 1,
  ashMax: 25,
  sulphurMin: 0.05,
  sulphurMax: 3,
  remarksMax: 300,
  laycanMaxDays: 30,
} as const;

export interface NewShipmentInput {
  bargeName: string;
  tugName: string;
  jetty: string;
  destination: string;
  coalMT: number;
  qualityGAR: number;
  ashPct: number;
  moisturePct: number;
  sulphurPct: number;
  laycanStart: string;
  laycanEnd: string;
  remarks?: string;
}

export type NewShipmentPlan = BargeShipment;

export type NewShipmentValidation =
  | { ok: true; shipment: NewShipmentPlan }
  | { ok: false; error: string };

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function nextShipmentId(existingIds: string[]): string {
  let max = 0;
  for (const id of existingIds) {
    const match = /^BGE-(\d+)$/.exec(id);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > max) max = value;
    }
  }
  return `BGE-${String(max > 0 ? max + 1 : 3001).padStart(4, "0")}`;
}

export function parseShipmentDate(value: string): string | null {
  if (!ISO_DATE_PATTERN.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== value) return null;
  return value;
}

export function laycanDaysBetween(start: string, end: string): number | null {
  const startDate = parseShipmentDate(start);
  const endDate = parseShipmentDate(end);
  if (!startDate || !endDate) return null;
  const diff =
    (Date.parse(`${endDate}T00:00:00.000Z`) -
      Date.parse(`${startDate}T00:00:00.000Z`)) /
    86_400_000;
  return Math.round(diff);
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

export function buildNewShipment(
  input: NewShipmentInput,
  existingIds: string[],
  existingActiveBargeNames: string[]
): NewShipmentValidation {
  const limits = SHIPMENT_INPUT_LIMITS;
  const bargeName = input.bargeName.replace(/\s+/g, " ").trim();
  if (bargeName.length < limits.nameMin) {
    return { ok: false, error: "Enter a barge name (at least 2 characters)." };
  }
  if (bargeName.length > limits.nameMax) {
    return { ok: false, error: "Keep the barge name under 60 characters." };
  }
  const tugName = input.tugName.replace(/\s+/g, " ").trim();
  if (tugName.length < limits.nameMin) {
    return { ok: false, error: "Enter a tug name (at least 2 characters)." };
  }
  if (tugName.length > limits.nameMax) {
    return { ok: false, error: "Keep the tug name under 60 characters." };
  }
  const duplicate = existingActiveBargeNames.some(
    (name) => name.trim().toLowerCase() === bargeName.toLowerCase()
  );
  if (duplicate) {
    return {
      ok: false,
      error: `An active barge named ${bargeName} already exists.`,
    };
  }
  if (!(SHIPMENT_JETTIES as readonly string[]).includes(input.jetty)) {
    return { ok: false, error: "Choose a valid jetty." };
  }
  if (
    !(SHIPMENT_DESTINATIONS as readonly string[]).includes(input.destination)
  ) {
    return { ok: false, error: "Choose a valid anchorage destination." };
  }
  if (!isFiniteNumber(input.coalMT) || !hasAtMostTwoDecimals(input.coalMT)) {
    return {
      ok: false,
      error: "Coal volume must be a number with up to two decimals.",
    };
  }
  if (input.coalMT < limits.coalMin || input.coalMT > limits.coalMax) {
    return {
      ok: false,
      error: "Coal volume must be between 1,000 and 15,000 MT.",
    };
  }
  if (!isFiniteNumber(input.qualityGAR) || !Number.isInteger(input.qualityGAR)) {
    return {
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    };
  }
  if (input.qualityGAR < limits.garMin || input.qualityGAR > limits.garMax) {
    return {
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    };
  }
  if (!isFiniteNumber(input.moisturePct) || !hasAtMostTwoDecimals(input.moisturePct)) {
    return {
      ok: false,
      error: "Moisture must be a number with up to two decimals.",
    };
  }
  if (
    input.moisturePct < limits.moistureMin ||
    input.moisturePct > limits.moistureMax
  ) {
    return { ok: false, error: "Moisture must be between 5% and 45%." };
  }
  if (!isFiniteNumber(input.ashPct) || !hasAtMostTwoDecimals(input.ashPct)) {
    return { ok: false, error: "Ash must be a number with up to two decimals." };
  }
  if (input.ashPct < limits.ashMin || input.ashPct > limits.ashMax) {
    return { ok: false, error: "Ash must be between 1% and 25%." };
  }
  if (
    !isFiniteNumber(input.sulphurPct) ||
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
  if (!parseShipmentDate(input.laycanStart)) {
    return { ok: false, error: "Choose a valid laycan start date." };
  }
  if (!parseShipmentDate(input.laycanEnd)) {
    return { ok: false, error: "Choose a valid laycan end date." };
  }
  const days = laycanDaysBetween(input.laycanStart, input.laycanEnd);
  if (days === null || days < 0) {
    return {
      ok: false,
      error: "Laycan end date cannot be before the start date.",
    };
  }
  if (days > limits.laycanMaxDays) {
    return {
      ok: false,
      error: "Keep the laycan window at 30 days or fewer.",
    };
  }
  const remarks = (input.remarks ?? "").trim();
  if (remarks.length > limits.remarksMax) {
    return { ok: false, error: "Keep barge remarks under 300 characters." };
  }
  return {
    ok: true,
    shipment: {
      id: nextShipmentId(existingIds),
      bargeName,
      tugName,
      jetty: input.jetty,
      destination: input.destination,
      coalMT: input.coalMT,
      qualityGAR: input.qualityGAR,
      ashPct: input.ashPct,
      moisturePct: input.moisturePct,
      sulphurPct: input.sulphurPct,
      status: "Loading",
      laycanStart: input.laycanStart,
      laycanEnd: input.laycanEnd,
      demurrageUSD: 0,
      remarks,
    },
  };
}
