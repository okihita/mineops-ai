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
import { compressImageFile } from "@/lib/image-compress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { NewFuelIssueInput } from "@/components/ops-provider";
import type { FleetUnit } from "@/lib/fleet-data";

type Errors = { unit?: string; litres?: string; receipt?: string };

export default function FuelIssueDialog({
  units,
  trigger,
  onCreate,
}: {
  units: FleetUnit[];
  trigger: ReactNode;
  onCreate: (input: NewFuelIssueInput) => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [litres, setLitres] = useState("300");
  const [note, setNote] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const selectedUnitId = units.some((unit) => unit.id === unitId)
    ? unitId
    : units[0]?.id ?? "";

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setUnitId(units[0]?.id ?? "");
      setLitres("300");
      setNote("");
      setReceiptFile(null);
      setReceiptInfo(null);
      setErrors({});
      setSubmitting(false);
    }
  }

  async function handleReceiptChange(file: File | null) {
    if (!file) {
      setReceiptFile(null);
      setReceiptInfo(null);
      return;
    }
    try {
      const result = await compressImageFile(file);
      setReceiptFile(result.file);
      setReceiptInfo(
        `${result.file.name} · ${Math.max(1, Math.round(result.compressedBytes / 1024))} KB`
      );
      setErrors((prev) => ({ ...prev, receipt: undefined }));
    } catch (error) {
      setReceiptFile(null);
      setReceiptInfo(null);
      setErrors((prev) => ({
        ...prev,
        receipt:
          error instanceof Error ? error.message : "Could not process receipt photo.",
      }));
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const nextErrors: Errors = {};
    if (!selectedUnitId) nextErrors.unit = "Select a unit.";
    const value = Number(litres);
    if (!litres.trim() || !Number.isFinite(value) || value <= 0) {
      nextErrors.litres = "Enter litres above 0 L.";
    } else if (value > 5000) {
      nextErrors.litres = "Fuel issue cannot exceed 5,000 L.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !selectedUnitId) {
      toast.error("Fuel issue not saved", {
        description: "Fix the highlighted fields and try again.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        unitId: selectedUnitId,
        litres: value,
        note: note.trim(),
        receiptFile,
      });
      toast.success("Fuel issue logged", {
        description: `${selectedUnitId} · ${value} L${receiptFile ? " · receipt attached" : ""}`,
      });
      setOpen(false);
    } catch (error) {
      toast.error("Fuel issue not saved", {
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
            <DialogTitle>Log fuel issue</DialogTitle>
            <DialogDescription>
              Record litres issued to a unit from the bowser or fuel station
              for the active shift.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="fuel-unit">Unit</Label>
            <Select value={selectedUnitId} onValueChange={setUnitId}>
              <SelectTrigger
                id="fuel-unit"
                className="w-full"
                aria-invalid={Boolean(errors.unit)}
              >
                <SelectValue placeholder="Select a unit" />
              </SelectTrigger>
              <SelectContent>
                {units.map((unit) => (
                  <SelectItem key={unit.id} value={unit.id}>
                    {unit.id} · {unit.model}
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
              <Label htmlFor="fuel-litres">Litres</Label>
              <Input
                id="fuel-litres"
                type="number"
                inputMode="decimal"
                min={0.1}
                max={5000}
                step={0.1}
                value={litres}
                onChange={(e) => setLitres(e.target.value)}
                aria-invalid={Boolean(errors.litres)}
              />
              {errors.litres ? (
                <p className="text-xs text-destructive">{errors.litres}</p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fuel-note">Note</Label>
              <Input
                id="fuel-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Bowser 02 · pit station"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="fuel-receipt">Receipt photo (optional)</Label>
            <Input
              id="fuel-receipt"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={(e) => void handleReceiptChange(e.target.files?.[0] ?? null)}
              aria-invalid={Boolean(errors.receipt)}
            />
            {receiptInfo ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                Receipt attached: {receiptInfo} (compressed on device)
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Flowmeter or receipt evidence, compressed on device before upload.
              </p>
            )}
            {errors.receipt ? (
              <p className="text-xs text-destructive">{errors.receipt}</p>
            ) : null}
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={submitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={units.length === 0 || submitting}>
              {submitting ? "Saving…" : "Save fuel issue"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
