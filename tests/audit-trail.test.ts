import { describe, expect, it } from "vitest";
import {
  actionLabel,
  auditCategory,
  categoryBadgeClass,
  categoryLabel,
  escapeLikePattern,
  formatAuditCsv,
  paginationBounds,
  witaDate,
  witaTime,
  witaTimestamp,
  type AuditEvent,
} from "@/lib/audit-trail";

const EVENT: AuditEvent = {
  id: "42",
  actorId: "33333333-3333-4333-8333-333333333333",
  actorName: "Sari Wulandari",
  actorRole: "ops_planner",
  action: "dispatch.assigned",
  actionCategory: "dispatch",
  entityType: "dispatch_assignment",
  entityId: "day:DT-102",
  metadata: {
    route: "Pit C -> ROM Stockpile",
    note: 'Contains "quotes", comma, and\nnewline',
  },
  createdAt: "2027-01-02T01:15:30.000Z",
};

describe("audit trail formatting", () => {
  it("derives categories and friendly labels with safe fallbacks", () => {
    expect(auditCategory("dispatch.assigned")).toBe("dispatch");
    expect(auditCategory("handover.acknowledged")).toBe("handover");
    expect(auditCategory("custom")).toBe("custom");
    expect(auditCategory(".leading")).toBe("other");
    expect(actionLabel("dispatch.assigned")).toBe("Truck assigned to lane");
    expect(actionLabel("handover.acknowledged")).toBe(
      "Handover acknowledged and locked"
    );
    expect(actionLabel("custom.event_name")).toBe("Custom · event name");
    expect(actionLabel("standalone")).toBe("standalone");
    expect(categoryLabel("field_check")).toBe("Field checks");
    expect(categoryLabel("all")).toBe("All categories");
    expect(categoryLabel("mystery")).toBe("Mystery");
    expect(categoryBadgeClass("dispatch")).toContain("sky");
    expect(categoryBadgeClass("mystery")).toContain("muted");
  });

  it("escapes LIKE wildcards for literal text search", () => {
    expect(escapeLikePattern("WB-270101-001")).toBe("WB-270101-001");
    expect(escapeLikePattern("50%_done\\x")).toBe("50\\%\\_done\\\\x");
  });

  it("renders WITA timestamps and dates across the UTC+8 boundary", () => {
    expect(witaTimestamp("2027-01-02T01:15:30.000Z")).toBe(
      "2027-01-02 09:15:30 WITA"
    );
    expect(witaTimestamp("2027-01-01T16:00:00.000Z")).toBe(
      "2027-01-02 00:00:00 WITA"
    );
    expect(witaTimestamp("not-a-date")).toBe("not-a-date");
    expect(witaDate("2027-01-01T16:00:00.000Z")).toBe("2027-01-02");
    expect(witaTime("2027-01-02T01:15:30.000Z")).toBe("09:15");
    expect(witaTime("bad")).toBe("");
  });

  it("formats CSV with escaping for quotes, commas, newlines and JSON metadata", () => {
    const csv = formatAuditCsv([EVENT]);
    const [header, row] = csv.trim().split("\n");
    expect(header).toBe(
      "id,created_at,created_at_wita,actor_name,actor_role,action,category,entity_type,entity_id,metadata"
    );
    expect(row).toBe(
      '42,2027-01-02T01:15:30.000Z,2027-01-02 09:15:30 WITA,Sari Wulandari,ops_planner,dispatch.assigned,dispatch,dispatch_assignment,day:DT-102,"{""route"":""Pit C -> ROM Stockpile"",""note"":""Contains \\""quotes\\"", comma, and\\nnewline""}"'
    );
    expect(csv.endsWith("\n")).toBe(true);
  });

  it("computes bounded pagination ranges", () => {
    expect(paginationBounds(0, 3, 20)).toEqual({
      page: 1,
      totalPages: 1,
      offset: 0,
      from: 0,
      to: 0,
    });
    expect(paginationBounds(47, 2, 20)).toEqual({
      page: 2,
      totalPages: 3,
      offset: 20,
      from: 21,
      to: 40,
    });
    expect(paginationBounds(47, 99, 20)).toEqual({
      page: 3,
      totalPages: 3,
      offset: 40,
      from: 41,
      to: 47,
    });
  });
});
