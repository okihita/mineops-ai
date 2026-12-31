"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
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
import type { FleetUnit } from "@/lib/fleet-data";

type FieldErrors = {
  unit?: string;
  payload?: string;
  fuel?: string;
};

export default function LogTripDialog({
  units,
  onLogTrip,
}: {
  units: FleetUnit[];
  onLogTrip: (unitId: string, payloadMT: number, fuelLiters: number) => Promise<void> | void;
}) {
  const eligible = units.filter(
    (unit) => unit.type === "Dump Truck" && unit.status !== "Maintenance Due"
  );

  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [payload, setPayload] = useState("55");
  const [fuel, setFuel] = useState("32");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const selectedUnitId = eligible.some((unit) => unit.id === unitId)
    ? unitId
    : eligible[0]?.id ?? "";

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setUnitId(eligible[0]?.id ?? "");
      setPayload("55");
      setFuel("32");
      setErrors({});
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const nextErrors: FieldErrors = {};

    if (!selectedUnitId || eligible.length === 0) {
      nextErrors.unit = "Select a hauling-eligible dump truck.";
    }

    const mt = Number(payload);
    if (!payload.trim() || !Number.isFinite(mt) || mt <= 0) {
      nextErrors.payload = "Enter a payload above 0 MT.";
    } else if (mt > 150) {
      nextErrors.payload = "Payload cannot exceed 150 MT per trip.";
    }

    const litres = Number(fuel);
    if (!fuel.trim() || !Number.isFinite(litres) || litres <= 0) {
      nextErrors.fuel = "Enter fuel above 0 L.";
    } else if (litres > 2000) {
      nextErrors.fuel = "Fuel cannot exceed 2,000 L per trip.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Trip not saved", {
        description: "Fix the highlighted fields and try again.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await onLogTrip(selectedUnitId, mt, litres);
      toast.success("Hauling trip logged", {
        description: `${selectedUnitId} · ${mt} MT · ${litres} L`,
      });
      setOpen(false);
    } catch (error) {
      toast.error("Trip not saved", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <PlusIcon />
          Log trip
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Log hauling trip</DialogTitle>
            <DialogDescription>
              Record one completed dump truck trip for the active shift.
              Maintenance Due units stay in the workshop and are not listed.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="trip-unit">Dump truck</Label>
            <Select value={selectedUnitId} onValueChange={setUnitId}>
              <SelectTrigger
                id="trip-unit"
                className="w-full"
                aria-invalid={Boolean(errors.unit)}
              >
                <SelectValue placeholder="Select a dump truck" />
              </SelectTrigger>
              <SelectContent>
                {eligible.map((unit) => (
                  <SelectItem key={unit.id} value={unit.id}>
                    {unit.id} · {unit.route}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.unit ? (
              <p className="text-xs text-destructive">{errors.unit}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="trip-payload">Payload (MT)</Label>
              <Input
                id="trip-payload"
                type="number"
                inputMode="decimal"
                min={0.1}
                max={150}
                step={0.1}
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                aria-invalid={Boolean(errors.payload)}
              />
              {errors.payload ? (
                <p className="text-xs text-destructive">{errors.payload}</p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="trip-fuel">Fuel (L)</Label>
              <Input
                id="trip-fuel"
                type="number"
                inputMode="decimal"
                min={0.1}
                max={2000}
                step={0.1}
                value={fuel}
                onChange={(e) => setFuel(e.target.value)}
                aria-invalid={Boolean(errors.fuel)}
              />
              {errors.fuel ? (
                <p className="text-xs text-destructive">{errors.fuel}</p>
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={submitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={eligible.length === 0 || submitting}
            >
              {submitting ? "Saving…" : "Save trip"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
