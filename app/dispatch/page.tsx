"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  GaugeIcon,
  Loader2Icon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  WrenchIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { AssignmentDialog } from "@/components/dispatch/assignment-dialog";
import { useOps } from "@/components/ops-provider";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DISPATCH_NEXT_STATUS,
  type DispatchAssignmentView,
  type DispatchLane,
  type DispatchRecommendation,
  type DispatchSnapshot,
  type DispatchStatus,
  type DispatchTruck,
} from "@/lib/dispatch";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const STATUS_BADGE_CLASS: Record<DispatchStatus, string> = {
  Queued:
    "border-border bg-muted/70 text-muted-foreground dark:text-muted-foreground",
  Loading:
    "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  Hauling:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Dumping:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Returning:
    "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  Idle: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
};

const STATUS_PROGRESS_CLASS: Record<DispatchStatus, string> = {
  Queued: "bg-muted-foreground/40",
  Loading: "bg-violet-500",
  Hauling: "bg-sky-500",
  Dumping: "bg-emerald-500",
  Returning: "bg-teal-500",
  Idle: "bg-amber-500",
};

const CONFIDENCE_BADGE_CLASS: Record<
  DispatchRecommendation["confidence"],
  string
> = {
  High: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Medium: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Low: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
};

function routeLabel(route: string): string {
  return route.replace("->", "→");
}

function fmt(value: number): string {
  return value.toLocaleString("en-US");
}

