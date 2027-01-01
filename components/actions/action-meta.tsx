import {
  ClipboardCheckIcon,
  FactoryIcon,
  FuelIcon,
  ShipIcon,
  TruckIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import type {
  ActionCategory,
  ActionSeverity,
  ActionStatus,
} from "@/lib/action-center";

export const SEVERITY_BADGE_CLASS: Record<ActionSeverity, string> = {
  Critical: "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Watch: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
};

export const SEVERITY_BAR_CLASS: Record<ActionSeverity, string> = {
  Critical: "bg-red-500",
  High: "bg-amber-500",
  Watch: "bg-sky-500",
};

export const STATUS_BADGE_CLASS: Record<ActionStatus, string> = {
  open: "border-border bg-muted/70 text-muted-foreground",
  acknowledged: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  resolved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

export const STATUS_LABELS: Record<ActionStatus, string> = {
  open: "Open",
  acknowledged: "Acknowledged",
  resolved: "Resolved",
};

export const CATEGORY_ICONS: Record<ActionCategory, LucideIcon> = {
  Maintenance: WrenchIcon,
  Hauling: TruckIcon,
  Production: FactoryIcon,
  Fuel: FuelIcon,
  "Field Safety": ClipboardCheckIcon,
  Port: ShipIcon,
};

export const CATEGORY_ROLE_GUIDANCE: Record<ActionCategory, string> = {
  Maintenance: "Planner or Manager",
  Hauling: "any signed-in role",
  Production: "any signed-in role",
  Fuel: "Field Supervisor, Planner or Manager",
  "Field Safety": "Planner or Manager",
  Port: "Planner or Manager",
};

export function formatActionTimestamp(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const text = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date);
  return `${text} WITA`;
}
