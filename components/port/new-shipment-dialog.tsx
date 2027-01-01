"use client";

import { useState } from "react";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  Loader2Icon,
  PlusIcon,
  ShipIcon,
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
import { assessCoalQuality, type QualitySample } from "@/lib/stockpile";
import {
  SHIPMENT_DESTINATIONS,
  SHIPMENT_INPUT_LIMITS,
  SHIPMENT_JETTIES,
  buildNewShipment,
  nextShipmentId,
  type ShipmentDestination,
  type ShipmentJetty,
} from "@/lib/shipment";
import type { BargeShipment } from "@/lib/ops-store";
import { cn } from "@/lib/utils";

interface NewShipmentDialogProps {
  canCreate: boolean;
  existingShipments: BargeShipment[];
  onCreated: () => Promise<void>;
}

const DEFAULT_END_OFFSET_DAYS = 3;

function witaToday(): string {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function parseNumber(text: string): number {
  const trimmed = text.trim();
  if (trimmed === "") return Number.NaN;
  return Number(trimmed);
}

function formatDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function NewShipmentDialog({
  canCreate,
  existingShipments,
  onCreated,
}: NewShipmentDialogProps) {
  const [open, setOpen] = useState(false);
  const [bargeName, setBargeName] = useState("");
  const [tugName, setTugName] = useState("");
  const [jetty, setJetty] = useState<ShipmentJetty>(SHIPMENT_JETTIES[0]);
  const [destination, setDestination] = useState<ShipmentDestination>(
    SHIPMENT_DESTINATIONS[0]
  );
  const [coalText, setCoalText] = useState("");
  const [garText, setGarText] = useState("");
  const [moistureText, setMoistureText] = useState("");
  const [ashText, setAshText] = useState("");
  const [sulphurText, setSulphurText] = useState("");
  const [startText, setStartText] = useState(witaToday());
  const [endText, setEndText] = useState(
    addDays(witaToday(), DEFAULT_END_OFFSET_DAYS)
  );
  const [remarks, setRemarks] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const existingIds = existingShipments.map((shipment) => shipment.id);
  const activeNames = existingShipments
    .filter((shipment) => shipment.status !== "Transshipped")
    .map((shipment) => shipment.bargeName);
  const previewId = nextShipmentId(existingIds);

  const coalMT = parseNumber(coalText);
  const qualityGAR = parseNumber(garText);
  const moisturePct = parseNumber(moistureText);
  const ashPct = parseNumber(ashText);
  const sulphurPct = parseNumber(sulphurText);
  const validation = buildNewShipment(
    {
      bargeName,
      tugName,
      jetty,
      destination,
      coalMT,
      qualityGAR,
      ashPct,
      moisturePct,
      sulphurPct,
      laycanStart: startText,
      laycanEnd: endText,
      remarks,
    },
    existingIds,
    activeNames
  );

  const qualityNumbersReady =
    Number.isFinite(qualityGAR) &&
    Number.isFinite(moisturePct) &&
    Number.isFinite(ashPct) &&
    Number.isFinite(sulphurPct);
  const specSample: QualitySample | null = qualityNumbersReady
    ? {
        id: "preview",
        sampledAt: new Date().toISOString(),
        sampleSource: "Barge loading",
        reference: "Barge preview",
        garKcal: qualityGAR,
        moisturePct,
        ashPct,
        sulphurPct,
        notes: "",
      }
    : null;
  const spec = specSample ? assessCoalQuality(specSample) : null;
  const failedSpecs = spec
    ? spec.results.filter((result) => !result.pass).map((result) => result.label)
    : [];

  const dirty =
    bargeName.trim().length > 0 ||
    tugName.trim().length > 0 ||
    coalText.trim().length > 0 ||
    garText.trim().length > 0 ||
    moistureText.trim().length > 0 ||
    ashText.trim().length > 0 ||
    sulphurText.trim().length > 0 ||
    remarks.trim().length > 0;
  const showValidation = touched || dirty;
  const validationError = validation.ok ? null : validation.error;

  function resetForm(): void {
    const today = witaToday();
    setBargeName("");
    setTugName("");
    setJetty(SHIPMENT_JETTIES[0]);
    setDestination(SHIPMENT_DESTINATIONS[0]);
    setCoalText("");
    setGarText("");
    setMoistureText("");
    setAshText("");
    setSulphurText("");
    setStartText(today);
    setEndText(addDays(today, DEFAULT_END_OFFSET_DAYS));
    setRemarks("");
    setTouched(false);
    setServerError(null);
  }

  function handleOpenChange(next: boolean): void {
    if (busy) return;
    if (next) resetForm();
    setOpen(next);
  }

  function handleStartChange(next: string): void {
    setStartText(next);
    if (endText < next || next === "") {
      setEndText(addDays(next, DEFAULT_END_OFFSET_DAYS));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (!validation.ok || busy) return;
    const plan = validation.shipment;
    setBusy(true);
    setServerError(null);
    try {
      const response = await fetch("/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bargeName: plan.bargeName,
          tugName: plan.tugName,
          jetty: plan.jetty,
          destination: plan.destination,
          coalMT: plan.coalMT,
          qualityGAR: plan.qualityGAR,
          moisturePct: plan.moisturePct,
          ashPct: plan.ashPct,
          sulphurPct: plan.sulphurPct,
          laycanStart: plan.laycanStart,
          laycanEnd: plan.laycanEnd,
          remarks: plan.remarks,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        shipment?: { id?: string; bargeName?: string; coalMT?: number };
      };
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        const message = body.error ?? "Barge shipment could not be created.";
        setServerError(message);
        throw new Error(message);
      }
      const created = body.shipment;
      await onCreated();
      toast.success("Barge ship created", {
        description: `${created?.id ?? plan.id} · ${created?.bargeName ?? plan.bargeName} · Loading · ${(created?.coalMT ?? plan.coalMT).toLocaleString("en-US")} MT · audit logged.`,
      });
      resetForm();
      setOpen(false);
    } catch (error) {
      toast.error("Barge not created", {
        description:
          error instanceof Error
            ? error.message
            : "Barge shipment could not be created.",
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
          disabled={!canCreate}
          title={
            canCreate
              ? "Add a manual barge laycan"
              : "Requires Ops Planner or Manager (port:update)"
          }
          className="gap-1.5"
        >
          <PlusIcon className="size-3.5" />
          Add barge
        </Button>
      </DialogTrigger>
      <DialogContent className="top-[6vh] flex max-h-[92svh] w-[calc(100%-1rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShipIcon className="size-4" />
                Add barge shipment
              </DialogTitle>
              <DialogDescription>
                Register a manual barge laycan. New barges start in{" "}
                <span className="font-medium text-foreground">Loading</span>{" "}
                with $0 demurrage, then advance one-way through Sailed → At
                anchorage → Transshipped. No live barge or tug feed is
                connected; entries are Planner/Manager demo evidence.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pt-4 pb-6 sm:px-5">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-[11px] text-muted-foreground">
              <Badge
                variant="outline"
                className="border-sky-500/30 bg-sky-500/10 font-mono text-[10px] text-sky-700 dark:text-sky-300"
              >
                {previewId}
              </Badge>
              <span>
                Next ID &amp; status <strong>Loading</strong> · demurrage $0 ·
                laycan {formatDate(startText || witaToday())} →{" "}
                {formatDate(endText || witaToday())}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-barge-name">Barge name</Label>
                <Input
                  id="shipment-barge-name"
                  placeholder="e.g. BG Anjungan 12"
                  value={bargeName}
                  onChange={(event) => setBargeName(event.target.value)}
                  maxLength={SHIPMENT_INPUT_LIMITS.nameMax}
                  disabled={busy}
                  autoComplete="off"
                />
                <p className="text-[11px] text-muted-foreground">
                  Active barge names must be unique
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-tug-name">Tug name</Label>
                <Input
                  id="shipment-tug-name"
                  placeholder="e.g. TB Sejahtera 17"
                  value={tugName}
                  onChange={(event) => setTugName(event.target.value)}
                  maxLength={SHIPMENT_INPUT_LIMITS.nameMax}
                  disabled={busy}
                  autoComplete="off"
                />
                <p className="text-[11px] text-muted-foreground">
                  2–60 characters
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-jetty">Jetty</Label>
                <Select
                  value={jetty}
                  onValueChange={(value) => setJetty(value as ShipmentJetty)}
                  disabled={busy}
                >
                  <SelectTrigger id="shipment-jetty" className="w-full">
                    <SelectValue placeholder="Choose a jetty" />
                  </SelectTrigger>
                  <SelectContent>
                    {SHIPMENT_JETTIES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-destination">Destination</Label>
                <Select
                  value={destination}
                  onValueChange={(value) =>
                    setDestination(value as ShipmentDestination)
                  }
                  disabled={busy}
                >
                  <SelectTrigger id="shipment-destination" className="w-full">
                    <SelectValue placeholder="Choose an anchorage" />
                  </SelectTrigger>
                  <SelectContent>
                    {SHIPMENT_DESTINATIONS.map((item) => (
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
                <Label htmlFor="shipment-coal">Coal volume (MT)</Label>
                <Input
                  id="shipment-coal"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={SHIPMENT_INPUT_LIMITS.coalMin}
                  max={SHIPMENT_INPUT_LIMITS.coalMax}
                  placeholder="e.g. 8000"
                  value={coalText}
                  onChange={(event) => setCoalText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {SHIPMENT_INPUT_LIMITS.coalMin.toLocaleString("en-US")}–
                  {SHIPMENT_INPUT_LIMITS.coalMax.toLocaleString("en-US")} MT ·
                  up to two decimals
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-gar">GAR (kcal/kg)</Label>
                <Input
                  id="shipment-gar"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min={SHIPMENT_INPUT_LIMITS.garMin}
                  max={SHIPMENT_INPUT_LIMITS.garMax}
                  placeholder="e.g. 4200"
                  value={garText}
                  onChange={(event) => setGarText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  Whole number · {SHIPMENT_INPUT_LIMITS.garMin.toLocaleString("en-US")}–
                  {SHIPMENT_INPUT_LIMITS.garMax.toLocaleString("en-US")} kcal/kg
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-moisture">Moisture (%)</Label>
                <Input
                  id="shipment-moisture"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 28.5"
                  value={moistureText}
                  onChange={(event) => setMoistureText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {SHIPMENT_INPUT_LIMITS.moistureMin}–
                  {SHIPMENT_INPUT_LIMITS.moistureMax}%
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-ash">Ash (%)</Label>
                <Input
                  id="shipment-ash"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 5.2"
                  value={ashText}
                  onChange={(event) => setAshText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {SHIPMENT_INPUT_LIMITS.ashMin}–{SHIPMENT_INPUT_LIMITS.ashMax}%
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-sulphur">Sulphur (%)</Label>
                <Input
                  id="shipment-sulphur"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 0.74"
                  value={sulphurText}
                  onChange={(event) => setSulphurText(event.target.value)}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  {SHIPMENT_INPUT_LIMITS.sulphurMin}–
                  {SHIPMENT_INPUT_LIMITS.sulphurMax}%
                </p>
              </div>
            </div>

            {spec ? (
              <div
                className={cn(
                  "flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-relaxed",
                  spec.allPass
                    ? "border-emerald-500/30 bg-emerald-500/[0.05] text-emerald-800 dark:text-emerald-300"
                    : "border-red-500/30 bg-red-500/[0.05] text-red-800 dark:text-red-300"
                )}
              >
                {spec.allPass ? (
                  <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0" />
                ) : (
                  <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
                )}
                <p>
                  Illustrative export spec preview: {spec.passed}/{spec.total}{" "}
                  pass
                  {spec.allPass
                    ? " — quality meets all four demo thresholds for this barge."
                    : ` — breach${failedSpecs.length === 1 ? "" : "es"} on ${failedSpecs.join(", ")}; record the cargo as-is and flag blending before barge loading.`}
                </p>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-laycan-start">Laycan start</Label>
                <Input
                  id="shipment-laycan-start"
                  type="date"
                  value={startText}
                  onChange={(event) => handleStartChange(event.target.value)}
                  disabled={busy}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="shipment-laycan-end">Laycan end</Label>
                <Input
                  id="shipment-laycan-end"
                  type="date"
                  value={endText}
                  onChange={(event) => setEndText(event.target.value)}
                  min={startText || undefined}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  Window ≤ {SHIPMENT_INPUT_LIMITS.laycanMaxDays} days · WITA
                  calendar dates
                </p>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="shipment-remarks">Remarks (optional)</Label>
              <Textarea
                id="shipment-remarks"
                rows={2}
                placeholder="e.g. Laycan confirmed with charterer; loader window after draft survey."
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                maxLength={SHIPMENT_INPUT_LIMITS.remarksMax}
                disabled={busy}
                className="min-h-[64px] text-xs leading-relaxed"
              />
              <p className="text-right text-[10.5px] text-muted-foreground tabular-nums">
                {remarks.trim().length}/{SHIPMENT_INPUT_LIMITS.remarksMax}
              </p>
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
                    Creating…
                  </>
                ) : (
                  <>
                    <ShipIcon />
                    Create barge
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
