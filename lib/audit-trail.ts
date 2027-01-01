export const AUDIT_PAGE_SIZES = [20, 50, 100] as const;
export type AuditPageSize = (typeof AUDIT_PAGE_SIZES)[number];
export const AUDIT_EXPORT_LIMIT = 1000;

export interface AuditEvent {
  id: string;
  actorId: string | null;
  actorName: string;
  actorRole: string | null;
  action: string;
  actionCategory: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuditStats {
  totalEvents: number;
  todayEvents: number;
  actors: number;
  latestAt: string | null;
}

export interface AuditListResponse {
  generatedAt: string;
  filters: {
    q: string;
    category: string;
    page: number;
    pageSize: AuditPageSize;
  };
  stats: AuditStats;
  categories: string[];
  total: number;
  page: number;
  pageSize: AuditPageSize;
  totalPages: number;
  events: AuditEvent[];
}

const ACTION_LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.logout": "Signed out",
  "demo.reset": "Demo dataset reset",
  "trip.created": "Haul trip recorded",
  "fuel_issue.created": "Fuel issue recorded",
  "fuel_price.updated": "Diesel price updated",
  "field_check.created": "P2H field check captured",
  "field_check.verified": "Field check verified",
  "work_order.created": "Work order created",
  "work_order.updated": "Work order updated",
  "work_order.resolved": "Work order resolved",
  "shipment.status_updated": "Barge shipment updated",
  "stockpile.adjusted": "Stockpile adjustment posted",
  "weighbridge.imported": "Weighbridge batch imported",
  "dispatch.assigned": "Truck assigned to lane",
  "dispatch.reassigned": "Truck reassigned to lane",
  "dispatch.unassigned": "Truck unassigned from lane",
  "dispatch.advanced": "Cycle status advanced",
  "handover.published": "Handover snapshot published",
  "handover.superseded": "Handover revision superseded previous",
  "handover.acknowledged": "Handover acknowledged and locked",
  "ai.eval_run": "AI evaluation suite run",
  "ai.feedback_recorded": "Tanya Ops feedback recorded",
};

const CATEGORY_LABELS: Record<string, string> = {
  ai: "AI governance",
  auth: "Access",
  demo: "Demo dataset",
  dispatch: "Dispatch",
  field_check: "Field checks",
  fuel: "Fuel",
  fuel_price: "Diesel price",
  handover: "Handover sign-off",
  shipment: "Port & barge",
  stockpile: "Stockpile & quality",
  trip: "Hauling trips",
  weighbridge: "Weighbridge",
  work_order: "Maintenance",
};

const CATEGORY_BADGE_CLASS: Record<string, string> = {
  ai: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  dispatch: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  handover:
    "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  stockpile:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  weighbridge:
    "border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300",
  field_check:
    "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  work_order:
    "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
};

export function auditCategory(action: string): string {
  const category = action.split(".")[0]?.trim();
  return category && category.length > 0 ? category : "other";
}

export function actionLabel(action: string): string {
  const label = ACTION_LABELS[action];
  if (label) return label;
  const [category, ...rest] = action.split(".");
  if (!rest.length) return action.replace(/_/g, " ");
  const categoryName = category
    .replace(/_/g, " ")
    .replace(/^./, (char) => char.toUpperCase());
  return `${categoryName} · ${rest.join(".").replace(/[._]/g, " ")}`;
}

export function categoryLabel(category: string): string {
  if (category === "all") return "All categories";
  return (
    CATEGORY_LABELS[category] ??
    category.replace(/_/g, " ").replace(/^./, (char) => char.toUpperCase())
  );
}

export function categoryBadgeClass(category: string): string {
  return (
    CATEGORY_BADGE_CLASS[category] ??
    "border-border bg-muted/60 text-muted-foreground"
  );
}

/**
 * Escape LIKE/ILIKE wildcards so searching for a literal ticket like
 * `WB-270101-001` or `50%` does not widen the match.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function csvCell(value: unknown): string {
  const text =
    typeof value === "string"
      ? value
      : value === null || value === undefined
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function formatAuditCsv(events: AuditEvent[]): string {
  const header = [
    "id",
    "created_at",
    "created_at_wita",
    "actor_name",
    "actor_role",
    "action",
    "category",
    "entity_type",
    "entity_id",
    "metadata",
  ];
  const rows = events.map((event) =>
    [
      event.id,
      event.createdAt,
      witaTimestamp(event.createdAt),
      event.actorName,
      event.actorRole ?? "",
      event.action,
      event.actionCategory,
      event.entityType,
      event.entityId ?? "",
      event.metadata,
    ]
      .map(csvCell)
      .join(",")
  );
  return `${[header.join(","), ...rows].join("\n")}\n`;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * WITA (UTC+8) timestamp without relying on the runtime timezone, e.g.
 * 2027-01-02 08:15:30 WITA.
 */
export function witaTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hours = pad2(shifted.getUTCHours());
  const minutes = pad2(shifted.getUTCMinutes());
  const seconds = pad2(shifted.getUTCSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds} WITA`;
}

export function witaDate(iso: string): string {
  return witaTimestamp(iso).slice(0, 10);
}

export function witaTime(iso: string): string {
  const stamp = witaTimestamp(iso);
  const match = /^\d{4}-\d{2}-\d{2} (\d{2}:\d{2})/.exec(stamp);
  return match ? match[1] : "";
}

export function paginationBounds(
  total: number,
  page: number,
  pageSize: number
): { page: number; totalPages: number; offset: number; from: number; to: number } {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const boundedPage = Math.min(Math.max(1, page), totalPages);
  const offset = (boundedPage - 1) * pageSize;
  return {
    page: boundedPage,
    totalPages,
    offset,
    from: total === 0 ? 0 : offset + 1,
    to: Math.min(total, offset + pageSize),
  };
}
