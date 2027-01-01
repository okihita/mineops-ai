"use client";

import { useState } from "react";
import {
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
  LockIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  formatReportDate,
  type HandoverStatus,
  type ShiftHandover,
} from "@/lib/handover";
import { cn } from "@/lib/utils";

interface HandoverSnapshotDialogProps {
  handover: ShiftHandover;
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

function fmtDecimal(value: number, digits = 2): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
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

export function HandoverSnapshotDialog({
  handover,
}: HandoverSnapshotDialogProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const snapshot = handover.snapshot;
  const nowActions = snapshot
    ? snapshot.actions.filter((action) => action.priority === "Now").length
    : 0;
  const jsonText = snapshot ? JSON.stringify(snapshot, null, 2) : "";
  const fileName = `mineops-handover-${handover.shiftId}-${handover.reportDate}-${handover.id}.json`;

  async function handleCopy(): Promise<void> {
    if (!snapshot) return;
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      toast.success("Snapshot JSON copied", {
        description: `Handover #${handover.id} · ${formatReportDate(handover.reportDate)} · full stored JSONB payload.`,
      });
    } catch {
      toast.error("Could not copy snapshot JSON", {
        description: "Clipboard access was blocked by the browser.",
      });
    }
  }

  function handleDownload(): void {
    if (!snapshot) return;
    const blob = new Blob([jsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success("Snapshot JSON downloaded", {
      description: fileName,
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5 text-[11px]"
          title="Inspect the immutable JSONB snapshot stored at publish time"
        >
          <FileTextIcon className="size-3.5" />
          View snapshot
        </Button>
      </DialogTrigger>
      <DialogContent className="top-[8vh] flex max-h-[86svh] w-[calc(100%-1rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 pr-7">
              <LockIcon className="size-4 shrink-0" />
              Locked snapshot · Handover #{handover.id}
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px]",
                  STATUS_BADGE_CLASS[handover.status]
                )}
              >
                {handover.status}
              </Badge>
            </DialogTitle>
            <DialogDescription>
              Immutable JSONB snapshot saved when this handover was published.
              Later publish actions add a new row; this payload never changes.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 pt-4 pb-6 sm:px-5">
          {snapshot ? (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-[10.5px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <ShieldCheckIcon className="size-3.5" />
                  {formatReportDate(handover.reportDate)} · {handover.shiftId === "night" ? "Night" : "Day"} shift
                </span>
                <span>
                  Prepared by {handover.preparedByName} ·{" "}
                  {formatStamp(handover.preparedAt)}
                </span>
                {handover.supersedesId ? (
                  <span>Replaces handover #{handover.supersedesId}</span>
                ) : null}
              </div>

              <p className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5 text-xs leading-relaxed">
                {snapshot.summaryLine}
              </p>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                    Production
                  </p>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    {fmt(handover.coalMT)} / {fmt(handover.targetMT)} MT
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {handover.attainmentPct}% attained
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                    Target gap
                  </p>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    {fmt(handover.gapMT)} MT
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    ≈ {fmt(snapshot.kpis.tripsToTarget)} trips to close
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                    Risks captured
                  </p>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    {snapshot.risks.length}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {fmt(snapshot.normalUnits)} normal in roster
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                    Open actions
                  </p>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    {snapshot.actions.length}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {nowActions} Now priority · fuel {fmtDecimal(snapshot.kpis.avgFuelPerMT)} L/MT
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                  Priority actions captured
                </p>
                {snapshot.actions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 px-3 py-2.5 text-[11px] text-muted-foreground">
                    No priority actions were carried into this snapshot.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {snapshot.actions.slice(0, 4).map((action, index) => (
                      <div
                        key={`${action.category}-${action.title}-${index}`}
                        className="rounded-lg border border-border/70 bg-background/60 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className="text-[9.5px] uppercase"
                          >
                            {action.priority}
                          </Badge>
                          <span className="text-[10.5px] text-muted-foreground">
                            {action.category} · {action.ownerRole}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] font-medium">
                          {action.title}
                        </p>
                        <p className="line-clamp-3 text-[11px] leading-relaxed text-muted-foreground">
                          {action.detail}
                        </p>
                      </div>
                    ))}
                    {snapshot.actions.length > 4 ? (
                      <p className="text-[10.5px] text-muted-foreground">
                        +{snapshot.actions.length - 4} more actions in the full
                        JSON payload below.
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="space-y-1 rounded-lg border border-border/70 bg-muted/25 px-3.5 py-3">
                <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                  Prepared note
                </p>
                <p className="text-xs leading-relaxed whitespace-pre-wrap">
                  {handover.preparedNote}
                </p>
                {handover.status === "Acknowledged" ? (
                  <p className="border-t border-border/60 pt-2 text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-300">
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

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-[10.5px] text-muted-foreground">
                <span>
                  Snapshot generated {formatStamp(snapshot.generatedAt)} ·
                  model {snapshot.model}
                </span>
                <span className="font-mono">
                  {fmt(jsonText.length)} chars JSONB
                </span>
              </div>
            </>
          ) : (
            <p className="rounded-lg border border-dashed border-border/70 px-3.5 py-5 text-xs text-muted-foreground">
              This handover does not include a stored snapshot payload.
            </p>
          )}

          {snapshot ? (
            <details className="rounded-lg border border-border/70 bg-muted/25">
              <summary className="cursor-pointer px-3.5 py-2.5 text-[11px] font-medium text-muted-foreground select-none hover:text-foreground">
                Raw JSON payload (read-only)
              </summary>
              <pre className="max-h-52 overflow-auto border-t border-border/60 px-3.5 py-2.5 font-mono text-[10px] leading-relaxed text-muted-foreground">
                {jsonText}
              </pre>
            </details>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-border px-4 py-3 sm:px-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopy()}
                disabled={!snapshot}
                className="w-full gap-1.5 text-[11px] sm:w-auto"
              >
                <CopyIcon className="size-3.5" />
                {copied ? "Copied" : "Copy JSON"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={!snapshot}
                className="w-full gap-1.5 text-[11px] sm:w-auto"
              >
                <DownloadIcon className="size-3.5" />
                Download JSON
              </Button>
            </div>
            <DialogClose asChild>
              <Button type="button" size="sm" className="w-full sm:w-auto">
                Close
              </Button>
            </DialogClose>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
