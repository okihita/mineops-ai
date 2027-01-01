import { describe, expect, it } from "vitest";
import {
  COMMAND_PAGES,
  SEARCH_MAX_QUERY,
  buildSearchGroups,
  commandPagesForRole,
  filterCommandPages,
  flattenSearchGroups,
  isSearchableQuery,
  normalizeSearchQuery,
  truncateSearchText,
  type SearchResultItem,
} from "@/lib/command-palette";

const ITEMS: SearchResultItem[] = [
  {
    id: "quality:1",
    group: "quality",
    title: "STK-010 · Stockpile",
    subtitle: "GAR 4210 · TM 28.2% · Ash 5.1% · S 0.74%",
    meta: "Quality sample",
    href: "/stockpile",
  },
  {
    id: "equipment:DT-101",
    group: "equipment",
    title: "DT-101 · Komatsu HD785-7",
    subtitle: "Dump Truck · Hauling · Pit A → ROM Stockpile",
    meta: "",
    href: "/fleet",
  },
  {
    id: "work_orders:WO-2041",
    group: "work_orders",
    title: "WO-2041 · DT-104",
    subtitle: "Injector & air filter check",
    meta: "Critical · In Progress",
    href: "/maintenance",
  },
  {
    id: "equipment:DT-104",
    group: "equipment",
    title: "DT-104 · CAT 777E",
    subtitle: "Dump Truck · Maintenance Due · Pit B → Jetty",
    meta: "",
    href: "/fleet",
  },
];

describe("command palette search helpers", () => {
  it("normalizes whitespace and bounds query length", () => {
    expect(normalizeSearchQuery("  dt   101  ")).toBe("dt 101");
    expect(normalizeSearchQuery("")).toBe("");
    expect(normalizeSearchQuery("x".repeat(200))).toHaveLength(SEARCH_MAX_QUERY);
    expect(isSearchableQuery("d")).toBe(false);
    expect(isSearchableQuery(" d ")).toBe(false);
    expect(isSearchableQuery("dt")).toBe(true);
    expect(isSearchableQuery("  wb-270101-001 ")).toBe(true);
  });

  it("filters pages by titles, descriptions and aliases with ranking", () => {
    expect(filterCommandPages("")).toHaveLength(COMMAND_PAGES.length);
    expect(filterCommandPages("handover").map((page) => page.href)).toContain(
      "/reports"
    );
    expect(filterCommandPages("p2h").map((page) => page.href)).toEqual([
      "/field-checks",
    ]);
    expect(filterCommandPages("ticket").map((page) => page.href)).toContain(
      "/weighbridge"
    );
    expect(filterCommandPages("dispatch").map((page) => page.href)).toEqual([
      "/dispatch",
    ]);
    expect(filterCommandPages("dispatch board").map((page) => page.href)).toEqual([
      "/dispatch",
    ]);
    expect(filterCommandPages("no-such-workspace")).toEqual([]);
    expect(
      filterCommandPages("work order").map((page) => page.href)
    ).toContain("/maintenance");
  });

  it("hides permission-gated pages from roles without the permission", () => {
    const managerPages = commandPagesForRole("manager").map((page) => page.href);
    expect(managerPages).toContain("/ai-governance");
    expect(managerPages).toContain("/audit");
    expect(managerPages).toContain("/settings");

    const plannerPages = commandPagesForRole("ops_planner").map(
      (page) => page.href
    );
    expect(plannerPages).toContain("/dispatch");
    expect(plannerPages).toContain("/reports");
    expect(plannerPages).not.toContain("/ai-governance");

    const supervisorPages = commandPagesForRole("field_supervisor").map(
      (page) => page.href
    );
    expect(supervisorPages).toContain("/field-checks");
    expect(supervisorPages).not.toContain("/ai-governance");

    expect(commandPagesForRole(null).some((page) => page.href === "/")).toBe(
      true
    );
    expect(
      commandPagesForRole(undefined).some(
        (page) => page.href === "/ai-governance"
      )
    ).toBe(false);
  });

  it("builds ordered search groups and skips empty categories", () => {
    const groups = buildSearchGroups(ITEMS);
    expect(groups.map((group) => group.key)).toEqual([
      "equipment",
      "work_orders",
      "quality",
    ]);
    expect(groups[0]?.label).toBe("Equipment");
    expect(groups[0]?.items.map((item) => item.id)).toEqual([
      "equipment:DT-101",
      "equipment:DT-104",
    ]);
    expect(buildSearchGroups([])).toEqual([]);
  });

  it("flattens grouped results with stable flat indexes and group labels", () => {
    const flat = flattenSearchGroups(buildSearchGroups(ITEMS));
    expect(flat.map((entry) => entry.flatIndex)).toEqual([0, 1, 2, 3]);
    expect(flat.map((entry) => entry.id)).toEqual([
      "equipment:DT-101",
      "equipment:DT-104",
      "work_orders:WO-2041",
      "quality:1",
    ]);
    expect(flat[2]?.groupLabel).toBe("Work orders");
    expect(flattenSearchGroups([])).toEqual([]);
  });

  it("truncates long result subtitles cleanly", () => {
    expect(truncateSearchText("  short   text  ", 30)).toBe("short text");
    expect(truncateSearchText("x".repeat(120), 20)).toBe(
      `${"x".repeat(19)}…`
    );
    expect(truncateSearchText("Injector & air filter check\nwith parts", 24)).toBe(
      "Injector & air filter c…"
    );
  });
});
