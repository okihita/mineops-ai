"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { NewWorkOrderInput } from "@/components/ops-provider";
import type { FleetUnit, MaintenanceOrder } from "@/lib/fleet-data";

const PRIORITIES: MaintenanceOrder["priority"][] = [
  "Critical",
  "High",
  "Routine",
];

type Errors = { unit?: string; issue?: string };

export default function WorkOrderDialog({
  units,
  trigger,
  defaultUnitId,
  defaultIssue,
  onCreate,
}: {
  units: FleetUnit[];
  trigger: ReactNode;
  defaultUnitId?: string;
  defaultIssue?: string;
  onCreate: (input: NewWorkOrderInput) => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [priority, setPriority] =
    useState<MaintenanceOrder["priority"]>("High");
  const [issue, setIssue] = useState("");
  const [assignedTo, setAssignedTo] = useState("Workshop Team A");
  const [errors, setErrors] = useState<Errors>({});

  const selectedUnitId = units.some((unit) => unit.id === unitId)
    ? unitId
    : defaultUnitId && units.some((unit) => unit.id === defaultUnitId)
      ? defaultUnitId
      : units[0]?.id ?? "";

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setUnitId(defaultUnitId ?? units[0]?.id ?? "");
      setPriority("High");
      setIssue(defaultIssue ?? "");
      setAssignedTo("Workshop Team A");
      setErrors({});
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const nextErrors: Errors = {};
    if (!selectedUnitId) nextErrors.unit = "Select a unit.";
    if (issue.trim().length < 5) {
      nextErrors.issue = "Describe the issue in at least 5 characters.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !selectedUnitId) {
      toast.error("Work order not created", {
        description: "Fix the highlighted fields and try again.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        unitId: selectedUnitId,
        priority,
        issue: issue.trim(),
        assignedTo: assignedTo.trim() || "Workshop team",
      });
      toast.success("Work order created", {
        description: `${selectedUnitId} · ${priority} · ${issue.trim().slice(0, 48)}`,
      });
      setOpen(false);
    } catch (error) {
      toast.error("Work order not created", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New work order</DialogTitle>
            <DialogDescription>
              Create a maintenance order for a unit in the active shift. It
              starts as Open and is assigned to the workshop.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="wo-unit">Unit</Label>
              <Select value={selectedUnitId} onValueChange={setUnitId}>
                <SelectTrigger
                  id="wo-unit"
                  className="w-full"
                  aria-invalid={Boolean(errors.unit)}
                >
                  <SelectValue placeholder="Select a unit" />
                </SelectTrigger>
                <SelectContent>
                  {units.map((unit) => (
                    <SelectItem key={unit.id} value={unit.id}>
                      {unit.id} · {unit.type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.unit ? (
                <p className="text-xs text-destructive">{errors.unit}</p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="wo-priority">Priority</Label>
              <Select
                value={priority}
                onValueChange={(value) =>
                  setPriority(value as MaintenanceOrder["priority"])
                }
              >
                <SelectTrigger id="wo-priority" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="wo-issue">Issue</Label>
            <Textarea
              id="wo-issue"
              rows={3}
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
              placeholder="Describe the symptom, location and any observed data"
              aria-invalid={Boolean(errors.issue)}
            />
            {errors.issue ? (
              <p className="text-xs text-destructive">{errors.issue}</p>
            ) : null}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="wo-assignee">Assigned to</Label>
            <Input
              id="wo-assignee"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="Workshop Team A"
            />
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={submitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={units.length === 0 || submitting}
            >
              {submitting ? "Creating…" : "Create work order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