async function fetchDispatch(
  shiftId: "day" | "night",
  signal?: AbortSignal
): Promise<DispatchSnapshot> {
  const response = await fetch(`/api/dispatch?shift=${shiftId}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event("mineops:session-expired"));
    }
    let message = "Could not load the dispatch board.";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Non-JSON error body; keep generic message.
    }
    throw new Error(message);
  }
  return (await response.json()) as DispatchSnapshot;
}

interface LaneColumnProps {
  lane: DispatchLane;
  canAdvance: boolean;
  canManage: boolean;
  busyKey: string | null;
  onAdvance: (truckUnitId: string) => void;
  onManage: (truck: DispatchTruck) => void;
  trucks: DispatchTruck[];
}

function LaneColumn({
  lane,
  canAdvance,
  canManage,
  busyKey,
  onAdvance,
  onManage,
  trucks,
}: LaneColumnProps) {
  const loaderMaintenance = lane.loader?.status === "Maintenance Due";
  return (
    <Card
      className={cn(
        "h-full gap-0 py-0!",
        loaderMaintenance && "border-amber-500/35"
      )}
    >
      <CardHeader className="border-b border-border/70 px-4 py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-sm font-semibold tracking-tight">
              {routeLabel(lane.route)}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              {lane.loader ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px]",
                    loaderMaintenance
                      ? "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                      : "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  )}
                >
                  <WrenchIcon className="size-3" />
                  {lane.loader.unitId} · {lane.loader.status}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-amber-500/35 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
                >
                  <CircleAlertIcon className="size-3" />
                  No loader mapped
                </Badge>
              )}
              <span className="text-[10.5px] text-muted-foreground">
                {lane.loadingBay}
              </span>
            </div>
          </div>
          <Badge
            variant="outline"
            className="shrink-0 border-border bg-muted/40 text-[10px]"
            title={`${lane.activeTruckCount} active on lane, ${lane.idleTruckCount} idle`}
          >
            {lane.activeTruckCount} active
            {lane.idleTruckCount > 0 ? ` · ${lane.idleTruckCount} idle` : ""}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2.5 p-4">
        {lane.assignments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-center text-[11px] text-muted-foreground">
            No trucks assigned to this lane.
          </p>
        ) : (
          lane.assignments.map((assignment: DispatchAssignmentView) => {
            const truck =
              trucks.find((unit) => unit.unitId === assignment.truckUnitId) ??
              null;
            const pct = Math.min(
              100,
              Math.round(
                (assignment.cyclesCompleted / Math.max(1, assignment.targetCycles)) *
                  100
              )
            );
            const advanceBusy = busyKey === `advance:${assignment.truckUnitId}`;
            const nextStatus = DISPATCH_NEXT_STATUS[assignment.status];
            return (
              <div
                key={assignment.id}
                className={cn(
                  "space-y-2 rounded-lg border p-3",
                  assignment.status === "Idle"
                    ? "border-amber-500/35 bg-amber-500/[0.04]"
                    : "border-border/70 bg-background/60"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">
                      {assignment.truckUnitId}{" "}
                      <span className="text-[10.5px] font-normal text-muted-foreground">
                        {assignment.truckModel}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      Queue #{assignment.queuePosition} · {assignment.trips}{" "}
                      trips · {assignment.idleMinutes} min idle
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 text-[10px]",
                      STATUS_BADGE_CLASS[assignment.status]
                    )}
                  >
                    {assignment.status}
                  </Badge>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>
                      {assignment.cyclesCompleted}/{assignment.targetCycles}{" "}
                      cycles
                    </span>
                    <span>{pct}% of target</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full transition-[width]",
                        STATUS_PROGRESS_CLASS[assignment.status]
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                {truck?.rosterStatus === "Maintenance Due" ? (
                  <p className="text-[10px] font-medium text-red-700 dark:text-red-300">
                    Roster flags this truck Maintenance Due
                  </p>
                ) : null}
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 flex-1 px-2 text-[10.5px]"
                    disabled={!canAdvance || advanceBusy}
                    title={
                      canAdvance
                        ? `Advance ${assignment.truckUnitId} from ${assignment.status} to ${nextStatus}`
                        : "Requires trip:create permission"
                    }
                    onClick={() => onAdvance(assignment.truckUnitId)}
                  >
                    {advanceBusy ? (
                      <Loader2Icon className="size-3 animate-spin" />
                    ) : (
                      <ArrowRightIcon className="size-3" />
                    )}
                    Advance
                  </Button>
                  {canManage ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0 px-2 text-[10.5px]"
                      disabled={busyKey !== null && busyKey !== "dialog"}
                      onClick={() => {
                        if (truck) onManage(truck);
                      }}
                    >
                      Manage
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
        <p className="mt-auto pt-1 text-[10px] text-muted-foreground">
          {lane.assignedCount} assigned
          {lane.idleTruckCount > 0 ? ` · ${lane.idleTruckCount} idle` : ""} ·{" "}
          {lane.remainingCycles} cycles remaining
        </p>
      </CardContent>
    </Card>
  );
}

interface DialogState {
  mode: "assign" | "manage";
  truckUnitId: string;
  initialRoute?: string;
}

export default function DispatchPage() {
  const { user } = useAuth();
  const { shift } = useOps();
  const shiftId = shift.id;
  const canManage = can(user?.role, "port:update");
  const canAdvance = can(user?.role, "trip:create");
  const [snapshot, setSnapshot] = useState<DispatchSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [confirmingRecommendationId, setConfirmingRecommendationId] =
    useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchDispatch(shiftId, controller.signal);
        if (!cancelled) setSnapshot(next);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the dispatch board."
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
  }, [shiftId, refreshNonce]);

  const reloadSnapshot = useCallback(async () => {
    try {
      const next = await fetchDispatch(shiftId);
      setSnapshot(next);
      setError(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load the dispatch board."
      );
    }
  }, [shiftId]);

  async function patchDispatch(body: Record<string, unknown>): Promise<{
    ok: boolean;
    message?: string;
    data?: Record<string, unknown>;
  }> {
    const response = await fetch("/api/dispatch", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    > & { error?: string };
    if (!response.ok) {
      if (response.status === 401) {
        window.dispatchEvent(new Event("mineops:session-expired"));
      }
      return {
        ok: false,
        message:
          data.error ?? "The dispatch action could not be completed.",
      };
    }
    return { ok: true, data };
  }

  async function handleAdvance(truckUnitId: string): Promise<void> {
    if (busyKey) return;
    setBusyKey(`advance:${truckUnitId}`);
    try {
      const result = await patchDispatch({
        action: "advance",
        shiftId,
        truckUnitId,
      });
      if (!result.ok) {
        toast.error("Status not advanced", {
          description: result.message,
        });
        return;
      }
      await reloadSnapshot();
      const data = result.data ?? {};
      toast.success("Haul cycle advanced", {
        description: `${truckUnitId} · ${String(data.fromStatus ?? "")} → ${String(data.toStatus ?? data.status ?? "")}${
          data.cycleCompleted
            ? ` · cycle ${String(data.cyclesCompleted ?? "")} completed`
            : ""
        } · audit logged.`,
      });
    } catch (advanceError) {
      toast.error("Status not advanced", {
        description:
          advanceError instanceof Error
            ? advanceError.message
            : "The dispatch action could not be completed.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRecommendation(
    recommendation: DispatchRecommendation
  ): Promise<void> {
    if (busyKey || !canManage) return;
    setBusyKey(`apply:${recommendation.truckUnitId}`);
    try {
      const result = await patchDispatch({
        action: "assign",
        shiftId,
        truckUnitId: recommendation.truckUnitId,
        route: recommendation.route,
      });
      if (!result.ok) {
        toast.error("Recommendation not applied", {
          description: result.message,
        });
        return;
      }
      await reloadSnapshot();
      toast.success("Recommendation applied", {
        description: `${recommendation.truckUnitId} → ${routeLabel(recommendation.route)} · starts Queued · target ${String(
          result.data?.targetCycles ?? recommendation.targetCycles
        )} cycles · audit logged.`,
      });
    } catch (applyError) {
      toast.error("Recommendation not applied", {
        description:
          applyError instanceof Error
            ? applyError.message
            : "The dispatch action could not be completed.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDialogAssign(
    truckUnitId: string,
    route: string
  ): Promise<void> {
    if (busyKey) return;
    setBusyKey("dialog");
    setActionError(null);
    try {
      const result = await patchDispatch({
        action: "assign",
        shiftId,
        truckUnitId,
        route,
      });
      if (!result.ok) {
        setActionError(result.message ?? "The truck could not be assigned.");
        return;
      }
      await reloadSnapshot();
      const reassigned = result.data?.action === "reassigned";
      toast.success(reassigned ? "Truck reassigned" : "Truck assigned", {
        description: `${truckUnitId} → ${routeLabel(route)} · Queued${
          reassigned ? " · completed cycles reset" : ""
        } · target ${String(result.data?.targetCycles ?? "")} cycles · audit logged.`,
      });
      setDialogState(null);
    } catch (assignError) {
      setActionError(
        assignError instanceof Error
          ? assignError.message
          : "The truck could not be assigned."
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDialogUnassign(truckUnitId: string): Promise<void> {
    if (busyKey) return;
    setBusyKey("dialog");
    setActionError(null);
    try {
      const result = await patchDispatch({
        action: "unassign",
        shiftId,
        truckUnitId,
      });
      if (!result.ok) {
        setActionError(result.message ?? "The truck could not be unassigned.");
        return;
      }
      await reloadSnapshot();
      toast.success("Truck unassigned", {
        description: `${truckUnitId} returned to the available pool · audit logged.`,
      });
      setDialogState(null);
    } catch (unassignError) {
      setActionError(
        unassignError instanceof Error
          ? unassignError.message
          : "The truck could not be unassigned."
      );
    } finally {
      setBusyKey(null);
    }
  }

  function openAssign(truck: DispatchTruck, initialRoute?: string): void {
    if (!canManage) return;
    setActionError(null);
    setDialogState({
      mode: "assign",
      truckUnitId: truck.unitId,
      initialRoute,
    });
  }

  function openManage(truck: DispatchTruck): void {
    if (!canManage) return;
    setActionError(null);
    setDialogState({ mode: "manage", truckUnitId: truck.unitId });
  }

  const activeSnapshot =
    snapshot && snapshot.shiftId === shiftId ? snapshot : null;
  const dialogTruck = dialogState
    ? (activeSnapshot?.trucks.find(
        (truck) => truck.unitId === dialogState.truckUnitId
      ) ?? null)
    : null;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Dispatch Board" },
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
                  Dispatch Board
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <GaugeIcon className="size-3.5" />
                  Lane assignment &amp; cycle control
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Assign haul trucks to active lanes, advance cycles through
                loading, hauling, dumping and return, and close the shift target
                gap with explainable lane-balance recommendations. Planning
                changes are restricted to Ops Planner or Manager; any field
                role can advance cycle statuses. Manual board only — no live
                GPS or telematics feed is connected.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            >
              <ShieldCheckIcon className="size-3.5" />
              Demo roster · audit logged
            </Badge>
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

          {!activeSnapshot && loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[128px] rounded-xl" />
                ))}
              </div>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-[360px] rounded-xl" />
                  ))}
                </div>
                <Skeleton className="h-[420px] rounded-xl" />
              </div>
            </div>
          ) : null}

          {activeSnapshot ? (
            <>
              <section
                aria-label="Dispatch summary"
                aria-busy={loading}
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Assigned trucks
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(activeSnapshot.summary.assignedCount)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        assigned
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {activeSnapshot.summary.unassignedAvailableCount}{" "}
                      unassigned ·{" "}
                      {activeSnapshot.summary.maintenanceHoldCount} maintenance
                      hold
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      {activeSnapshot.summary.availableRosterTruckCount}{" "}
                      operational roster trucks ·{" "}
                      {activeSnapshot.summary.rosterTruckCount} total on shift
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Shift production
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {fmt(activeSnapshot.summary.producedMT)}
                        <span className="text-sm font-medium text-muted-foreground">
                          {" "}
                          MT
                        </span>
                      </p>
                      <Badge
                        variant="outline"
                        className="border-amber-500/35 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
                      >
                        {activeSnapshot.summary.attainmentPct}% of target
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Target {fmt(activeSnapshot.summary.targetMT)} MT · gap{" "}
                      {fmt(activeSnapshot.summary.gapMT)} MT
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      ≈ {activeSnapshot.summary.tripsToTarget} trips at{" "}
                      {activeSnapshot.summary.nominalPayloadMT} MT avg payload
                      to close the gap
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Cycle status
                    </p>
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {fmt(activeSnapshot.summary.totalCyclesCompleted)}
                      <span className="text-sm font-medium text-muted-foreground">
                        {" "}
                        / {fmt(activeSnapshot.summary.totalTargetCycles)} cycles
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Hauling {activeSnapshot.summary.statusCounts.Hauling} ·
                      Loading {activeSnapshot.summary.statusCounts.Loading} ·
                      Dumping {activeSnapshot.summary.statusCounts.Dumping} ·
                      Returning {activeSnapshot.summary.statusCounts.Returning}
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Queued {activeSnapshot.summary.statusCounts.Queued} · Idle{" "}
                      {activeSnapshot.summary.statusCounts.Idle} ·{" "}
                      {activeSnapshot.cycleTargetMinutes} min cycle target
                    </p>
                  </CardContent>
                </Card>

                <Card className="h-full gap-0 py-0!">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Dispatch lanes
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                        {fmt(activeSnapshot.summary.laneCount)}
                        <span className="text-sm font-medium text-muted-foreground">
                          {" "}
                          lanes
                        </span>
                      </p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          activeSnapshot.recommendations.length > 0
                            ? "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300"
                            : "border-border bg-muted/60 text-muted-foreground"
                        )}
                      >
                        {activeSnapshot.recommendations.length} recommendation
                        {activeSnapshot.recommendations.length === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {activeSnapshot.summary.activeAssignedCount} trucks active
                      · {activeSnapshot.summary.idleAssignedCount} idle
                    </p>
                    <p className="mt-auto text-[11px] text-muted-foreground">
                      Loader health &amp; coverage flags in lane scores
                    </p>
                  </CardContent>
                </Card>
              </section>

              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="flex flex-col gap-5">
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="space-y-1">
                        <h2 className="font-heading text-xl font-semibold tracking-tight">
                          Active lanes
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          Routes and loading equipment are derived from the
                          active shift roster. Assignments are ordered by queue
                          position.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => reloadSnapshot()}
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
                    {activeSnapshot.lanes.length === 0 ? (
                      <Card>
                        <CardContent className="py-8 text-center text-sm text-muted-foreground">
                          No haul lanes on the active roster.
                        </CardContent>
                      </Card>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {activeSnapshot.lanes.map((lane) => (
                          <LaneColumn
                            key={lane.route}
                            lane={lane}
                            trucks={activeSnapshot.trucks}
                            canAdvance={canAdvance}
                            canManage={canManage}
                            busyKey={busyKey}
                            onAdvance={(truckUnitId) =>
                              void handleAdvance(truckUnitId)
                            }
                            onManage={openManage}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <CardTitle className="text-base">
                        Available &amp; maintenance pool
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Unassigned trucks on {activeSnapshot.shiftLabel}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-5 p-5 md:grid-cols-2">
                      <div className="space-y-2.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Available to assign (
                          {activeSnapshot.unassignedAvailable.length})
                        </p>
                        {activeSnapshot.unassignedAvailable.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-xs text-muted-foreground">
                            No available unassigned trucks. Unassign a truck or
                            wait for the next roster.
                          </p>
                        ) : (
                          activeSnapshot.unassignedAvailable.map((truck) => (
                            <div
                              key={truck.unitId}
                              className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3.5 py-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold">
                                  {truck.unitId}{" "}
                                  <span className="text-[10.5px] font-normal text-muted-foreground">
                                    {truck.model}
                                  </span>
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {truck.trips} trips ·{" "}
                                  {fmt(truck.payloadMT)} MT ·{" "}
                                  {truck.idleMinutes} min idle · avg cycle{" "}
                                  {truck.cycleMinutes} min
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 shrink-0 px-2.5 text-[10.5px]"
                                disabled={!canManage || busyKey !== null}
                                title={
                                  canManage
                                    ? "Assign this truck to a lane"
                                    : "Requires Ops Planner or Manager (port:update)"
                                }
                                onClick={() => openAssign(truck)}
                              >
                                Assign
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="space-y-2.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Maintenance hold (
                          {activeSnapshot.maintenanceHold.length})
                        </p>
                        {activeSnapshot.maintenanceHold.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-xs text-muted-foreground">
                            No trucks held for maintenance on this shift.
                          </p>
                        ) : (
                          activeSnapshot.maintenanceHold.map((truck) => (
                            <div
                              key={truck.unitId}
                              className="flex items-start justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/[0.05] px-3.5 py-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold">
                                  {truck.unitId}{" "}
                                  <span className="text-[10.5px] font-normal text-muted-foreground">
                                    {truck.model}
                                  </span>
                                </p>
                                <p className="text-[11px] leading-snug text-amber-900 dark:text-amber-200">
                                  {truck.note}
                                </p>
                              </div>
                              <Link
                                href="/maintenance"
                                className="shrink-0 text-[10.5px] font-medium text-amber-800 underline-offset-2 hover:underline dark:text-amber-300"
                              >
                                Workshop
                              </Link>
                            </div>
                          ))
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="flex flex-col gap-5">
                  <Card className="gap-0 py-0!">
                    <CardHeader className="border-b border-border/70 py-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <CardTitle className="flex items-center gap-1.5 text-base">
                            <SparklesIcon className="size-4 text-violet-600 dark:text-violet-400" />
                            Dispatch recommendation
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Explainable lane-balance baseline ·{" "}
                            {activeSnapshot.shiftLabel.split(" (")[0]}
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          Baseline
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4 p-5">
                      {activeSnapshot.recommendations.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border/70 px-3 py-5 text-xs leading-relaxed text-muted-foreground">
                          No eligible unassigned truck right now. All available
                          trucks are on a lane or held for maintenance.
                        </div>
                      ) : (
                        activeSnapshot.recommendations.map(
                          (recommendation, index) => (
                            <div
                              key={recommendation.id}
                              className={cn(
                                "space-y-3",
                                index > 0 &&
                                  "border-t border-border/60 pt-4"
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold">
                                    {recommendation.truckUnitId} →{" "}
                                    {routeLabel(recommendation.route)}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {recommendation.truckModel} ·{" "}
                                    {recommendation.loadingBay}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "text-[10px]",
                                      CONFIDENCE_BADGE_CLASS[
                                        recommendation.confidence
                                      ]
                                    )}
                                    title="Deterministic dispatch score out of 100 and confidence band"
                                  >
                                    {recommendation.score}/100
                                  </Badge>
                                  <p className="mt-1 text-[9.5px] text-muted-foreground">
                                    {recommendation.confidence} confidence
                                  </p>
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="text-[10px]"
                                >
                                  {recommendation.targetCycles} cycle target
                                </Badge>
                                <Badge
                                  variant="outline"
                                  className="text-[10px]"
                                >
                                  up to{" "}
                                  {fmt(recommendation.plannedCapacityMT)} MT
                                  capacity
                                </Badge>
                              </div>
                              <div>
                                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                  Why
                                </p>
                                <ul className="mt-1.5 space-y-1.5">
                                  {recommendation.reasons.map((reason) => (
                                    <li
                                      key={reason}
                                      className="flex gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground"
                                    >
                                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-violet-500" />
                                      <span>{reason}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              {recommendation.warnings.length > 0 ? (
                                <div className="space-y-1 rounded-lg border border-amber-500/35 bg-amber-500/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                                  <p className="flex items-center gap-1.5 font-semibold">
                                    <CircleAlertIcon className="size-3.5" />
                                    Check before dispatch
                                  </p>
                                  <ul className="space-y-1 pl-4">
                                    {recommendation.warnings.map((warning) => (
                                      <li
                                        key={warning}
                                        className="list-disc"
                                      >
                                        {warning}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                              {recommendation.warnings.length > 0 &&
                              confirmingRecommendationId !==
                                recommendation.id ? (
                                <div className="space-y-1.5">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="w-full border-amber-500/40 text-amber-900 dark:text-amber-200"
                                    disabled={
                                      !canManage ||
                                      busyKey ===
                                        `apply:${recommendation.truckUnitId}`
                                    }
                                    title={
                                      canManage
                                        ? "Review the warning, then confirm to apply"
                                        : "Requires Ops Planner or Manager (port:update)"
                                    }
                                    onClick={() =>
                                      setConfirmingRecommendationId(
                                        recommendation.id
                                      )
                                    }
                                  >
                                    <CircleAlertIcon />
                                    Review warning &amp; continue
                                  </Button>
                                  <p className="text-center text-[10.5px] text-muted-foreground">
                                    Confirmation required:{" "}
                                    {recommendation.warnings.length} warning
                                    {recommendation.warnings.length === 1
                                      ? " needs"
                                      : "s need"}{" "}
                                    review before dispatch.
                                  </p>
                                </div>
                              ) : recommendation.warnings.length > 0 ? (
                                <div className="space-y-1.5">
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="w-full"
                                    disabled={
                                      !canManage ||
                                      busyKey ===
                                        `apply:${recommendation.truckUnitId}`
                                    }
                                    title={
                                      canManage
                                        ? "Confirm and assign this truck to the recommended lane"
                                        : "Requires Ops Planner or Manager (port:update)"
                                    }
                                    onClick={() => {
                                      setConfirmingRecommendationId(null);
                                      void handleRecommendation(recommendation);
                                    }}
                                  >
                                    {busyKey ===
                                    `apply:${recommendation.truckUnitId}` ? (
                                      <>
                                        <Loader2Icon className="animate-spin" />
                                        Applying…
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2Icon />
                                        Confirm &amp; apply recommendation
                                      </>
                                    )}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="w-full text-[11px]"
                                    disabled={
                                      busyKey ===
                                      `apply:${recommendation.truckUnitId}`
                                    }
                                    onClick={() =>
                                      setConfirmingRecommendationId(null)
                                    }
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="w-full"
                                  disabled={
                                    !canManage ||
                                    busyKey ===
                                      `apply:${recommendation.truckUnitId}`
                                  }
                                  title={
                                    canManage
                                      ? "Assign this truck to the recommended lane"
                                      : "Requires Ops Planner or Manager (port:update)"
                                  }
                                  onClick={() =>
                                    void handleRecommendation(recommendation)
                                  }
                                >
                                  {busyKey ===
                                  `apply:${recommendation.truckUnitId}` ? (
                                    <>
                                      <Loader2Icon className="animate-spin" />
                                      Applying…
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2Icon />
                                      Apply recommendation
                                    </>
                                  )}
                                </Button>
                              )}
                              {!canManage ? (
                                <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                                  Applying a planning change requires Ops Planner
                                  or Manager (port:update). You can still
                                  advance cycle statuses.
                                </p>
                              ) : null}
                            </div>
                          )
                        )
                      )}
                    </CardContent>
                  </Card>

                </div>
              </div>

              <Card className="gap-0 py-0!">
                <CardHeader className="border-b border-border/70 py-4">
                  <CardTitle className="text-base">
                    Board rules &amp; roles
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Deterministic dispatch logic, auditable writes
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="flex gap-2.5">
                    <ShieldCheckIcon className="mt-0.5 size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                    <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Role gates:
                      </span>{" "}
                      assign, reassign and unassign require Ops Planner or
                      Manager (
                      <span className="font-mono text-[10.5px]">
                        port:update
                      </span>
                      ). Advancing a cycle requires{" "}
                      <span className="font-mono text-[10.5px]">
                        trip:create
                      </span>{" "}
                      (all three demo roles).
                    </p>
                  </div>
                  <div className="flex gap-2.5">
                    <GaugeIcon className="mt-0.5 size-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                    <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Scoring:
                      </span>{" "}
                      deterministic baseline out of 100 — base 55, lane balance
                      up to 30, loader health +10 / −25, unmapped loader −10,
                      queue −4 per waiting truck. Explainable cues, not a
                      trained ML model.
                    </p>
                  </div>
                  <div className="flex gap-2.5">
                    <ArrowRightIcon className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Cycle flow:
                      </span>{" "}
                      Queued → Loading → Hauling → Dumping → Returning →
                      Queued; leaving Returning increments completed cycles.
                      Idle → Queued resumes without incrementing.
                    </p>
                  </div>
                  <div className="flex gap-2.5">
                    <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Provenance:
                      </span>{" "}
                      assignments live in{" "}
                      <span className="font-mono text-[10.5px]">
                        dispatch_assignments
                      </span>{" "}
                      and every action writes{" "}
                      <span className="font-mono text-[10.5px]">
                        audit_log
                      </span>{" "}
                      in one transaction. Manual board only; no live GPS or
                      telematics feed is connected.
                    </p>
                  </div>
                </CardContent>
              </Card>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The dispatch board is seeded demo evidence: roster status, lane
                targets and cycle progress come from fictional data. The
                recommendation is a deterministic weighted cue (lane balance,
                loader health, queue depth) and is not a trained ML model. No
                live GPS, telematics or equipment feed is connected; every
                assignment, unassign and cycle advance is written transactionally
                to{" "}
                <span className="font-medium text-foreground">audit_log</span>.
              </p>
            </>
          ) : null}
        </div>
      </div>

      {dialogState && dialogTruck && activeSnapshot ? (
        <AssignmentDialog
          key={`${dialogState.mode}-${dialogState.truckUnitId}`}
          open={true}
          onOpenChange={(next) => {
            if (!next) {
              setDialogState(null);
              setActionError(null);
            }
          }}
          mode={dialogState.mode}
          truck={dialogTruck}
          lanes={activeSnapshot.lanes}
          initialRoute={dialogState.initialRoute}
          shiftLabel={activeSnapshot.shiftLabel}
          busy={busyKey === "dialog"}
          error={actionError}
          onAssign={handleDialogAssign}
          onUnassign={handleDialogUnassign}
        />
      ) : null}
    </>
  );
}
