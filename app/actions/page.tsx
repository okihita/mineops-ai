"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRightIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  Clock3Icon,
  ListChecksIcon,
  Loader2Icon,
  RefreshCwIcon,
  ShieldAlertIcon,
} from "lucide-react";
import ActionDetailDialog from "@/components/actions/action-detail-dialog";
import {
  CATEGORY_ICONS,
  SEVERITY_BADGE_CLASS,
  SEVERITY_BAR_CLASS,
  STATUS_BADGE_CLASS,
  STATUS_LABELS,
  formatActionTimestamp,
} from "@/components/actions/action-meta";
import { useAuth } from "@/components/auth-provider";
import { useOps } from "@/components/ops-provider";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ACTION_SEVERITIES,
  type ActionCenterSnapshot,
  type ActionSeverity,
  type ActionStatus,
} from "@/lib/action-center";
import type { ShiftId } from "@/lib/fleet-data";
import { cn } from "@/lib/utils";

type SeverityFilter = "all" | ActionSeverity;
type StatusFilter = "active" | "resolved" | "all";

async function fetchActions(
  shiftId: ShiftId,
  signal?: AbortSignal
): Promise<ActionCenterSnapshot> {
  const response = await fetch(`/api/actions?shift=${shiftId}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event("mineops:session-expired"));
    }
    let message = "Could not load the Action Center.";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Non-JSON error body; keep the generic message.
    }
    throw new Error(message);
  }
  return (await response.json()) as ActionCenterSnapshot;
}

function fmt(value: number): string {
  return value.toLocaleString("en-US");
}

function matchesStatus(status: ActionStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "resolved") return status === "resolved";
  return status !== "resolved";
}

export default function ActionCenterPage() {
  const { shift } = useOps();
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState<ActionCenterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchActions(shift.id, controller.signal);
        if (!cancelled) setSnapshot(next);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the Action Center."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [shift.id, refreshNonce]);

  const reloadSnapshot = useCallback(async () => {
    try {
      const next = await fetchActions(shift.id);
      setSnapshot(next);
      setError(null);
    } catch (loadError) {
      const message =
        loadError instanceof Error
          ? loadError.message
          : "Could not load the Action Center.";
      setError(message);
      throw loadError;
    }
  }, [shift.id]);

  const actions = useMemo(() => snapshot?.actions ?? [], [snapshot]);
  const summary = snapshot?.summary;
  const exposure = snapshot?.exposure;

  const statusScoped = useMemo(
    () => actions.filter((action) => matchesStatus(action.status, statusFilter)),
    [actions, statusFilter]
  );
  const visibleActions = useMemo(
    () =>
      severityFilter === "all"
        ? statusScoped
        : statusScoped.filter((action) => action.severity === severityFilter),
    [statusScoped, severityFilter]
  );

  const selectedAction = useMemo(
    () => actions.find((action) => action.key === selectedKey) ?? null,
    [actions, selectedKey]
  );

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Action Center" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Action Center
                </h1>
                <Badge
                  variant="outline"
                  className="gap-1.5 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <ListChecksIcon className="size-3.5" />
                  Closed-loop workflow
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Every exception derived from the live shift, with a suggested
                owner, an assignee and an audit trail. Acknowledge to take
                ownership, assign the right person, and resolve with a note —
                without rewriting the underlying KPI or work order.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              >
                <CircleAlertIcon className="size-3.5" />
                Humans decide · audit records
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-card/70 px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Severity
                </span>
                <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={severityFilter === "all" ? "default" : "ghost"}
                    aria-pressed={severityFilter === "all"}
                    onClick={() => setSeverityFilter("all")}
                    className="h-7 px-3 text-xs"
                  >
                    All
                  </Button>
                  {ACTION_SEVERITIES.map((severity) => (
                    <Button
                      key={severity}
                      type="button"
                      size="sm"
                      variant={
                        severityFilter === severity ? "default" : "ghost"
                      }
                      aria-pressed={severityFilter === severity}
                      onClick={() => setSeverityFilter(severity)}
                      className="h-7 px-3 text-xs"
                    >
                      {severity}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Status
                </span>
                <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5">
                  {(
                    [
                      ["active", "Active"],
                      ["resolved", "Resolved"],
                      ["all", "All"],
                    ] as const
                  ).map(([value, label]) => (
                    <Button
                      key={value}
                      type="button"
                      size="sm"
                      variant={statusFilter === value ? "default" : "ghost"}
                      aria-pressed={statusFilter === value}
                      onClick={() => setStatusFilter(value)}
                      className="h-7 px-3 text-xs"
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRefreshNonce((value) => value + 1)}
              disabled={loading}
              className="gap-1.5 text-xs"
            >
              {loading ? (
                <Loader2Icon className="animate-spin" />
              ) : (
                <RefreshCwIcon />
              )}
              Refresh
            </Button>
          </div>

          {error ? (
            <Card className="border-red-500/30 bg-red-500/[0.04]">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                <p className="text-red-800 dark:text-red-300">{error}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRefreshNonce((value) => value + 1)}
                >
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {!snapshot && loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[118px] rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-[135px] rounded-xl" />
              <div className="grid gap-4 xl:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[230px] rounded-xl" />
                ))}
              </div>
            </div>
          ) : null}

          {snapshot && summary && exposure ? (
            <>
              <section
                aria-label="Action summary"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Active actions
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {summary.active}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {summary.criticalActive} Critical · {summary.highActive} High
                      · {summary.watchActive} Watch
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Derived from live state for {snapshot.shiftLabel}
                    </p>
                  </CardContent>
                </Card>
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Open
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {summary.open}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      awaiting acknowledgement
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      of {summary.total} derived exception
                      {summary.total === 1 ? "" : "s"}
                    </p>
                  </CardContent>
                </Card>
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Assigned active
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {summary.assignedActive}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      active actions with a named owner
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      {summary.unassignedActive} active still unassigned ·{" "}
                      {summary.acknowledged} acknowledged
                    </p>
                  </CardContent>
                </Card>
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Resolved
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {summary.resolved}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      follow-up recorded with a resolution note
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      every transition writes the audit log
                    </p>
                  </CardContent>
                </Card>
              </section>

              <Card className="gap-0 border-amber-500/25 bg-amber-500/[0.04] py-0!">
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800 dark:text-amber-300">
                      <ShieldAlertIcon className="size-3.5" />
                      Shift exposure at current state
                    </p>
                    <Badge variant="outline" className="text-[10px]">
                      {snapshot.site} · {snapshot.shiftLabel}
                    </Badge>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <p className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Production gap
                      </p>
                      <p className="mt-1 font-heading text-xl font-semibold tracking-tight tabular-nums">
                        {exposure.gapMT > 0
                          ? `${fmt(exposure.gapMT)} MT`
                          : "Target met"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {exposure.gapMT > 0
                          ? `≈ ${exposure.tripsToTarget} extra trips at average payload`
                          : "Shift target achieved on the live roster"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Idle recovery
                      </p>
                      <p className="mt-1 font-heading text-xl font-semibold tracking-tight tabular-nums">
                        +{fmt(exposure.idleRecoveryMT)} MT
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        capacity equivalent from flagged idle time
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Fuel excess
                      </p>
                      <p className="mt-1 font-heading text-xl font-semibold tracking-tight tabular-nums">
                        {fmt(exposure.fuelExcessLiters)} L
                        <span className="text-xs font-medium text-muted-foreground">
                          /shift
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        ≈ Rp {fmt(exposure.fuelExcessCostIDR)}/shift above
                        baseline
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Demurrage exposure
                      </p>
                      <p className="mt-1 font-heading text-xl font-semibold tracking-tight tabular-nums">
                        ${fmt(exposure.demurrageUSD)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        active barges with laycan/demurrage risk
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <section aria-label="Derived actions" className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-heading text-xl font-semibold tracking-tight">
                      Exceptions &amp; actions
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Showing {visibleActions.length} of {summary.total} derived
                      exception{summary.total === 1 ? "" : "s"} · sorted by
                      severity
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Derived deterministically on every load ·{" "}
                    <span className="font-medium text-foreground">
                      no automatic writes
                    </span>
                  </p>
                </div>

                {visibleActions.length === 0 ? (
                  <Card className="gap-0 border-dashed py-0!">
                    <CardContent className="flex flex-col items-center gap-3 px-5 py-11 text-center">
                      <CheckCircle2Icon className="size-8 text-emerald-600 dark:text-emerald-400" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold">
                          {actions.length === 0
                            ? "No exceptions on this shift"
                            : statusFilter === "active"
                              ? "No active actions in this view"
                              : "No actions match these filters"}
                        </p>
                        <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
                          {actions.length === 0
                            ? "Every derived check is inside threshold for the live shift snapshot. Switch shift or refresh after the next operational update."
                            : "Try All / Resolved or another severity, or clear the filters to see the derived exceptions."}
                        </p>
                      </div>
                      {actions.length > 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSeverityFilter("all");
                            setStatusFilter("all");
                          }}
                        >
                          Clear filters
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 xl:grid-cols-2">
                    {visibleActions.map((action) => {
                      const CategoryIcon = CATEGORY_ICONS[action.category];
                      return (
                        <Card
                          key={action.key}
                          className={cn(
                            "relative gap-0 overflow-hidden border-border/70 py-0!",
                            action.status === "resolved" && "bg-muted/20"
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute inset-y-1.5 left-0 w-1 rounded-r-full",
                              SEVERITY_BAR_CLASS[action.severity]
                            )}
                          />
                          <CardContent className="space-y-4 p-5 pl-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px]",
                                    SEVERITY_BADGE_CLASS[action.severity]
                                  )}
                                >
                                  {action.severity}
                                </Badge>
                                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                                  <CategoryIcon className="size-3.5" />
                                  {action.category}
                                </span>
                              </div>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[10px]",
                                  STATUS_BADGE_CLASS[action.status]
                                )}
                              >
                                {STATUS_LABELS[action.status]}
                              </Badge>
                            </div>

                            <div className="space-y-1.5">
                              <h3 className="text-[15px] leading-snug font-semibold tracking-tight">
                                {action.title}
                              </h3>
                              <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                                {action.detail}
                              </p>
                            </div>

                            <Badge
                              variant="outline"
                              className="border-amber-500/30 bg-amber-500/[0.07] text-[11px] text-amber-900 dark:text-amber-200"
                            >
                              Impact · {action.impactLabel}
                            </Badge>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3.5">
                              <div className="min-w-0 space-y-0.5 text-[11px] text-muted-foreground">
                                <p>
                                  {action.assignee ? (
                                    <>
                                      Assigned to{" "}
                                      <span className="font-medium text-foreground">
                                        {action.assignee.name}
                                      </span>{" "}
                                      · {action.assignee.roleLabel}
                                    </>
                                  ) : (
                                    <>
                                      Suggested owner:{" "}
                                      <span className="font-medium text-foreground">
                                        {action.ownerLabel}
                                      </span>
                                    </>
                                  )}
                                </p>
                                {action.status === "acknowledged" &&
                                action.acknowledgedBy ? (
                                  <p className="flex items-center gap-1">
                                    <Clock3Icon className="size-3" />
                                    Acknowledged by{" "}
                                    {action.acknowledgedBy.name} ·{" "}
                                    {formatActionTimestamp(
                                      action.acknowledgedAt
                                    )}
                                  </p>
                                ) : null}
                                {action.status === "resolved" &&
                                action.resolvedBy ? (
                                  <p className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                    <CheckCircle2Icon className="size-3" />
                                    Resolved by {action.resolvedBy.name} ·{" "}
                                    {formatActionTimestamp(action.resolvedAt)}
                                  </p>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <Button
                                  asChild
                                  variant="outline"
                                  size="sm"
                                  className="text-xs"
                                >
                                  <Link href={action.sourceHref}>
                                    Source
                                    <ArrowUpRightIcon />
                                  </Link>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="text-xs"
                                  onClick={() => setSelectedKey(action.key)}
                                >
                                  {action.status === "resolved"
                                    ? "View record"
                                    : "Review & act"}
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </section>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Exceptions are re-derived on every load from live unit state,
                Ops Intelligence baseline drivers, P2H status and port/shipment
                exposure. Follow-up lives in Postgres{" "}
                <span className="font-medium text-foreground">ops_actions</span>
                ; every acknowledgement, assignment, resolution and reopen
                writes{" "}
                <span className="font-medium text-foreground">audit_log</span>.
                Role permissions follow the domain: Maintenance and Port need
                Planner/Manager, Field Safety needs verify permission, while
                Hauling/Production/Fuel actions are open to field roles too.
              </p>
            </>
          ) : null}
        </div>
      </div>

      {selectedAction ? (
        <ActionDetailDialog
          key={selectedAction.key}
          action={selectedAction}
          open
          onOpenChange={(open) => {
            if (!open) setSelectedKey(null);
          }}
          shiftId={shift.id}
          assignees={snapshot?.assignees ?? []}
          currentUser={user}
          onUpdated={reloadSnapshot}
        />
      ) : null}
    </>
  );
}
