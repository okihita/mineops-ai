"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  FileSignatureIcon,
  Loader2Icon,
  LockIcon,
  PenLineIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { HandoverSnapshotDialog } from "@/components/reports/handover-snapshot-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { ShiftId } from "@/lib/fleet-data";
import {
  HANDOVER_ACK_NOTE_MAX,
  HANDOVER_NOTE_MAX,
  HANDOVER_NOTE_MIN,
  canAcknowledgeHandover,
  canPublishHandover,
  formatReportDate,
  type HandoverStatus,
  type ShiftHandover,
} from "@/lib/handover";
import { cn } from "@/lib/utils";

interface HandoverSignoffProps {
  shiftId: ShiftId;
  shiftLabel: string;
}

interface HandoversResponse {
  shiftId: ShiftId;
  today: string;
  handovers: ShiftHandover[];
}

const STATUS_BADGE_CLASS: Record<HandoverStatus, string> = {
  Published:
    "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Acknowledged:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  Superseded: "border-border bg-muted/60 text-muted-foreground",
};

function fmt(value: number): string {
  return value.toLocaleString("en-US");
}

function formatStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const datePart = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Makassar",
  }).format(date);
  const timePart = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Makassar",
  }).format(date);
  return `${datePart} · ${timePart} WITA`;
}

