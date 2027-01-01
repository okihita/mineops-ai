"use client";

import { useState } from "react";
import {
  ArrowUpRightIcon,
  CheckCircle2Icon,
  Clock3Icon,
  Loader2Icon,
  ShieldAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CATEGORY_ICONS,
  CATEGORY_ROLE_GUIDANCE,
  SEVERITY_BADGE_CLASS,
  STATUS_BADGE_CLASS,
  STATUS_LABELS,
  formatActionTimestamp,
} from "@/components/actions/action-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  actionCategoryPermission,
  type ActionCenterItem,
  type AssignableUser,
} from "@/lib/action-center";
import type { SessionUser } from "@/lib/auth/types";
import type { ShiftId } from "@/lib/fleet-data";
import { can, ROLE_LABELS } from "@/lib/rbac";
import { cn } from "@/lib/utils";

type ActionOperation = "acknowledge" | "assign" | "resolve" | "reopen";

interface ActionDetailDialogProps {
  action: ActionCenterItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shiftId: ShiftId;
  assignees: AssignableUser[];
  currentUser: SessionUser | null;
  onUpdated: () => Promise<void>;
}

export default function ActionDetailDialog({
  action,
  open,
  onOpenChange,
  shiftId,
  assignees,
  currentUser,
  onUpdated,
}: ActionDetailDialogProps) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<ActionOperation | null>(null);

  if (!action) return null;

  const permission = actionCategoryPermission(action.category);
  const canManage = currentUser ? can(currentUser.role, permission) : false;
  const CategoryIcon = CATEGORY_ICONS[action.category];

  async function submit(
    operation: ActionOperation,
    extra: Record<string, unknown> = {}
  ): Promise<void> {
    if (!action) return;
    setBusy(operation);
    try {
      const response = await fetch("/api/actions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionKey: action.key,
          action: operation,
          shift: shiftId,
          ...extra,
        }),
      });
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        let message = "Action could not be updated.";
        try {
          const body = (await response.json()) as { error?: string };
          if (body.error) message = body.error;
        } catch {
          // Non-JSON error body; keep the generic message.
        }
        throw new Error(message);
      }
      await onUpdated();
      const titles: Record<ActionOperation, string> = {
        acknowledge: "Action acknowledged",
        assign: "Assignee updated",
        resolve: "Action resolved",
        reopen: "Action reopened",
      };
      const descriptions: Record<ActionOperation, string> = {
        acknowledge: "Follow-up ownership is recorded in the audit trail.",
        assign: "The new owner is recorded in the audit trail.",
        resolve: "Resolution note saved with your name in the audit log.",
        reopen: "Back in the active queue with the previous state audited.",
      };
      toast.success(titles[operation], { description: descriptions[operation] });
      if (operation === "resolve") {
        onOpenChange(false);
      }
    } catch (error) {
      toast.error("Action not updated", {
        description:
          error instanceof Error
            ? error.message
            : "Could not update the action.",
      });
    } finally {
      setBusy(null);
    }
  }

  function handleAssign(value: string): void {
    if (!action) return;
    if (value === "unassigned") {
      void submit("assign", { assigneeId: null });
      return;
    }
    void submit("assign", { assigneeId: value });
  }

  const assigneeValue = action.assignee?.id ?? "unassigned";
  const isSyncing = busy !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isSyncing) onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="shrink-0 border-b px-4 pt-4 pb-3.5 sm:px-5">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn("text-[10px]", SEVERITY_BADGE_CLASS[action.severity])}
              >
                {action.severity}
              </Badge>
              <Badge
                variant="outline"
                className="gap-1 text-[10px] text-muted-foreground"
              >
                <CategoryIcon className="size-3" />
                {action.category}
              </Badge>
              <Badge
                variant="outline"
                className={cn("text-[10px]", STATUS_BADGE_CLASS[action.status])}
              >
                {STATUS_LABELS[action.status]}
              </Badge>
            </div>
            <DialogTitle className="mt-1 pr-8 text-lg leading-snug">
              {action.title}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Review the evidence and update the follow-up state for this
              operational action.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {action.detail}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/[0.07] text-[11px] text-amber-900 dark:text-amber-200"
            >
              Impact · {action.impactLabel}
            </Badge>
            {action.model ? (
              <Badge
                variant="outline"
                className="text-[10px] text-muted-foreground"
              >
                {action.model} · explainable baseline
              </Badge>
            ) : null}
          </div>

          {action.evidence.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Evidence from live state
              </p>
              <ul className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                {action.evidence.map((line, index) => (
                  <li key={index} className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-amber-800 dark:text-amber-300">
              Recommended next step
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-950 dark:text-amber-100">
              {action.recommendedAction}
            </p>
          </div>

          {action.status === "acknowledged" && action.acknowledgedBy ? (
            <div className="flex items-start gap-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3.5 py-2.5 text-xs text-sky-800 dark:text-sky-200">
              <Clock3Icon className="mt-0.5 size-3.5 shrink-0" />
              <p>
                Acknowledged by{" "}
                <span className="font-semibold">
                  {action.acknowledgedBy.name}
                </span>{" "}
                ({action.acknowledgedBy.roleLabel}) ·{" "}
                {formatActionTimestamp(action.acknowledgedAt)}
              </p>
            </div>
          ) : null}

          {action.status === "resolved" && action.resolvedBy ? (
            <div className="space-y-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-3 text-xs text-emerald-800 dark:text-emerald-200">
              <p className="flex items-start gap-2">
                <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Resolved by{" "}
                  <span className="font-semibold">
                    {action.resolvedBy.name}
                  </span>{" "}
                  ({action.resolvedBy.roleLabel}) ·{" "}
                  {formatActionTimestamp(action.resolvedAt)}
                </span>
              </p>
              {action.resolutionNote ? (
                <p className="border-l-2 border-emerald-500/40 pl-3 leading-relaxed text-emerald-900 dark:text-emerald-100">
                  “{action.resolutionNote}”
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-4 rounded-lg border border-border/70 bg-background/60 p-3.5 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Suggested owner
              </p>
              <p className="font-medium text-foreground">{action.ownerLabel}</p>
              <p className="text-muted-foreground">
                {action.suggestedRole === "ops_planner"
                  ? "Ops Planner"
                  : ROLE_LABELS[action.suggestedRole]}{" "}
                is usually accountable for this follow-up.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="action-assignee"
                className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
              >
                Assignee
              </Label>
              <Select
                value={assigneeValue}
                onValueChange={handleAssign}
                disabled={!canManage || isSyncing || action.status === "resolved"}
              >
                <SelectTrigger id="action-assignee" className="w-full">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {assignees.map((person) => (
                    <SelectItem key={person.id} value={person.id}>
                      {person.name} · {person.roleLabel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Unassigned keeps the suggested owner. Assigning records an audit
                entry; status changes only on acknowledgement or resolution.
              </p>
            </div>
          </div>

          {!canManage ? (
            <div className="flex items-start gap-2 rounded-lg border border-dashed px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
              <ShieldAlertIcon className="mt-0.5 size-3.5 shrink-0" />
              <p>
                Your role ({currentUser ? ROLE_LABELS[currentUser.role] : "guest"})
                cannot update {action.category.toLowerCase()} actions. Follow-up
                requires the {CATEGORY_ROLE_GUIDANCE[action.category]} role. You
                can still read the evidence and open the source workspace.
              </p>
            </div>
          ) : action.status !== "resolved" ? (
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="action-note">Resolution note</Label>
                <span className="text-[10.5px] text-muted-foreground">
                  {note.length}/500
                </span>
              </div>
              <Textarea
                id="action-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                rows={3}
                disabled={isSyncing}
                placeholder="What did you do, or why is this no longer a risk? Required to resolve."
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Required to resolve (at least 4 characters). Saved with your name
                in the audit trail.
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3.5 text-[11px] text-muted-foreground">
            <span>
              Derived from the live shift snapshot. Resolving records follow-up;
              it does not change KPIs or work orders.
            </span>
            <Link
              href={action.sourceHref}
              className="inline-flex items-center gap-1 font-medium text-amber-800 hover:underline dark:text-amber-300"
            >
              {action.sourceLabel}
              <ArrowUpRightIcon className="size-3" />
            </Link>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3 sm:px-5">
          <div className="text-[11px] text-muted-foreground">
            {!canManage
              ? `Read-only for your role — follow-up requires ${CATEGORY_ROLE_GUIDANCE[action.category]}.`
              : action.status === "open"
                ? "Needs acknowledgement or a resolution note."
                : action.status === "acknowledged"
                  ? "In progress — resolve with a note when complete."
                  : action.resolvedAt
                    ? `Closed ${formatActionTimestamp(action.resolvedAt)}`
                    : "Closed"}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSyncing}
            >
              Close
            </Button>
            {canManage && action.status === "open" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void submit("acknowledge")}
                disabled={isSyncing}
              >
                {busy === "acknowledge" ? (
                  <Loader2Icon className="animate-spin" />
                ) : (
                  <Clock3Icon />
                )}
                Acknowledge
              </Button>
            ) : null}
            {canManage && action.status !== "resolved" ? (
              <Button
                type="button"
                size="sm"
                variant={note.trim().length < 4 ? "outline" : "default"}
                onClick={() => void submit("resolve", { note: note.trim() })}
                disabled={isSyncing || note.trim().length < 4}
              >
                {busy === "resolve" ? (
                  <Loader2Icon className="animate-spin" />
                ) : (
                  <CheckCircle2Icon />
                )}
                Resolve with note
              </Button>
            ) : null}
            {canManage && action.status === "resolved" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void submit("reopen")}
                disabled={isSyncing}
              >
                {busy === "reopen" ? (
                  <Loader2Icon className="animate-spin" />
                ) : null}
                Reopen action
              </Button>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
