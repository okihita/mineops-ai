"use client";

import { useState } from "react";
import { Loader2Icon, ScaleIcon } from "lucide-react";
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
import {
  ADJUSTMENT_REASONS,
  validateStockpileAdjustment,
  type AdjustmentReason,
} from "@/lib/stockpile";
import { cn } from "@/lib/utils";

interface AdjustmentDialogProps {
  currentStockpileMT: number;
  canAdjust: boolean;
  onUpdated: () => Promise<void>;
}

export function AdjustmentDialog({
  currentStockpileMT,
  canAdjust,
  onUpdated,
}: AdjustmentDialogProps) {
  const [open, setOpen] = useState(false);
  const [deltaText, setDeltaText] = useState("");
  const [reason, setReason] = useState<AdjustmentReason>(
    ADJUSTMENT_REASONS[0]
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const parsedDelta = deltaText.trim() === "" ? NaN : Number(deltaText);
  const validation = validateStockpileAdjustment({
    deltaMT: parsedDelta,
    note,
    stockpileMT: currentStockpileMT,
  });
  const deltaCheck = validateStockpileAdjustment({
    deltaMT: parsedDelta,
    note: "preview",
    stockpileMT: currentStockpileMT,
  });
  const showError = deltaText.trim() !== "" || note.trim().length > 0;

  function resetForm(): void {
    setDeltaText("");
    setNote("");
    setReason(ADJUSTMENT_REASONS[0]);
  }

  function handleOpenChange(next: boolean): void {
    if (busy) return;
    if (!next) resetForm();
    setOpen(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validation.ok || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/stockpile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deltaMT: validation.deltaMT,
          reason,
          note: validation.note,
        }),
      });
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        let message = "Stockpile adjustment could not be recorded.";
        try {
          const body = (await response.json()) as { error?: string };
          if (body.error) message = body.error;
        } catch {
          // Non-JSON error body; keep generic message.
        }
        throw new Error(message);
      }
      await onUpdated();
      toast.success("Stockpile adjusted", {
        description: `${validation.deltaMT > 0 ? "+" : ""}${validation.deltaMT.toLocaleString("en-US")} MT → ${validation.nextStockpileMT.toLocaleString("en-US")} MT on hand · recorded in audit log.`,
      });
      resetForm();
      setOpen(false);
    } catch (error) {
      toast.error("Adjustment not recorded", {
        description:
          error instanceof Error
            ? error.message
            : "Stockpile adjustment could not be recorded.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          disabled={!canAdjust}
          title={
            canAdjust
              ? "Post a surveyed stockpile adjustment"
              : "Requires Ops Planner or Manager (port:update)"
          }
        >
          <ScaleIcon />
          Record adjustment
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                Record stockpile adjustment
              </DialogTitle>
              <DialogDescription>
                Post a signed correction to the jetty stockpile. The ledger
                movement and port stockpile balance update in one transaction and
                every change is written to the audit log.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">Current stockpile</span>
              <span className="font-heading text-base font-semibold tabular-nums">
                {currentStockpileMT.toLocaleString("en-US")} MT
              </span>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="stockpile-delta">Adjustment (MT)</Label>
              <Input
                id="stockpile-delta"
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="e.g. 120 or -80"
                value={deltaText}
                onChange={(event) => setDeltaText(event.target.value)}
                disabled={busy}
                autoComplete="off"
              />
              <p className="text-[11px] text-muted-foreground">
                Positive adds stock; negative removes. Max ±5,000 MT, up to two
                decimals.
              </p>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="stockpile-reason">Reason</Label>
              <Select
                value={reason}
                onValueChange={(value) =>
                  setReason(value as AdjustmentReason)
                }
                disabled={busy}
              >
                <SelectTrigger id="stockpile-reason" className="w-full">
                  <SelectValue placeholder="Choose a reason" />
                </SelectTrigger>
                <SelectContent>
                  {ADJUSTMENT_REASONS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="stockpile-note">Reason note</Label>
                <span className="text-[10.5px] text-muted-foreground">
                  {note.length}/500
                </span>
              </div>
              <Textarea
                id="stockpile-note"
                rows={3}
                maxLength={500}
                placeholder="What changed, who measured it and what evidence supports the adjustment?"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={busy}
              />
              <p className="text-[11px] text-muted-foreground">
                Required (at least 4 characters). Saved with your name in the
                audit log.
              </p>
            </div>

            {deltaCheck.ok ? (
              <div
                className={cn(
                  "rounded-lg border px-3.5 py-3 text-xs",
                  deltaCheck.deltaMT > 0
                    ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-900 dark:text-emerald-200"
                    : "border-amber-500/35 bg-amber-500/[0.07] text-amber-900 dark:text-amber-200"
                )}
              >
                <p className="font-semibold">
                  New balance:{" "}
                  {deltaCheck.nextStockpileMT.toLocaleString("en-US")} MT
                </p>
                <p className="mt-1 opacity-90">
                  {currentStockpileMT.toLocaleString("en-US")}{" "}
                  {deltaCheck.deltaMT > 0 ? "+" : "−"}{" "}
                  {Math.abs(deltaCheck.deltaMT).toLocaleString("en-US")} MT ·{" "}
                  {reason}
                </p>
              </div>
            ) : showError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
              >
                {deltaCheck.error}
              </p>
            ) : null}
            {deltaCheck.ok && !validation.ok && showError ? (
              <p
                role="alert"
                className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
              >
                {validation.error}
              </p>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={!validation.ok || busy}>
                {busy ? (
                  <>
                    <Loader2Icon className="animate-spin" />
                    Recording…
                  </>
                ) : (
                  <>
                    <ScaleIcon />
                    Record adjustment
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