export function HandoverSignoff({ shiftId, shiftLabel }: HandoverSignoffProps) {
  const { user } = useAuth();
  const [data, setData] = useState<HandoversResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [publishNote, setPublishNote] = useState("");
  const [ackNote, setAckNote] = useState("");
  const [showPublishForm, setShowPublishForm] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [ackError, setAckError] = useState<string | null>(null);

  const canPublish = canPublishHandover(user?.role);
  const canAcknowledge = canAcknowledgeHandover(user?.role);

  const fetchHandovers = useCallback(
    async (signal?: AbortSignal): Promise<HandoversResponse> => {
      const response = await fetch(`/api/handovers?shift=${shiftId}`, {
        cache: "no-store",
        signal,
      });
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        let message = "Could not load handover sign-off records.";
        try {
          const body = (await response.json()) as { error?: string };
          if (body.error) message = body.error;
        } catch {
          // Non-JSON error body; keep generic copy.
        }
        throw new Error(message);
      }
      return (await response.json()) as HandoversResponse;
    },
    [shiftId]
  );

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchHandovers(controller.signal);
        if (!cancelled) setData(next);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load handover sign-off records."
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
  }, [fetchHandovers, refreshNonce]);

  const reload = useCallback(async () => {
    try {
      const next = await fetchHandovers();
      setData(next);
      setError(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load handover sign-off records."
      );
    }
  }, [fetchHandovers]);

  const today = data?.today ?? "";
  const handovers = data?.handovers ?? [];
  const active =
    handovers.find(
      (handover) =>
        handover.reportDate === today && handover.status !== "Superseded"
    ) ?? null;
  const historyRows = handovers.filter(
    (handover) => handover.id !== active?.id
  );
  const isPreparer = Boolean(
    active?.preparedBy && user?.id && active.preparedBy === user.id
  );
  const publishLength = publishNote.trim().length;
  const ackLength = ackNote.trim().length;

  async function publishHandover(): Promise<void> {
    if (!canPublish || publishing) return;
    if (publishLength < HANDOVER_NOTE_MIN) {
      setPublishError(
        "Add at least 8 characters describing shift priorities and watch-outs."
      );
      return;
    }
    if (publishLength > HANDOVER_NOTE_MAX) {
      setPublishError("Keep the handover note under 600 characters.");
      return;
    }
    setPublishing(true);
    setPublishError(null);
    try {
      const response = await fetch("/api/handovers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          shiftId,
          note: publishNote,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        supersedesId?: string | null;
      };
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        setPublishError(body.error ?? "Could not publish the handover.");
        return;
      }
      await reload();
      setPublishNote("");
      setShowPublishForm(false);
      const revised = Boolean(body.supersedesId);
      toast.success(
        revised ? "Revised handover published" : "Handover published",
        {
          description: `${shiftLabel} · locked snapshot saved${
            revised
              ? " and previous awaiting version superseded"
              : ""
          } · awaiting incoming acknowledgement · audit logged.`,
        }
      );
    } catch (publishFailure) {
      setPublishError(
        publishFailure instanceof Error
          ? publishFailure.message
          : "Could not publish the handover."
      );
    } finally {
      setPublishing(false);
    }
  }

  async function acknowledgeHandover(handover: ShiftHandover): Promise<void> {
    if (!canAcknowledge || acknowledging) return;
    if (ackLength > HANDOVER_ACK_NOTE_MAX) {
      setAckError("Keep the acknowledgement note under 500 characters.");
      return;
    }
    setAcknowledging(true);
    setAckError(null);
    try {
      const response = await fetch("/api/handovers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "acknowledge",
          id: handover.id,
          note: ackNote,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        setAckError(body.error ?? "Could not acknowledge the handover.");
        return;
      }
      await reload();
      setAckNote("");
      toast.success("Handover acknowledged", {
        description: `${shiftLabel} · ${formatReportDate(
          handover.reportDate
        )} snapshot locked · audit logged.`,
      });
    } catch (ackFailure) {
      setAckError(
        ackFailure instanceof Error
          ? ackFailure.message
          : "Could not acknowledge the handover."
      );
    } finally {
      setAcknowledging(false);
    }
  }

  const publishForm = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void publishHandover();
      }}
      noValidate
      className="space-y-3 rounded-lg border border-border/70 bg-muted/20 px-3.5 py-3.5"
    >
      <div className="space-y-1">
        <Label htmlFor="handover-note">
          Shift priorities &amp; watch-outs
        </Label>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Stored with a locked server-side snapshot of the current{" "}
          {shiftLabel} KPIs, risks and open actions. Acknowledging the snapshot
          locks it for the report date.
        </p>
      </div>
      <Textarea
        id="handover-note"
        rows={3}
        placeholder="e.g. DT-104 injector service pending; Pit B excavator hydraulic check; confirm weighbridge register before barge loading."
        value={publishNote}
        onChange={(event) => setPublishNote(event.target.value)}
        maxLength={HANDOVER_NOTE_MAX}
        disabled={publishing}
        className="min-h-[84px] text-xs leading-relaxed"
      />
      <div className="flex items-center justify-between gap-3 text-[10.5px] text-muted-foreground">
        <span>
          At least {HANDOVER_NOTE_MIN} characters · stored in shift_handovers
        </span>
        <span className="tabular-nums">
          {publishLength}/{HANDOVER_NOTE_MAX}
        </span>
      </div>
      {publishError ? (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-[11px] text-red-800 dark:text-red-300"
        >
          {publishError}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {showPublishForm && active ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setShowPublishForm(false);
              setPublishError(null);
            }}
            disabled={publishing}
          >
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          size="sm"
          disabled={
            publishing ||
            publishLength < HANDOVER_NOTE_MIN ||
            publishLength > HANDOVER_NOTE_MAX
          }
        >
          {publishing ? (
            <>
              <Loader2Icon className="animate-spin" />
              Publishing…
            </>
          ) : (
            <>
              <PenLineIcon />
              {active?.status === "Published"
                ? "Supersede & publish"
                : "Publish handover"}
            </>
          )}
        </Button>
      </div>
    </form>
  );

  return (
    <div data-report-screen className="space-y-4 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl space-y-1">
          <h2 className="font-heading text-xl font-semibold tracking-tight">
            Digital handover sign-off
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Publish an immutable snapshot of this{" "}
            <span className="font-medium text-foreground">{shiftLabel}</span>{" "}
            handover with priorities, then capture the incoming reviewer&apos;s
            acknowledgement. Acknowledged snapshots are locked, and every
            publish or acknowledgement is written to the audit log.
          </p>
        </div>
        <Badge variant="outline" className="gap-1.5 text-[10px]">
          <ShieldCheckIcon className="size-3" />
          Immutable snapshot · audit logged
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

      {!data && loading ? (
        <div className="space-y-4">
          <Skeleton className="h-[248px] rounded-xl" />
          <Skeleton className="h-[170px] rounded-xl" />
        </div>
      ) : null}

      {data ? (
        <>
          <Card className="gap-0 py-0!">
            <CardHeader className="border-b border-border/70 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <FileSignatureIcon className="size-4 text-amber-600 dark:text-amber-400" />
                    Today&apos;s handover
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {shiftLabel} · {formatReportDate(today)} ·{" "}
                    {active
                      ? active.status === "Published"
                        ? "awaiting incoming acknowledgement"
                        : active.status === "Acknowledged"
                          ? "acknowledged and locked"
                          : "superseded"
                      : "not published yet"}
                  </CardDescription>
                </div>
                {active ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px]",
                      STATUS_BADGE_CLASS[active.status]
                    )}
                  >
                    {active.status === "Published" ? (
                      <FileSignatureIcon className="size-3" />
                    ) : active.status === "Acknowledged" ? (
                      <LockIcon className="size-3" />
                    ) : null}
                    {active.status}
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-border bg-muted/60 text-[10px] text-muted-foreground"
                  >
                    No active snapshot
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              {active ? (
                <>
                  {active.supersedesId ? (
                    <p className="text-[11px] text-muted-foreground">
                      Handover #{active.id} replaces #{active.supersedesId}; the
                      earlier awaiting version is superseded and read-only.
                    </p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Production / target
                      </p>
                      <p className="mt-1 text-sm font-semibold tabular-nums">
                        {fmt(active.coalMT)} / {fmt(active.targetMT)} MT
                      </p>
                      <p className="text-[10.5px] text-muted-foreground">
                        {active.attainmentPct}% attained
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Target gap
                      </p>
                      <p className="mt-1 text-sm font-semibold tabular-nums">
                        {fmt(active.gapMT)} MT
                      </p>
                      <p className="text-[10.5px] text-muted-foreground">
                        Remaining against shift target
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Risks in snapshot
                      </p>
                      <p className="mt-1 text-sm font-semibold tabular-nums">
                        {active.riskCount}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground">
                        Open risks in report snapshot
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Open actions
                      </p>
                      <p className="mt-1 text-sm font-semibold tabular-nums">
                        {active.openActionCount}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground">
                        Handover actions to carry forward
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1 rounded-lg border border-border/70 bg-muted/25 px-3.5 py-3">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Prepared note
                    </p>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                      {active.preparedNote}
                    </p>
                    <p className="text-[10.5px] text-muted-foreground">
                      Handover #{active.id} · prepared by{" "}
                      <span className="font-medium text-foreground">
                        {active.preparedByName}
                      </span>{" "}
                      · {formatStamp(active.preparedAt)}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <HandoverSnapshotDialog handover={active} />
                  </div>

                  {active.status === "Published" ? (
                    isPreparer ? (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                        <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
                        <p>
                          Published by you — the incoming reviewer must
                          acknowledge. Switch to another demo persona (for
                          example Andi, Field Supervisor) to acknowledge this
                          snapshot.
                        </p>
                      </div>
                    ) : canAcknowledge ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void acknowledgeHandover(active);
                        }}
                        noValidate
                        className="space-y-2.5 rounded-lg border border-sky-500/25 bg-sky-500/[0.04] px-3.5 py-3.5"
                      >
                        <div className="space-y-1">
                          <Label
                            htmlFor="handover-ack-note"
                            className="flex items-center gap-1.5 text-xs"
                          >
                            <CheckCircle2Icon className="size-3.5 text-sky-600 dark:text-sky-400" />
                            Acknowledge as incoming reviewer
                          </Label>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Signing locks this snapshot for{" "}
                            {formatReportDate(active.reportDate)} and records
                            your name, note and timestamp in audit_log. This
                            cannot be undone.
                          </p>
                        </div>
                        <Textarea
                          id="handover-ack-note"
                          rows={2}
                          placeholder="Optional incoming note: received priorities, DT-104 watch, Pit B excavator check…"
                          value={ackNote}
                          onChange={(event) => setAckNote(event.target.value)}
                          maxLength={HANDOVER_ACK_NOTE_MAX}
                          disabled={acknowledging}
                          className="min-h-[64px] text-xs leading-relaxed"
                        />
                        {ackError ? (
                          <p
                            role="alert"
                            className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-[11px] text-red-800 dark:text-red-300"
                          >
                            {ackError}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10.5px] text-muted-foreground">
                            Optional note ·{" "}
                            <span className="tabular-nums">
                              {ackLength}/{HANDOVER_ACK_NOTE_MAX}
                            </span>
                          </span>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={
                              acknowledging ||
                              ackLength > HANDOVER_ACK_NOTE_MAX
                            }
                          >
                            {acknowledging ? (
                              <>
                                <Loader2Icon className="animate-spin" />
                                Acknowledging…
                              </>
                            ) : (
                              <>
                                <CheckCircle2Icon />
                                Acknowledge handover
                              </>
                            )}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Acknowledgement requires trip:create permission.
                      </p>
                    )
                  ) : (
                    <div className="space-y-1 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-3 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <LockIcon className="size-3.5" />
                        Acknowledged &amp; locked
                      </p>
                      <p>
                        By{" "}
                        <span className="font-medium">
                          {active.acknowledgedByName ?? "Incoming reviewer"}
                        </span>
                        {active.acknowledgedAt
                          ? ` · ${formatStamp(active.acknowledgedAt)}`
                          : ""}
                      </p>
                      {active.acknowledgedNote ? (
                        <p className="whitespace-pre-wrap">
                          “{active.acknowledgedNote}”
                        </p>
                      ) : null}
                      <p className="text-[11px] opacity-80">
                        Acknowledged snapshots cannot be superseded for this
                        shift and date; a fresh handover can be published for
                        the next shift or report date.
                      </p>
                    </div>
                  )}

                  {active.status === "Published" && canPublish ? (
                    <div className="border-t border-border/60 pt-3">
                      {showPublishForm ? (
                        publishForm
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="max-w-xl text-[11.5px] leading-relaxed text-muted-foreground">
                            Need to correct the note or metrics? Publishing a
                            fresh snapshot supersedes this awaiting version
                            until it is acknowledged.
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setShowPublishForm(true);
                              setPublishError(null);
                            }}
                          >
                            <PenLineIcon />
                            Publish revised snapshot
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : null}
                </>
              ) : canPublish ? (
                publishForm
              ) : (
                <div className="rounded-lg border border-dashed border-border/70 px-3.5 py-5 text-xs leading-relaxed text-muted-foreground">
                  Only Ops Planner or Manager can publish a shift handover
                  (port:update). You can acknowledge once one is published for
                  this shift.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="gap-0 py-0!">
            <CardHeader className="border-b border-border/70 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="text-base">
                    Handover history
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {shiftLabel} · superseded revisions and earlier dated
                    snapshots
                  </CardDescription>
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
            </CardHeader>
            <CardContent className="p-5">
              {historyRows.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border/70 px-3 py-5 text-center text-xs text-muted-foreground">
                  {active
                    ? "No earlier versions for this shift yet. Superseded revisions and earlier dated handovers will stay here."
                    : "No handovers published for this shift yet."}
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {historyRows.slice(0, 8).map((handover) => (
                    <div
                      key={handover.id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-semibold">
                            {formatReportDate(handover.reportDate)}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              STATUS_BADGE_CLASS[handover.status]
                            )}
                          >
                            {handover.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Handover #{handover.id} · prepared by{" "}
                          {handover.preparedByName} ·{" "}
                          {formatStamp(handover.preparedAt)}
                          {handover.supersedesId
                            ? ` · replaces #${handover.supersedesId}`
                            : ""}
                        </p>
                        <p className="line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                          {handover.preparedNote}
                        </p>
                        {handover.status === "Acknowledged" ? (
                          <p className="text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-300">
                            Acknowledged by{" "}
                            {handover.acknowledgedByName ?? "Incoming reviewer"}
                            {handover.acknowledgedAt
                              ? ` · ${formatStamp(handover.acknowledgedAt)}`
                              : ""}
                            {handover.acknowledgedNote
                              ? ` — “${handover.acknowledgedNote}”`
                              : ""}
                          </p>
                        ) : null}
                      </div>
                      <div className="shrink-0 text-left sm:text-right">
                        <p className="text-xs font-semibold tabular-nums">
                          {fmt(handover.coalMT)} / {fmt(handover.targetMT)} MT
                        </p>
                        <p className="text-[10.5px] text-muted-foreground">
                          Gap {fmt(handover.gapMT)} MT ·{" "}
                          {handover.attainmentPct}%
                        </p>
                        <p className="text-[10.5px] text-muted-foreground">
                          {handover.riskCount} risks ·{" "}
                          {handover.openActionCount} actions
                        </p>
                        <div className="mt-2 flex sm:justify-end">
                          <HandoverSnapshotDialog handover={handover} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
