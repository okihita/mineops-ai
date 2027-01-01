"use client";

import { useState } from "react";
import {
  ArrowRightLeftIcon,
  CircleAlertIcon,
  Loader2Icon,
  Trash2Icon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import type {
  DispatchLane,
  DispatchTruck,
} from "@/lib/dispatch";
import { cn } from "@/lib/utils";

interface AssignmentDialogProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  mode: "assign" | "manage";
  truck: DispatchTruck;
  lanes: DispatchLane[];
  initialRoute?: string;
  shiftLabel: string;
  busy: boolean;
  error: string | null;
  onAssign: (truckUnitId: string, route: string) => Promise<void>;
  onUnassign: (truckUnitId: string) => Promise<void>;
}

function routeLabel(route: string): string {
  return route.replace("->", "→");
}

export function AssignmentDialog({
  open,
  onOpenChange,
  mode,
  truck,
  lanes,
  initialRoute,
  shiftLabel,
  busy,
  error,
  onAssign,
  onUnassign,
}: AssignmentDialogProps) {
  const currentRoute = truck.assignment?.route ?? "";
  const [route, setRoute] = useState(
    initialRoute ?? currentRoute ?? lanes[0]?.route ?? ""
  );
  const [confirmingUnassign, setConfirmingUnassign] = useState(false);

  const lane = lanes.find((item) => item.route === route) ?? null;
  const unchanged = mode === "manage" && currentRoute === route;
  const loaderWarning = lane?.loader?.status === "Maintenance Due";

  function handleOpenChange(next: boolean): void {
    if (busy) return;
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!route || busy || unchanged) return;
    await onAssign(truck.unitId, route);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ArrowRightLeftIcon className="size-4" />
                {mode === "assign"
                  ? `Assign truck ${truck.unitId}`
                  : `Manage truck ${truck.unitId}`}
              </DialogTitle>
              <DialogDescription>
                {mode === "assign"
                  ? "Place an available dump truck at the end of a dispatch lane queue. Planning changes require Ops Planner or Manager (port:update)."
                  : "Reassigning moves the truck to the end of the new lane queue and resets completed cycles. Unassigning returns it to the available pool. Planning changes require Ops Planner or Manager (port:update)."}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-heading text-sm font-semibold">
                  {truck.unitId}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    {truck.model}
                  </span>
                </p>
                <Badge variant="outline" className="text-[10px]">
                  {truck.rosterStatus}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {truck.trips} trips · {truck.payloadMT.toLocaleString("en-US")}{" "}
                MT logged · {truck.idleMinutes} min idle ·{" "}
                {truck.cycleMinutes > 0
                  ? `${truck.cycleMinutes} min avg cycle`
                  : "no cycle yet"}
              </p>
              {currentRoute ? (
                <p className="text-[11px] text-muted-foreground">
                  Currently on{" "}
                  <span className="font-medium text-foreground">
                    {routeLabel(currentRoute)}
                  </span>{" "}
                  · {truck.assignment?.status} ·{" "}
                  {truck.assignment?.cyclesCompleted}/
                  {truck.assignment?.targetCycles} cycles
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Available unassigned truck on {shiftLabel}.
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="dispatch-route">Dispatch lane</Label>
              <Select
                value={route}
                onValueChange={(value) => {
                  setRoute(value);
                  setConfirmingUnassign(false);
                }}
                disabled={busy}
              >
                <SelectTrigger id="dispatch-route" className="w-full">
                  <SelectValue placeholder="Choose a lane" />
                </SelectTrigger>
                <SelectContent>
                  {lanes.map((item) => (
                    <SelectItem key={item.route} value={item.route}>
                      {routeLabel(item.route)} · {item.activeTruckCount} active
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {lane ? (
              <div
                className={cn(
                  "space-y-1.5 rounded-lg border px-3.5 py-3 text-xs",
                  loaderWarning
                    ? "border-amber-500/35 bg-amber-500/[0.07] text-amber-900 dark:text-amber-200"
                    : "border-border/70 bg-muted/30 text-muted-foreground"
                )}
              >
                <p className="font-medium text-foreground">
                  {routeLabel(lane.route)} · {lane.activeTruckCount} active ·{" "}
                  {lane.assignedCount} assigned
                </p>
                <p>
                  {lane.loader
                    ? `${lane.loader.unitId} (${lane.loader.model}) · ${lane.loader.status} at ${lane.loadingBay}.`
                    : `No excavator on this roster maps to ${lane.loadingBay}; confirm loading coverage before release.`}
                </p>
                {mode === "manage" && currentRoute && route !== currentRoute ? (
                  <p className="text-amber-800 dark:text-amber-300">
                    Reassigning from {routeLabel(currentRoute)} resets{" "}
                    {truck.assignment?.cyclesCompleted ?? 0} completed cycles and
                    sets the truck status to Queued at the end of this lane.
                  </p>
                ) : null}
                {mode === "manage" && unchanged ? (
                  <p>
                    This truck is already assigned to this lane. Choose another
                    lane to reassign it.
                  </p>
                ) : null}
              </div>
            ) : null}

            {confirmingUnassign && mode === "manage" && currentRoute ? (
              <div
                role="alert"
                className="space-y-1 rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-3 text-xs text-red-800 dark:text-red-300"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <CircleAlertIcon className="size-3.5" />
                  Remove {truck.unitId} from {routeLabel(currentRoute)}?
                </p>
                <p className="opacity-90">
                  The truck returns to the available pool with{" "}
                  {truck.assignment?.cyclesCompleted ?? 0} completed cycles; it
                  can be reassigned later. Queue positions of remaining trucks
                  stay unchanged.
                </p>
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
              >
                {error}
              </p>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <DialogFooter>
              {confirmingUnassign && mode === "manage" ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmingUnassign(false)}
                    disabled={busy}
                  >
                    Keep on lane
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => void onUnassign(truck.unitId)}
                    disabled={busy}
                  >
                    {busy ? (
                      <>
                        <Loader2Icon className="animate-spin" />
                        Unassigning…
                      </>
                    ) : (
                      <>
                        <Trash2Icon />
                        Confirm unassign
                      </>
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                    disabled={busy}
                  >
                    Cancel
                  </Button>
                  {mode === "manage" && truck.assignment ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirmingUnassign(true)}
                      disabled={busy}
                      className="border-red-500/35 text-red-700 hover:bg-red-500/10 dark:text-red-300"
                    >
                      <Trash2Icon />
                      Unassign
                    </Button>
                  ) : null}
                  <Button
                    type="submit"
                    disabled={!route || busy || unchanged}
                    className={cn(
                      (!route || busy || unchanged) &&
                        "disabled:bg-muted disabled:text-muted-foreground disabled:opacity-80"
                    )}
                  >
                    {busy ? (
                      <>
                        <Loader2Icon className="animate-spin" />
                        Saving…
                      </>
                    ) : mode === "assign" ? (
                      <>
                        <ArrowRightLeftIcon />
                        Assign truck
                      </>
                    ) : (
                      <>
                        <ArrowRightLeftIcon />
                        Reassign truck
                      </>
                    )}
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
