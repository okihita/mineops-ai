import { can, type Permission, type UserRole } from "./rbac";

export const SEARCH_MIN_QUERY = 2;
export const SEARCH_MAX_QUERY = 80;
export const SEARCH_GROUP_LIMIT = 5;

export type CommandIconKey =
  | "dashboard"
  | "field-checks"
  | "fleet"
  | "trips"
  | "dispatch"
  | "port"
  | "stockpile"
  | "weighbridge"
  | "fuel"
  | "maintenance"
  | "actions"
  | "intelligence"
  | "reports"
  | "audit"
  | "workflow"
  | "governance"
  | "settings";

export interface CommandPage {
  id: string;
  title: string;
  description: string;
  href: string;
  group: "Operations" | "Reference" | "Settings";
  icon: CommandIconKey;
  keywords: string[];
  permission?: Permission;
}

export const COMMAND_PAGES: CommandPage[] = [
  {
    id: "page-dashboard",
    title: "Shift Dashboard",
    description: "Shift KPIs, AI snapshot and workspace entry points",
    href: "/",
    group: "Operations",
    icon: "dashboard",
    keywords: ["home", "kpi", "shift", "summary", "dashboard", "start"],
  },
  {
    id: "page-field-checks",
    title: "Field Checks",
    description: "P2H inspections, photo evidence and offline queue",
    href: "/field-checks",
    group: "Operations",
    icon: "field-checks",
    keywords: ["p2h", "inspection", "checklist", "photo", "evidence", "offline", "prestart"],
  },
  {
    id: "page-fleet",
    title: "Fleet & Units",
    description: "Roster, unit detail, fuel variance and service hours",
    href: "/fleet",
    group: "Operations",
    icon: "fleet",
    keywords: ["unit", "truck", "excavator", "dozer", "equipment", "roster", "dt", "ex"],
  },
  {
    id: "page-trips",
    title: "Hauling Trips",
    description: "Trip ledger, route history and CSV export",
    href: "/trips",
    group: "Operations",
    icon: "trips",
    keywords: ["trip", "haul", "ledger", "tonnage", "csv", "cycle"],
  },
  {
    id: "page-dispatch",
    title: "Dispatch Board",
    description: "Lane assignments, cycle control and explainable recommendations",
    href: "/dispatch",
    group: "Operations",
    icon: "dispatch",
    keywords: ["dispatch", "lane", "queue", "assign", "cycle", "recommendation", "truck"],
  },
  {
    id: "page-port",
    title: "Port & Barge",
    description: "Stockpile, quality, laycan and barge status workflow",
    href: "/port",
    group: "Operations",
    icon: "port",
    keywords: ["port", "barge", "jetty", "laycan", "demurrage", "sailed", "transshipment", "bge"],
  },
  {
    id: "page-stockpile",
    title: "Stockpile & Quality",
    description: "Material ledger, quality specs and audited adjustments",
    href: "/stockpile",
    group: "Operations",
    icon: "stockpile",
    keywords: ["stockpile", "quality", "gar", "ash", "sulphur", "moisture", "sample", "adjustment", "ledger", "stk"],
  },
  {
    id: "page-weighbridge",
    title: "Weighbridge Tickets",
    description: "Ticket register, CSV import batches and manual tickets",
    href: "/weighbridge",
    group: "Operations",
    icon: "weighbridge",
    keywords: ["weighbridge", "ticket", "wb", "csv", "import", "gross", "tare", "net", "register"],
  },
  {
    id: "page-fuel",
    title: "Fuel & Cost",
    description: "Fuel variance, route cost and fuel-issue ledger",
    href: "/fuel",
    group: "Operations",
    icon: "fuel",
    keywords: ["fuel", "diesel", "litre", "cost", "receipt", "variance", "issue"],
  },
  {
    id: "page-maintenance",
    title: "Equipment Maintenance",
    description: "Work orders, priorities and preventive schedule",
    href: "/maintenance",
    group: "Operations",
    icon: "maintenance",
    keywords: ["maintenance", "work", "order", "wo", "repair", "workshop", "service", "preventive"],
  },
  {
    id: "page-actions",
    title: "Action Center",
    description: "Derived exceptions, owners and audited follow-up",
    href: "/actions",
    group: "Operations",
    icon: "actions",
    keywords: ["action", "exception", "owner", "assign", "resolve", "acknowledge", "reopen"],
  },
  {
    id: "page-intelligence",
    title: "Ops Intelligence",
    description: "Explainable risk, recovery simulator and model card",
    href: "/intelligence",
    group: "Operations",
    icon: "intelligence",
    keywords: ["intelligence", "risk", "predictive", "maintenance", "recovery", "simulator", "model", "ai"],
  },
  {
    id: "page-reports",
    title: "Reports & Handover",
    description: "7/30-day performance, digital sign-off and print-ready handover",
    href: "/reports",
    group: "Reference",
    icon: "reports",
    keywords: ["report", "handover", "signoff", "sign-off", "acknowledge", "performance", "trend", "print", "pdf", "shift"],
  },
  {
    id: "page-audit",
    title: "Audit Trail",
    description: "Searchable append-only log with metadata details and CSV export",
    href: "/audit",
    group: "Reference",
    icon: "audit",
    keywords: ["audit", "log", "trail", "history", "actor", "event", "metadata", "csv", "provenance"],
  },
  {
    id: "page-ops-workflow",
    title: "Ops Workflow",
    description: "Pit-to-barge reference with Mermaid diagrams",
    href: "/ops-workflow",
    group: "Reference",
    icon: "workflow",
    keywords: ["workflow", "process", "pit", "rom", "crusher", "jetty", "diagram", "mermaid", "reference"],
  },
  {
    id: "page-ai-governance",
    title: "AI Governance",
    description: "AI telemetry, controls and 34-case evaluation suite",
    href: "/ai-governance",
    group: "Reference",
    icon: "governance",
    keywords: ["ai", "governance", "eval", "evaluation", "telemetry", "feedback", "guardrails"],
    permission: "ai_governance:view",
  },
  {
    id: "page-settings",
    title: "Settings",
    description: "Diesel price, PWA install card, theme and demo reset",
    href: "/settings",
    group: "Settings",
    icon: "settings",
    keywords: ["settings", "price", "theme", "pwa", "install", "reset", "demo", "preferences"],
  },
];

