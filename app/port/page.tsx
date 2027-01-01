"use client";

import { useMemo, useState } from "react";
import {
  AnchorIcon,
  CircleCheckIcon,
  ClockIcon,
  SearchIcon,
  ShipIcon,
  TriangleAlertIcon,
  WavesIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import PageHeader from "@/components/page-header";
import { NewShipmentDialog } from "@/components/port/new-shipment-dialog";
import UrlFilterSync from "@/components/url-filter-sync";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { can } from "@/lib/rbac";
import type { ShipmentStatus } from "@/lib/ops-store";
import { cn } from "@/lib/utils";

const STAGES: ShipmentStatus[] = [
  "Loading",
  "Sailed",
  "At anchorage",
  "Transshipped",
];

const STATUS_BADGE: Record<ShipmentStatus, string> = {
  Loading:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Sailed: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  "At anchorage":
    "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  Transshipped:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

const NEXT_STATUS: Record<ShipmentStatus, ShipmentStatus | null> = {
  Loading: "Sailed",
  Sailed: "At anchorage",
  "At anchorage": "Transshipped",
  Transshipped: null,
};

const NEXT_ACTION: Record<ShipmentStatus, string | null> = {
  Loading: "Mark Sailed",
  Sailed: "Mark At anchorage",
  "At anchorage": "Mark Transshipped",
  Transshipped: null,
};

function formatDateLabel(dateOnly: string): string {
  const date = new Date(`${dateOnly}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return dateOnly;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export default function PortPage() {
  const { state, updateShipmentStatus, refresh } = useOps();
  const { user } = useAuth();
  const canUpdate = can(user?.role, "port:update");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const metrics = state.portMetrics;
  const shipments = state.shipments;
  const filteredShipments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return shipments;
    return shipments.filter((shipment) =>
      `${shipment.id} ${shipment.bargeName} ${shipment.tugName} ${shipment.jetty} ${shipment.destination} ${shipment.status}`
        .toLowerCase()
        .includes(q)
    );
  }, [shipments, query]);
  const summary = useMemo(() => {
    const active = shipments.filter(
      (shipment) => shipment.status !== "Transshipped"
    );
    const demurrage = active.reduce(
      (acc, shipment) => acc + shipment.demurrageUSD,
      0
    );
    return {
      active: active.length,
      loading: shipments.filter((s) => s.status === "Loading").length,
      atAnchorage: shipments.filter((s) => s.status === "At anchorage").length,
      transshipped: shipments.filter((s) => s.status === "Transshipped").length,
      demurrage,
    };
  }, [shipments]);

  async function handleAdvance(id: string, nextStatus: ShipmentStatus) {
    if (updatingId) return;
    setUpdatingId(id);
    try {
      await updateShipmentStatus(id, nextStatus);
      toast.success("Barge status updated", {
        description: `Shipment moved to ${nextStatus} · audit logged.`,
      });
    } catch (error) {
      toast.error("Barge status not updated", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Port & Barge" },
        ]}
      >
        <NewShipmentDialog
          canCreate={canUpdate}
          existingShipments={shipments}
          onCreated={refresh}
        />
      </PageHeader>
      <UrlFilterSync param="q" onApply={setQuery} />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight">
                Port &amp; barge dispatch
              </h1>
              <Badge
                variant="outline"
                className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              >
                Jetty → transshipment
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              ROM stockpile, crushing, weighbridge, quality and barge laycan
              tracking for the jetty. Each status step moves forward through a
              server-enforced workflow.
            </p>
          </div>

          {!canUpdate ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-sm text-amber-800 dark:text-amber-300">
              Read-only for this persona: dispatch status is updated by Ops
              Planner or Operations Manager.
            </div>
          ) : null}

          <section
            aria-label="Port summary"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <WavesIcon className="size-3.5" />
                  Port stockpile
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {metrics
                    ? metrics.stockpileMT.toLocaleString()
                    : "—"}{" "}
                  <span className="text-sm font-medium text-muted-foreground">
                    MT
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Crushed today{" "}
                  {metrics ? metrics.crushedMTToday.toLocaleString() : "—"} MT
                  · weighed {metrics ? metrics.weighedMTToday.toLocaleString() : "—"}{" "}
                  MT
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <ShipIcon className="size-3.5" />
                  Loaded to barges today
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {metrics
                    ? metrics.bargeLoadedMTToday.toLocaleString()
                    : "—"}{" "}
                  <span className="text-sm font-medium text-muted-foreground">
                    MT
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.active} active barge{summary.active === 1 ? "" : "s"} ·{" "}
                  {summary.loading} loading · {summary.atAnchorage} at anchorage
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <AnchorIcon className="size-3.5" />
                  Product quality
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {metrics ? `${metrics.qualityGAR} GAR` : "—"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {metrics
                    ? `TM ${metrics.moisturePct}% · Ash ${metrics.ashPct}% · TS ${metrics.sulphurPct}% · draft var ${metrics.draftSurveyVariancePct}%`
                    : "Quality metrics unavailable"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <ClockIcon className="size-3.5" />
                  Demurrage exposure
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p
                  className={cn(
                    "text-2xl font-semibold tabular-nums",
                    summary.demurrage > 0
                      ? "text-red-600 dark:text-red-400"
                      : "text-emerald-700 dark:text-emerald-300"
                  )}
                >
                  ${summary.demurrage.toLocaleString("en-US")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Across active barges · {summary.transshipped} transshipped
                </p>
              </CardContent>
            </Card>
          </section>

          {metrics ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Jetty control-room snapshot
                </CardTitle>
                <CardDescription>
                  ROM crushing, weighbridge and barge loading totals updated{" "}
                  {new Date(metrics.updatedAt).toLocaleString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                    timeZone: "Asia/Jakarta",
                  })}{" "}
                  WITA.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {[
                    ["Crushed today", `${metrics.crushedMTToday.toLocaleString()} MT`],
                    ["Weighed today", `${metrics.weighedMTToday.toLocaleString()} MT`],
                    [
                      "Barge loaded today",
                      `${metrics.bargeLoadedMTToday.toLocaleString()} MT`,
                    ],
                    ["Draft survey variance", `${metrics.draftSurveyVariancePct}%`],
                    [
                      "Quality (GAR)",
                      `${metrics.qualityGAR} GAR`,
                    ],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-lg border bg-muted/30 p-3"
                    >
                      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        {label}
                      </p>
                      <p className="mt-1 text-base font-semibold tabular-nums">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                {metrics.draftSurveyVariancePct > 0.5 ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                    <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
                    <p>
                      Draft survey variance is {metrics.draftSurveyVariancePct}%
                      — above the 0.5% tolerance. Re-check hatch survey and
                      weighbridge tickets before the next barge sails; quality
                      claims and demurrage usually trace back to this gap.
                    </p>
                  </div>
                ) : null}
                <p className="text-[11px] text-muted-foreground">
                  Demo note: stockpile, quality and draught figures are
                  synthetic values for this portfolio dataset.
                </p>
              </CardContent>
            </Card>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-semibold tracking-tight">
              Barge queue
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search BGE id, barge, tug or status…"
                  aria-label="Filter barge shipments"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {query.trim()
                  ? `${filteredShipments.length} of ${shipments.length} barges · `
                  : ""}
                Loading → Sailed → At anchorage → Transshipped
              </p>
            </div>
          </div>

          {shipments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <ShipIcon className="size-6 text-muted-foreground" />
                <p className="text-sm font-medium">No barge shipments</p>
                <p className="text-xs text-muted-foreground">
                  Seed the demo dataset to load the barge queue.
                </p>
              </CardContent>
            </Card>
          ) : filteredShipments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <ShipIcon className="size-6 text-muted-foreground" />
                <p className="text-sm font-medium">
                  No barges match “{query.trim()}”
                </p>
                <p className="text-xs text-muted-foreground">
                  Try a shipment ID like BGE-3002, a barge name or a workflow
                  status.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-1"
                  onClick={() => setQuery("")}
                >
                  Clear filter
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredShipments.map((shipment) => {
                const nextStatus = NEXT_STATUS[shipment.status];
                const nextLabel = NEXT_ACTION[shipment.status];
                const currentStageIndex = STAGES.indexOf(shipment.status);
                const isUpdating = updatingId === shipment.id;
                return (
                  <Card key={shipment.id} className="gap-0 overflow-hidden py-0!">
                    <CardHeader className="border-b py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="flex items-center gap-2 text-base">
                              <ShipIcon className="size-4 text-muted-foreground" />
                              {shipment.bargeName}
                            </CardTitle>
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-medium",
                                STATUS_BADGE[shipment.status]
                              )}
                            >
                              {shipment.status}
                            </Badge>
                            {shipment.demurrageUSD > 0 ? (
                              <Badge
                                variant="outline"
                                className="border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
                              >
                                Demurrage ${shipment.demurrageUSD.toLocaleString("en-US")}
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              >
                                No demurrage
                              </Badge>
                            )}
                          </div>
                          <CardDescription>
                            Tug {shipment.tugName} · {shipment.jetty} →{" "}
                            {shipment.destination}
                          </CardDescription>
                        </div>
                        {canUpdate && nextStatus && nextLabel ? (
                          <Button
                            size="sm"
                            disabled={isUpdating}
                            onClick={() =>
                              void handleAdvance(shipment.id, nextStatus)
                            }
                          >
                            {isUpdating ? "Updating…" : nextLabel}
                          </Button>
                        ) : shipment.status === "Transshipped" ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          >
                            <CircleCheckIcon className="size-3.5" />
                            Completed
                          </Badge>
                        ) : null}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4 py-4">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg border bg-muted/30 p-3">
                          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Coal volume
                          </p>
                          <p className="mt-1 text-base font-semibold tabular-nums">
                            {shipment.coalMT.toLocaleString()} MT
                          </p>
                        </div>
                        <div className="rounded-lg border bg-muted/30 p-3">
                          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Quality
                          </p>
                          <p className="mt-1 text-sm font-medium tabular-nums">
                            {shipment.qualityGAR} GAR · TM {shipment.moisturePct}% ·
                            Ash {shipment.ashPct}% · TS {shipment.sulphurPct}%
                          </p>
                        </div>
                        <div className="rounded-lg border bg-muted/30 p-3">
                          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Laycan window
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {formatDateLabel(shipment.laycanStart)} →{" "}
                            {formatDateLabel(shipment.laycanEnd)}
                          </p>
                        </div>
                        <div className="rounded-lg border bg-muted/30 p-3">
                          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Demurrage USD
                          </p>
                          <p
                            className={cn(
                              "mt-1 text-base font-semibold tabular-nums",
                              shipment.demurrageUSD > 0 &&
                                "text-red-600 dark:text-red-400"
                            )}
                          >
                            ${shipment.demurrageUSD.toLocaleString("en-US")}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {STAGES.map((stage, index) => {
                          const isCurrent = index === currentStageIndex;
                          const isDone = index < currentStageIndex;
                          return (
                            <span
                              key={stage}
                              aria-current={isCurrent ? "step" : undefined}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                                isCurrent &&
                                  "border-amber-500/40 bg-amber-500/15 text-amber-900 dark:text-amber-200",
                                isDone &&
                                  "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                                !isCurrent &&
                                  !isDone &&
                                  "text-muted-foreground"
                              )}
                            >
                              {isDone ? (
                                <CircleCheckIcon className="size-3" />
                              ) : (
                                <span
                                  className={cn(
                                    "size-1.5 rounded-full",
                                    isCurrent ? "bg-amber-500" : "bg-muted-foreground/40"
                                  )}
                                />
                              )}
                              {stage}
                            </span>
                          );
                        })}
                      </div>

                      {shipment.remarks ? (
                        <p className="text-sm text-muted-foreground">
                          {shipment.remarks}
                        </p>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
