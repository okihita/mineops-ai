"use client";

import { useState } from "react";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  FlaskConicalIcon,
  Loader2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
  COAL_SPEC,
  QUALITY_INPUT_LIMITS,
  QUALITY_SAMPLE_SOURCES,
  assessCoalQuality,
  validateQualitySampleInput,
  type QualitySample,
  type QualitySampleSource,
} from "@/lib/stockpile";
import { normalizeWeighbridgeTimestamp } from "@/lib/weighbridge";
import { cn } from "@/lib/utils";

interface SampleDialogProps {
  canRecord: boolean;
  onUpdated: () => Promise<void>;
}

function nowWitaInput(): string {
  const shifted = new Date(Date.now() + 8 * 3_600_000);
  const iso = shifted.toISOString();
  return `${iso.slice(0, 10)}T${iso.slice(11, 16)}`;
}

function parseNumber(text: string): number {
  const trimmed = text.trim();
  if (trimmed === "") return Number.NaN;
  return Number(trimmed);
}

export function SampleDialog({ canRecord, onUpdated }: SampleDialogProps) {
  const [open, setOpen] = useState(false);
  const [sampledText, setSampledText] = useState(nowWitaInput());
  const [source, setSource] = useState<QualitySampleSource>("Stockpile");
  const [reference, setReference] = useState("");
  const [garText, setGarText] = useState("");
  const [moistureText, setMoistureText] = useState("");
  const [ashText, setAshText] = useState("");
  const [sulphurText, setSulphurText] = useState("");
  const [notes, setNotes] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const garKcal = parseNumber(garText);
  const moisturePct = parseNumber(moistureText);
  const ashPct = parseNumber(ashText);
  const sulphurPct = parseNumber(sulphurText);
  const normalizedTime = normalizeWeighbridgeTimestamp(sampledText) ?? "";
  const validation = validateQualitySampleInput({
    sampledAt: normalizedTime,
    sampleSource: source,
    reference,
    garKcal,
    moisturePct,
    ashPct,
    sulphurPct,
    notes,
  });

  const numbersReady =
    Number.isFinite(garKcal) &&
    Number.isFinite(moisturePct) &&
    Number.isFinite(ashPct) &&
    Number.isFinite(sulphurPct);
  const previewSample: QualitySample | null =
    numbersReady && normalizedTime
      ? {
          id: "preview",
          sampledAt: normalizedTime,
          sampleSource: source,
          reference: reference.trim() || "Preview",
          garKcal,
          moisturePct,
          ashPct,
          sulphurPct,
          notes: notes.trim(),
        }
      : null;
  const preview = previewSample ? assessCoalQuality(previewSample) : null;
  const dirty =
    reference.trim().length > 0 ||
    garText.trim().length > 0 ||
    moistureText.trim().length > 0 ||
    ashText.trim().length > 0 ||
    sulphurText.trim().length > 0 ||
    notes.trim().length > 0;
  const showValidation = touched || dirty;
  const validationError = validation.ok ? null : validation.error;

  function resetForm(): void {
    setSampledText(nowWitaInput());
    setSource("Stockpile");
    setReference("");
    setGarText("");
    setMoistureText("");
    setAshText("");
    setSulphurText("");
    setNotes("");
    setTouched(false);
    setServerError(null);
  }

  function handleOpenChange(next: boolean): void {
    if (busy) return;
    if (next) {
      resetForm();
    }
    setOpen(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (!validation.ok || busy) return;
    const sample = validation.sample;
    setBusy(true);
    setServerError(null);
    try {
      const response = await fetch("/api/stockpile/samples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sampledAt: sample.sampledAt,
          sampleSource: sample.sampleSource,
          reference: sample.reference,
          garKcal: sample.garKcal,
          moisturePct: sample.moisturePct,
          ashPct: sample.ashPct,
          sulphurPct: sample.sulphurPct,
          notes: sample.notes,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        sample?: { reference?: string };
        spec?: { allPass?: boolean; passed?: number; total?: number };
      };
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        const message =
          body.error ?? "Coal quality sample could not be recorded.";
        setServerError(message);
        throw new Error(message);
      }
      await onUpdated();
      const passed = body.spec?.passed ?? 0;
      const total = body.spec?.total ?? 4;
      toast.success("Coal quality sample recorded", {
        description: `${body.sample?.reference ?? sample.reference} · ${
          body.spec?.allPass
            ? `meets ${passed}/${total} illustrative export specs`
            : `${passed}/${total} specs passed — review blending`
        } · audit logged.`,
      });
      resetForm();
      setOpen(false);
    } catch (error) {
      toast.error("Sample not recorded", {
        description:
          error instanceof Error
            ? error.message
            : "Coal quality sample could not be recorded.",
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
          disabled={!canRecord}
          title={
            canRecord
              ? "Record a manual coal quality sample"
              : "Requires Ops Planner or Manager (port:update)"
          }
        >
          <FlaskConicalIcon />
          Record sample
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FlaskConicalIcon className="size-4" />
                Record coal quality sample
              </DialogTitle>
              <DialogDescription>
                Capture a composite or barge sample against illustrative export
                specs. It is written to the audit log in one transaction and
                does not change the stockpile balance.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="grid gap-1.5">
              <Label htmlFor="sample-reference">Sample reference</Label>
              <Input
                id="sample-reference"
                placeholder="e.g. STK-011 or BGE-3007"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={QUALITY_INPUT_LIMITS.referenceMax}
                disabled={busy}
                autoComplete="off"
              />
              <p className="text-[11px] text-muted-foreground">
                2–{QUALITY_INPUT_LIMITS.referenceMax} characters · stockpile,
                ROM or barge load
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="sample-sampled-at">Sampled at (WITA)</Label>
                <Input
                  id="sample-sampled-at"
                  type="datetime-local"
                  value={sampledText}
                  onChange={(event) => setSampledText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  Site clock: WITA (UTC+8)
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sample-source">Source</Label>
                <Select
                  value={source}
                  onValueChange={(value) =>
                    setSource(value as QualitySampleSource)
                  }
                  disabled={busy}
                >
                  <SelectTrigger id="sample-source" className="w-full">
                    <SelectValue placeholder="Choose a source" />
                  </SelectTrigger>
                  <SelectContent>
                    {QUALITY_SAMPLE_SOURCES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="sample-gar">GAR (kcal/kg)</Label>
                <Input
                  id="sample-gar"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min={QUALITY_INPUT_LIMITS.garMin}
                  max={QUALITY_INPUT_LIMITS.garMax}
                  placeholder="e.g. 4280"
                  value={garText}
                  onChange={(event) => setGarText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  Whole number · {QUALITY_INPUT_LIMITS.garMin.toLocaleString("en-US")}–
                  {QUALITY_INPUT_LIMITS.garMax.toLocaleString("en-US")} kcal/kg
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sample-moisture">Total moisture (%)</Label>
                <Input
                  id="sample-moisture"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 27.4"
                  value={moistureText}
                  onChange={(event) => setMoistureText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {QUALITY_INPUT_LIMITS.moistureMin}–{QUALITY_INPUT_LIMITS.moistureMax}% ·
                  up to two decimals
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sample-ash">Ash (%)</Label>
                <Input
                  id="sample-ash"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 5.1"
                  value={ashText}
                  onChange={(event) => setAshText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {QUALITY_INPUT_LIMITS.ashMin}–{QUALITY_INPUT_LIMITS.ashMax}% · up
                  to two decimals
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sample-sulphur">Total sulphur (%)</Label>
                <Input
                  id="sample-sulphur"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 0.74"
                  value={sulphurText}
                  onChange={(event) => setSulphurText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {QUALITY_INPUT_LIMITS.sulphurMin}–{QUALITY_INPUT_LIMITS.sulphurMax}% ·
                  up to two decimals
                </p>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="sample-notes">Remarks (optional)</Label>
              <Textarea
                id="sample-notes"
                rows={2}
                placeholder="e.g. Jetty composite after blending; slight moisture rise after rain."
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={QUALITY_INPUT_LIMITS.notesMax}
                disabled={busy}
                className="min-h-[64px] text-xs leading-relaxed"
              />
              <p className="text-right text-[10.5px] text-muted-foreground tabular-nums">
                {notes.trim().length}/{QUALITY_INPUT_LIMITS.notesMax}
              </p>
            </div>

            <div
              className={cn(
                "space-y-2.5 rounded-lg border px-3.5 py-3",
                preview
                  ? preview.allPass
                    ? "border-emerald-500/30 bg-emerald-500/[0.05]"
                    : "border-red-500/30 bg-red-500/[0.05]"
                  : "border-border/70 bg-muted/25"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Spec check preview</p>
                {preview ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px]",
                      preview.allPass
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                    )}
                  >
                    {preview.passed}/{preview.total} pass
                  </Badge>
                ) : null}
              </div>
              {preview ? (
                <>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {preview.results.map((result) => (
                      <div
                        key={result.key}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/70 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="min-w-0">
                          <span className="font-medium">{result.label}</span>
                          <span className="ml-1 text-muted-foreground">
                            {result.direction === "min" ? "≥" : "≤"}{" "}
                            {result.key === "gar"
                              ? result.threshold.toLocaleString("en-US")
                              : result.threshold}
                            {result.key === "gar" ? "" : "%"}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="font-semibold tabular-nums">
                            {result.key === "gar"
                              ? result.actual.toLocaleString("en-US")
                              : `${result.actual}%`}
                          </span>
                          {result.pass ? (
                            <CheckCircle2Icon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <CircleAlertIcon className="size-3.5 text-red-600 dark:text-red-400" />
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p
                    className={cn(
                      "text-[11px] leading-relaxed",
                      preview.allPass
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-700 dark:text-red-300"
                    )}
                  >
                    {preview.allPass
                      ? `Meets all four illustrative export specs (GAR ≥ ${COAL_SPEC.garMin.toLocaleString("en-US")}, TM ≤ ${COAL_SPEC.moistureMax}%, Ash ≤ ${COAL_SPEC.ashMax}%, Sulphur ≤ ${COAL_SPEC.sulphurMax}%).`
                      : "Breaches at least one illustrative export spec; the sample will be stored and flagged in the trend."}
                  </p>
                </>
              ) : (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Enter GAR, moisture, ash and sulphur to preview the sample
                  against the illustrative export thresholds before saving.
                </p>
              )}
            </div>

            {showValidation && validationError ? (
              <p
                role="alert"
                className="rounded-lg border border-amber-500/35 bg-amber-500/[0.07] px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200"
              >
                {validationError}
              </p>
            ) : null}
            {serverError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-[11px] text-red-800 dark:text-red-300"
              >
                {serverError}
              </p>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={busy || !validation.ok}>
                {busy ? (
                  <>
                    <Loader2Icon className="animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <FlaskConicalIcon />
                    Save sample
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