export type SearchGroupKey =
  | "equipment"
  | "work_orders"
  | "field_checks"
  | "tickets"
  | "trips"
  | "shipments"
  | "stockpile"
  | "quality";

export const SEARCH_GROUP_ORDER: SearchGroupKey[] = [
  "equipment",
  "work_orders",
  "field_checks",
  "tickets",
  "trips",
  "shipments",
  "stockpile",
  "quality",
];

export const SEARCH_GROUP_LABELS: Record<SearchGroupKey, string> = {
  equipment: "Equipment",
  work_orders: "Work orders",
  field_checks: "Field checks (P2H)",
  tickets: "Weighbridge tickets",
  trips: "Hauling trips",
  shipments: "Barge shipments",
  stockpile: "Stockpile movements",
  quality: "Coal quality samples",
};

export interface SearchResultItem {
  id: string;
  group: SearchGroupKey;
  title: string;
  subtitle: string;
  meta: string;
  href: string;
}

export interface SearchGroup {
  key: SearchGroupKey;
  label: string;
  items: SearchResultItem[];
}

export interface SearchResponse {
  q: string;
  minQuery: number;
  groups: SearchGroup[];
  total: number;
}

export interface FlatSearchEntry extends SearchResultItem {
  flatIndex: number;
  groupLabel: string;
}

export function normalizeSearchQuery(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX_QUERY);
}

export function isSearchableQuery(value: string): boolean {
  return normalizeSearchQuery(value).length >= SEARCH_MIN_QUERY;
}

export function truncateSearchText(value: string, max = 96): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function commandPagesForRole(
  role: UserRole | undefined | null
): CommandPage[] {
  return COMMAND_PAGES.filter(
    (page) => !page.permission || can(role, page.permission)
  );
}

export function filterCommandPages(
  query: string,
  pages: CommandPage[] = COMMAND_PAGES
): CommandPage[] {
  const normalized = normalizeSearchQuery(query).toLowerCase();
  if (!normalized) return pages.slice();
  const tokens = normalized.split(" ").filter(Boolean);
  const scored: Array<{ page: CommandPage; score: number; order: number }> = [];
  pages.forEach((page, order) => {
    const title = page.title.toLowerCase();
    const keywords = page.keywords.join(" ").toLowerCase();
    const haystack = `${title} ${page.description.toLowerCase()} ${page.href.toLowerCase()} ${keywords} ${page.group.toLowerCase()}`;
    if (!tokens.every((token) => haystack.includes(token))) return;
    let score = 4;
    if (title === normalized) score = 0;
    else if (title.startsWith(normalized)) score = 1;
    else if (title.includes(normalized)) score = 2;
    else if (keywords.includes(normalized)) score = 3;
    scored.push({ page, score, order });
  });
  return scored
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .map((entry) => entry.page);
}

export function buildSearchGroups(items: SearchResultItem[]): SearchGroup[] {
  const groups: SearchGroup[] = [];
  for (const key of SEARCH_GROUP_ORDER) {
    const groupItems = items.filter((item) => item.group === key);
    if (groupItems.length > 0) {
      groups.push({
        key,
        label: SEARCH_GROUP_LABELS[key],
        items: groupItems,
      });
    }
  }
  return groups;
}

export function flattenSearchGroups(groups: SearchGroup[]): FlatSearchEntry[] {
  const flattened: FlatSearchEntry[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      flattened.push({
        ...item,
        flatIndex: flattened.length,
        groupLabel: group.label,
      });
    }
  }
  return flattened;
}
