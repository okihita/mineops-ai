"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CameraIcon,
  ClipboardCheckIcon,
  CloudUploadIcon,
  Loader2Icon,
  PlusIcon,
  SearchIcon,
  ShieldAlertIcon,
  Trash2Icon,
  WifiOffIcon,
  WrenchIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import FieldCheckDialog from "@/components/field-checks/field-check-dialog";
import QueuedCheckRow from "@/components/field-checks/queued-check-row";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { can } from "@/lib/rbac";
import { checkTypeFor } from "@/lib/field-check-templates";
import type { FieldCheckStatus } from "@/lib/ops-store";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";

const STATUS_BADGE: Record<FieldCheckStatus, string> = {
  Open:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Verified:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  Closed:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
}

export default function FieldChecksPage() {
  const {
    state,
    shift,
    units,
    createFieldCheck,
    updateFieldCheckStatus,
    queuedFieldChecks,
    syncingQueued,
    syncQueuedFieldChecks,
    discardQueuedFieldCheck,
  } = useOps();
  const online = useOnline();
  const { user } = useAuth();
  const canCreate = can(user?.role, "field_check:create");
  const canVerify = can(user?.role, "field_check:verify");
  const [discardTarget, setDiscardTarget] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const checks = state.fieldChecks;
  const filteredChecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return checks;
    return checks.filter((check) =>
      `${check.code} ${check.unitId} ${check.checkType} ${check.inspectorName} ${check.status} ${check.notes} ${check.workOrderId ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [checks, query]);
  const counts = useMemo(
    () => ({
      open: checks.filter((check) => check.status === "Open").length,
      verified: checks.filter((check) => check.status === "Verified").length,
      closed: checks.filter((check) => check.status === "Closed").length,
      failed: checks.reduce((acc, check) => acc + check.failedCount, 0),
    }),
    [checks]
  );

  async function handleStatus(id: string, status: "Verified" | "Closed") {
    try {
      await updateFieldCheckStatus(id, status);
      toast.success("Field check updated", {
        description: `Check marked ${status}.`,
      });
    } catch (error) {
      toast.error("Field check not updated", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Field Checks" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>
      <UrlFilterSync param="q" onApply={setQuery} />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Field checks (P2H)
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  Mobile-first · offline-ready
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Pre-start inspections by field supervisors · {shift.label} ·
                failed items require a note and photo. On poor signal, saved
                checks queue on this device and sync automatically.
              </p>
            </div>
            {canCreate ? (
              <FieldCheckDialog
                units={units}
                inspectorName={user?.name ?? "Demo inspector"}
                onCreate={createFieldCheck}
                trigger={
                  <Button>
                    <PlusIcon />
                    New field check
                  </Button>
                }
              />
            ) : null}
          </div>

          {queuedFieldChecks.length > 0 ? (
            <Card className="gap-0 border-amber-500/40 bg-amber-500/[0.04] py-0!">
              <CardHeader className="border-b border-amber-500/20 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      <WifiOffIcon className="size-4 text-amber-800 dark:text-amber-300" />
                      Queued offline field checks
                      <Badge
                        variant="outline"
                        className="border-amber-500/35 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
                      >
                        {queuedFieldChecks.length} waiting
                      </Badge>
                    </CardTitle>
                    <CardDescription>
                      Captured on this device without signal. Queued checks sync
                      automatically when the connection returns; evidence stays
                      on this device until synced.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={online ? "default" : "outline"}
                    onClick={() => void syncQueuedFieldChecks()}
                    disabled={syncingQueued || !online}
                  >
                    {syncingQueued ? (
                      <Loader2Icon className="animate-spin" />
                    ) : (
                      <CloudUploadIcon />
                    )}
                    {syncingQueued
                      ? "Syncing…"
                      : online
                        ? "Sync now"
                        : "Sync when online"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 py-3">
                {queuedFieldChecks.map((record) => {
                  const unit = units.find(
                    (candidate) => candidate.id === record.unitId
                  );
                  const checkType = unit
                    ? checkTypeFor(unit.type)
                    : "P2H pre-start check";
                  return (
                    <QueuedCheckRow
                      key={record.id}
                      record={record}
                      checkType={checkType}
                      shiftLabel={shift.label}
                      queuedAtLabel={formatDateTime(record.queuedAt)}
                      disabled={syncingQueued}
                      onDiscard={() => setDiscardTarget(record.id)}
                    />
                  );
                })}
              </CardContent>
            </Card>
          ) : null}

          <section
            aria-label="Field check summary"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Open checks
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-amber-800 dark:text-amber-300">
                  {counts.open}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Waiting for planner verification
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Verified
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                  {counts.verified}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Defect verified; repair or close-out pending
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Closed
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {counts.closed}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Re-checked and closed on the demo dataset
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Failed items logged
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {counts.failed}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Each carries a note + photo evidence
                </p>
              </CardContent>
            </Card>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full sm:max-w-sm">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search check code, unit, inspector, status or notes…"
                aria-label="Filter field checks"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {query.trim()
                ? `${filteredChecks.length} of ${checks.length} checks shown · newest first`
                : `Showing ${checks.length} field checks · newest first`}
            </p>
            {!canVerify ? (
              <p className="text-xs text-muted-foreground">
                Planner or Manager verifies and closes checks.
              </p>
            ) : null}
          </div>

          {checks.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <ClipboardCheckIcon className="size-6 text-muted-foreground" />
                <p className="text-sm font-medium">No field checks yet</p>
                <p className="text-xs text-muted-foreground">
                  Create the first P2H check for a unit on the active shift.
                </p>
              </CardContent>
            </Card>
          ) : filteredChecks.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <ClipboardCheckIcon className="size-6 text-muted-foreground" />
                <p className="text-sm font-medium">
                  No field checks match “{query.trim()}”
                </p>
                <p className="text-xs text-muted-foreground">
                  Try a check code like FC-1001, a unit ID or an inspector name.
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
              {filteredChecks.map((check) => {
                const failedItems = check.items.filter(
                  (item) => item.result === "fail"
                );
                return (
                  <Card key={check.id} className="gap-0 overflow-hidden py-0!">
                    <CardHeader className="border-b py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="font-mono text-sm">
                              {check.code}
                            </CardTitle>
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-medium",
                                STATUS_BADGE[check.status]
                              )}
                            >
                              {check.status}
                            </Badge>
                            <Badge variant="outline">
                              {check.shiftId === "day" ? "Day" : "Night"} shift
                            </Badge>
                            {check.failedCount > 0 ? (
                              <Badge
                                variant="outline"
                                className="border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
                              >
                                {check.failedCount} failed
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              >
                                All pass
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {check.unitId}
                            </span>
                            <span>{check.checkType}</span>
                            <span>
                              Inspector {check.inspectorName} ·{" "}
                              {formatDateTime(check.checkedAt)} WITA
                            </span>
                            {check.verifiedBy ? (
                              <span>
                                Verified by {check.verifiedBy}
                                {check.verifiedAt
                                  ? ` · ${formatDateTime(check.verifiedAt)}`
                                  : ""}
                              </span>
                            ) : null}
                          </div>
                          {check.notes ? (
                            <CardDescription className="pt-1 text-sm text-muted-foreground">
                              {check.notes}
                            </CardDescription>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {check.workOrderId ? (
                            <Button asChild variant="outline" size="sm">
                              <Link href="/maintenance">
                                <WrenchIcon />
                                {check.workOrderId}
                              </Link>
                            </Button>
                          ) : null}
                          {canVerify && check.status === "Open" ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                void handleStatus(check.id, "Verified")
                              }
                            >
                              Verify check
                            </Button>
                          ) : null}
                          {canVerify && check.status === "Verified" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void handleStatus(check.id, "Closed")
                              }
                            >
                              Close check
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 py-4">
                      {failedItems.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          All {check.items.length} checklist items passed.
                        </p>
                      ) : (
                        failedItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col gap-3 rounded-lg border border-red-500/25 bg-red-500/5 p-3 sm:flex-row sm:items-start"
                          >
                            {item.photoUrl ? (
                              <a
                                href={item.photoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="group relative block w-full shrink-0 overflow-hidden rounded-lg border bg-background sm:w-44"
                                aria-label={`Open evidence photo for ${item.label}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.photoUrl}
                                  alt={`Photo evidence — ${item.label} on ${check.unitId}`}
                                  className="h-36 w-full object-cover sm:h-28"
                                  loading="lazy"
                                />
                                <span className="absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded bg-black/65 px-1.5 py-1 text-[10px] font-medium text-white">
                                  <CameraIcon className="size-3" />
                                  Evidence
                                </span>
                              </a>
                            ) : (
                              <div className="flex h-28 w-full shrink-0 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground sm:w-44">
                                No photo
                              </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="flex items-start gap-1.5 text-sm font-medium">
                                <ShieldAlertIcon className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
                                {item.label}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {item.note || "No note supplied."}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                Photo opens in a new tab for verification
                                evidence. P2H record {check.code} ·{" "}
                                {check.unitId}.
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                      {check.status !== "Closed" && check.failedCount > 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {check.status === "Open"
                            ? "Pending planner verification — failed items can be cross-checked against the linked work order."
                            : "Verified — close the check once the defect is rectified and re-checked."}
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

      <Dialog
        open={discardTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDiscardTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard queued field check?</DialogTitle>
            <DialogDescription>
              This removes the unsynced P2H check and its photo evidence from
              this device. It was never written to the operations database and
              cannot be recovered.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Keep check
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const target = discardTarget;
                if (!target) return;
                setDiscardTarget(null);
                void discardQueuedFieldCheck(target).then(() => {
                  toast.success("Queued field check discarded", {
                    description:
                      "Removed from this device only; no server record existed.",
                  });
                });
              }}
            >
              <Trash2Icon />
              Discard check
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
