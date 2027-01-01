import { describe, expect, it } from "vitest";
import {
  canAcknowledgeHandover,
  canPublishHandover,
  formatReportDate,
  headlineFromHandoverReport,
  validateHandoverAcknowledge,
  validateHandoverNote,
  witaDateString,
} from "@/lib/handover";
import type { HandoverReport } from "@/lib/reporting";

const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const PREPARER_ID = "33333333-3333-4333-8333-333333333333";

describe("handover validation and formats", () => {
  it("checks handover note length bounds before publication", () => {
    expect(validateHandoverNote("short")).toBe(
      "Add at least 8 characters describing shift priorities and watch-outs."
    );
    expect(validateHandoverNote("        ")).toBe(
      "Add at least 8 characters describing shift priorities and watch-outs."
    );
    expect(validateHandoverNote("  Watch DT-104 injector service.  ")).toBeNull();
    expect(validateHandoverNote("x".repeat(601))).toBe(
      "Keep the handover note under 600 characters."
    );
    expect(validateHandoverNote("x".repeat(600))).toBeNull();
  });

  it("enforces acknowledgement rules for status, self-signoff and note length", () => {
    expect(
      validateHandoverAcknowledge({
        status: "Published",
        preparedById: PREPARER_ID,
        actorId: ACTOR_ID,
        note: "Received. DT-104 watch noted.",
      })
    ).toBeNull();
    expect(
      validateHandoverAcknowledge({
        status: "Published",
        preparedById: PREPARER_ID,
        actorId: PREPARER_ID,
        note: "",
      })
    ).toBe(
      "Handover must be acknowledged by the incoming reviewer, not the preparer."
    );
    expect(
      validateHandoverAcknowledge({
        status: "Acknowledged",
        preparedById: PREPARER_ID,
        actorId: ACTOR_ID,
        note: "",
      })
    ).toBe("Handover is already acknowledged and locked.");
    expect(
      validateHandoverAcknowledge({
        status: "Superseded",
        preparedById: PREPARER_ID,
        actorId: ACTOR_ID,
        note: "",
      })
    ).toBe("Superseded handovers are read-only and cannot be acknowledged.");
    expect(
      validateHandoverAcknowledge({
        status: "Published",
        preparedById: PREPARER_ID,
        actorId: ACTOR_ID,
        note: "x".repeat(501),
      })
    ).toBe("Keep the acknowledgement note under 500 characters.");
  });

  it("maps role permissions for publishing and acknowledging", () => {
    expect(canPublishHandover("field_supervisor")).toBe(false);
    expect(canPublishHandover("ops_planner")).toBe(true);
    expect(canPublishHandover("manager")).toBe(true);
    expect(canAcknowledgeHandover("field_supervisor")).toBe(true);
    expect(canAcknowledgeHandover("ops_planner")).toBe(true);
    expect(canAcknowledgeHandover("manager")).toBe(true);
    expect(canPublishHandover(null)).toBe(false);
  });

  it("derives WITA report dates across the UTC+8 boundary", () => {
    expect(witaDateString(new Date("2027-01-01T15:59:59.000Z"))).toBe(
      "2027-01-01"
    );
    expect(witaDateString(new Date("2027-01-01T16:00:00.000Z"))).toBe(
      "2027-01-02"
    );
    expect(witaDateString(new Date("2027-01-01T17:30:00.000Z"))).toBe(
      "2027-01-02"
    );
  });

  it("formats report dates deterministically and tolerates raw strings", () => {
    expect(formatReportDate("2027-01-02")).toBe("02 Jan 2027");
    expect(formatReportDate("2026-12-31")).toBe("31 Dec 2026");
    expect(formatReportDate("not-a-date")).toBe("not-a-date");
    expect(formatReportDate("2027-01-02T00:00:00.000Z")).toBe("02 Jan 2027");
  });

  it("extracts the locked headline from a handover snapshot report", () => {
    const report = {
      kpis: {
        coalMT: 3840,
        targetMT: 4200,
        attainmentPct: 91.4,
        gapMT: 360,
      },
      risks: [{ id: "R1" }, { id: "R2" }, { id: "R3" }],
      actions: [{ id: "A1" }, { id: "A2" }, { id: "A3" }, { id: "A4" }],
    } as unknown as HandoverReport;
    expect(headlineFromHandoverReport(report)).toEqual({
      coalMT: 3840,
      targetMT: 4200,
      attainmentPct: 91.4,
      gapMT: 360,
      riskCount: 3,
      openActionCount: 4,
    });
  });
});
