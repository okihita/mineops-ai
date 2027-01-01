import type { ShiftId } from "./fleet-data";
import type { HandoverReport } from "./reporting";
import { can, type UserRole } from "./rbac";

export const HANDOVER_STATUSES = [
  "Published",
  "Acknowledged",
  "Superseded",
] as const;
export type HandoverStatus = (typeof HANDOVER_STATUSES)[number];

export const HANDOVER_NOTE_MIN = 8;
export const HANDOVER_NOTE_MAX = 600;
export const HANDOVER_ACK_NOTE_MAX = 500;

export interface ShiftHandover {
  id: string;
  shiftId: ShiftId;
  reportDate: string;
  status: HandoverStatus;
  coalMT: number;
  targetMT: number;
  attainmentPct: number;
  gapMT: number;
  riskCount: number;
  openActionCount: number;
  preparedNote: string;
  preparedBy: string | null;
  preparedByName: string;
  preparedAt: string;
  acknowledgedBy: string | null;
  acknowledgedByName: string | null;
  acknowledgedNote: string | null;
  acknowledgedAt: string | null;
  supersedesId: string | null;
  createdAt: string;
  snapshot: HandoverReport | null;
}

export interface ShiftHandoverHeadline {
  coalMT: number;
  targetMT: number;
  attainmentPct: number;
  gapMT: number;
  riskCount: number;
  openActionCount: number;
}

export interface HandoverAcknowledgementInput {
  status: HandoverStatus;
  preparedById: string | null;
  actorId: string;
  note: string;
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * WITA (UTC+8) calendar date for a point in time, formatted YYYY-MM-DD.
 * Date-only DB columns are compared against this value.
 */
export function witaDateString(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function formatReportDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return date;
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = match[3];
  const month = MONTHS_SHORT[monthIndex];
  if (!month) return date;
  return `${day} ${month} ${year}`;
}

export function validateHandoverNote(note: string): string | null {
  const trimmed = note.trim();
  if (trimmed.length < HANDOVER_NOTE_MIN) {
    return "Add at least 8 characters describing shift priorities and watch-outs.";
  }
  if (trimmed.length > HANDOVER_NOTE_MAX) {
    return "Keep the handover note under 600 characters.";
  }
  return null;
}

export function validateHandoverAcknowledge(
  input: HandoverAcknowledgementInput
): string | null {
  if (input.status === "Superseded") {
    return "Superseded handovers are read-only and cannot be acknowledged.";
  }
  if (input.status === "Acknowledged") {
    return "Handover is already acknowledged and locked.";
  }
  if (input.preparedById && input.preparedById === input.actorId) {
    return "Handover must be acknowledged by the incoming reviewer, not the preparer.";
  }
  if (input.note.trim().length > HANDOVER_ACK_NOTE_MAX) {
    return "Keep the acknowledgement note under 500 characters.";
  }
  return null;
}

export function canPublishHandover(role: UserRole | undefined | null): boolean {
  return can(role, "port:update");
}

export function canAcknowledgeHandover(
  role: UserRole | undefined | null
): boolean {
  return can(role, "trip:create");
}

export function headlineFromHandoverReport(
  report: HandoverReport
): ShiftHandoverHeadline {
  return {
    coalMT: report.kpis.coalMT,
    targetMT: report.kpis.targetMT,
    attainmentPct: report.kpis.attainmentPct,
    gapMT: report.kpis.gapMT,
    riskCount: report.risks.length,
    openActionCount: report.actions.length,
  };
}
