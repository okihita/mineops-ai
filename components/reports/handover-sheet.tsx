import Link from "next/link";
import {
  ArrowUpRightIcon,
  ClipboardCheckIcon,
  ShieldAlertIcon,
  ShipIcon,
  WrenchIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  FUEL_LIMIT_L_PER_MT,
  type HandoverPriority,
  type HandoverReport,
} from "@/lib/reporting";
import { cn } from "@/lib/utils";

const PRIORITY_BADGE: Record<HandoverPriority, string> = {
  Now: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  "This shift":
    "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  "24h": "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Watch: "border-border bg-muted text-muted-foreground",
};

const BAND_BADGE: Record<string, string> = {
  Critical: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Watch: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Normal: "border-border bg-muted text-muted-foreground",
};

const ORDER_PRIORITY_BADGE: Record<string, string> = {
  Critical: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Routine: "border-border bg-muted text-muted-foreground",
};

const STATUS_BADGE: Record<string, string> = {
  Open: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  "In Progress":
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Verified: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Closed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Loading: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Sailed: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  "At anchorage": "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  Transshipped: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

function formatGeneratedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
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

function MiniStat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-muted/30 p-4">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 font-heading text-xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{sub}</p>
    </div>
  );
}

export default function HandoverSheet({ report }: { report: HandoverReport }) {
  const {
    kpis,
    outstanding,
    actions,
    risks,
    notes,
    preparedBy,
  } = report;
  const openCritical = outstanding.openWorkOrders.filter(
    (order) => order.priority === "Critical"
  ).length;

  return (
    <section
      data-report-handover
      className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-7 lg:p-9"
    >
      <div className="flex flex-wrap items-start justify-between gap-5 border-b border-border/70 pb-6">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400">
            MineOps AI · Shift handover
          </p>
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            {report.shiftLabel}
          </h2>
          <p className="text-sm text-muted-foreground">
            {report.site} · {report.dateLabel} (WITA)
          </p>
        </div>
        <div className="flex flex-col items-start gap-1.5 text-xs text-muted-foreground sm:items-end">
          <Badge variant="outline" className="gap-1.5 text-[11px]">
            <ClipboardCheckIcon className="size-3.5" />
            Prepared by {preparedBy.name} · {preparedBy.roleLabel}
          </Badge>
          <p>Generated {formatGeneratedAt(report.generatedAt)}</p>
          <p className="print-only text-[10.5px]">
            Print-ready handover · fictional demo data
          </p>
        </div>
      </div>

      <div className="my-6 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-4 py-4 text-sm leading-relaxed text-amber-950 dark:text-amber-100">
        {report.summaryLine}
      </div>

      <div data-handover-tiles className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat
          label="Production"
          value={`${kpis.coalMT.toLocaleString("en-US")} MT`}
          sub={`vs ${kpis.targetMT.toLocaleString("en-US")} MT target (${kpis.attainmentPct}%) · ${
            kpis.gapMT > 0
              ? `gap ${kpis.gapMT.toLocaleString("en-US")} MT ≈ ${kpis.tripsToTarget} trips`
              : "target met"
          }`}
        />
        <MiniStat
          label="Hauling"
          value={`+${kpis.idleRecoveryMT.toLocaleString("en-US")} MT`}
          sub={`capacity equivalent from flagged idle · ${kpis.idleRecoveryTrips} trips · ${kpis.tripsRecorded} trips recorded · ${kpis.avgCycleMinutes} min avg cycle`}
        />
        <MiniStat
          label="Fuel"
          value={`${kpis.avgFuelPerMT.toFixed(2)} L/MT`}
          sub={`limit ${FUEL_LIMIT_L_PER_MT} · ${kpis.fuelExcessLiters.toLocaleString("en-US")} L above baseline ≈ Rp ${kpis.fuelExcessCostIDR.toLocaleString("en-US")}/shift · flagged ${
            kpis.flaggedTruckIds.join(", ") || "none"
          }`}
        />
        <MiniStat
          label="Fleet & evidence"
          value={`${kpis.activeUnits}/${kpis.totalUnits} active`}
          sub={`${kpis.availabilityPct}% availability · ${kpis.anomalyCount} flagged anomalies · ${outstanding.openWorkOrders.length} open WO (${openCritical} Critical) · ${outstanding.openFieldChecks.length} open P2H`}
        />
      </div>

      <div data-handover-main className="mt-8 grid gap-8 lg:grid-cols-[1.06fr_0.94fr]">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlertIcon className="size-4 text-amber-700 dark:text-amber-400" />
            <h3 className="text-sm font-semibold tracking-tight">
              Priority actions for the incoming shift
            </h3>
          </div>
          {actions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No priority exceptions on this snapshot; continue routine
              monitoring.
            </p>
          ) : (
            <ol className="space-y-3">
              {actions.map((action, index) => (
                <li
                  key={`${action.category}-${action.title}`}
                  className="rounded-lg border border-border/70 bg-background/70 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", PRIORITY_BADGE[action.priority])}
                    >
                      {action.priority}
                    </Badge>
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      {action.category}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold leading-snug">
                    {action.title}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {action.detail}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>Owner: {action.ownerRole}</span>
                    <Link
                      href={action.href}
                      className="inline-flex items-center gap-1 font-medium text-amber-800 hover:underline dark:text-amber-300"
                    >
                      {action.actionLabel}
                      <ArrowUpRightIcon className="size-3" />
                    </Link>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="space-y-7">
          <div>
            <div className="flex items-center gap-2">
              <WrenchIcon className="size-4 text-amber-700 dark:text-amber-400" />
              <h3 className="text-sm font-semibold tracking-tight">
                Maintenance watchlist
              </h3>
              <span className="ml-auto text-[11px] text-muted-foreground">
                explainable baseline · not trained ML
              </span>
            </div>
            {risks.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                All units are in the Normal band on this snapshot.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {risks.map((risk) => (
                  <div
                    key={risk.unitId}
                    className="rounded-lg border border-border/70 bg-background/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{risk.unitId}</span>
                      <Badge
                        variant="outline"
                        className={cn("text-[10px]", BAND_BADGE[risk.band])}
                      >
                        {risk.band} {risk.score}/100
                      </Badge>
                      <span className="ml-auto text-[11px] text-muted-foreground">
                        {risk.horizon}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {risk.model} · {risk.type} · {risk.route}
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {risk.drivers
                        .slice(0, 3)
                        .map((driver) => `${driver.label} +${driver.points}`)
                        .join(" · ")}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed">
                      {risk.recommendedAction}
                    </p>
                  </div>
                ))}
                {report.normalUnits > 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    {report.normalUnits} other unit
                    {report.normalUnits === 1 ? "" : "s"} in Normal band; routine
                    P2H and service monitoring.
                  </p>
                ) : null}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-tight">
              Shift notes
            </h3>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-muted-foreground marker:text-amber-500">
              {notes.map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-8 border-t border-border/70 pt-6">
        <h3 className="text-sm font-semibold tracking-tight">
          Outstanding before handover
        </h3>
        <div data-handover-outstanding className="mt-4 grid gap-5 lg:grid-cols-3">
          <div className="rounded-lg border border-border/70 bg-muted/20 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              <WrenchIcon className="size-3.5" />
              Open work orders · {outstanding.openWorkOrders.length}
            </p>
            {outstanding.openWorkOrders.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">None open.</p>
            ) : (
              <div className="mt-2 divide-y divide-border/60">
                {outstanding.openWorkOrders.map((order) => (
                  <div key={order.id} className="py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {order.id} · {order.unitId}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          ORDER_PRIORITY_BADGE[order.priority]
                        )}
                      >
                        {order.priority}
                      </Badge>
                    </div>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      {order.issue}
                    </p>
                    <p className="mt-1 text-[10.5px] text-muted-foreground">
                      {order.status} · {order.assignedTo}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              <ClipboardCheckIcon className="size-3.5" />
              Field checks pending close-out · {outstanding.openFieldChecks.length}
            </p>
            {outstanding.openFieldChecks.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                No checks awaiting verification or close-out.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-border/60">
                {outstanding.openFieldChecks.map((check) => (
                  <div key={check.code} className="py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {check.code} · {check.unitId}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          STATUS_BADGE[check.status] ?? STATUS_BADGE.Open
                        )}
                      >
                        {check.status}
                      </Badge>
                    </div>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      {check.failedCount} failed item
                      {check.failedCount === 1 ? "" : "s"}
                      {check.workOrderId ? ` · ${check.workOrderId}` : ""} ·{" "}
                      {check.inspectorName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              <ShipIcon className="size-3.5" />
              Port &amp; shipments · {outstanding.shipments.length} in pipeline
            </p>
            {outstanding.port ? (
              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                <p>
                  Stockpile{" "}
                  <span className="font-medium text-foreground">
                    {outstanding.port.stockpileMT.toLocaleString("en-US")} MT
                  </span>{" "}
                  · draft variance{" "}
                  <span
                    className={cn(
                      "font-medium",
                      outstanding.port.draftSurveyVariancePct > 0.5
                        ? "text-red-600 dark:text-red-400"
                        : "text-foreground"
                    )}
                  >
                    {outstanding.port.draftSurveyVariancePct}%
                  </span>{" "}
                  · demurrage exposure{" "}
                  <span className="font-medium text-foreground">
                    ${outstanding.port.demurrageUSD.toLocaleString("en-US")}
                  </span>
                </p>
              </div>
            ) : null}
            {outstanding.shipments.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                No active shipments.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-border/60">
                {outstanding.shipments.map((shipment) => (
                  <div key={shipment.id} className="py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {shipment.bargeName}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          STATUS_BADGE[shipment.status] ??
                            STATUS_BADGE.Loading
                        )}
                      >
                        {shipment.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {shipment.coalMT.toLocaleString("en-US")} MT · laycan end{" "}
                      {shipment.laycanEnd} · demurrage $
                      {shipment.demurrageUSD.toLocaleString("en-US")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-6 border-t border-border/70 pt-6 sm:grid-cols-3" data-handover-signoff>
        {[
          "Outgoing supervisor",
          "Incoming ops planner",
          "Operations manager review",
        ].map((role) => (
          <div key={role} className="text-xs">
            <p className="font-semibold text-foreground">{role}</p>
            <div className="mt-8 border-b border-border" />
            <p className="mt-1.5 text-[10.5px] text-muted-foreground">
              Name / signature / time
            </p>
          </div>
        ))}
      </div>

      <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground">
        Generated from the deterministic operations snapshot ({report.model});
        Ops Intelligence is an explainable baseline, not a trained ML model.
        Human review is required before dispatch, service or work-order
        decisions. No records are modified by this report.
      </p>
    </section>
  );
}
