"use client";

import { useState } from "react";
import { Loader2Icon, PlusIcon, WeightIcon } from "lucide-react";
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
import {
  WEIGHBRIDGE_DESTINATIONS,
  WEIGHBRIDGE_ROUTES,
  WEIGHBRIDGE_TRUCKS,
  validateWeighbridgeTicket,
  type WeighbridgeShift,
} from "@/lib/weighbridge";
import { cn } from "@/lib/utils";

interface TicketDialogProps {
  canLog: boolean;
  defaultShift: WeighbridgeShift;
  onCreated: () => Promise<void>;
}

interface ManualResponse {
  ticketNo?: string;
  netMT?: number;
  error?: string;
  errors?: Array<{ message: string }>;
}

function nowWitaInput(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return `${pick("year")}-${pick("month")}-${pick("day")}T${hour}:${pick("minute")}`;
}

export function TicketDialog({
  canLog,
  defaultShift,
  onCreated,
}: TicketDialogProps) {
  const [open, setOpen] = useState(false);
  const [ticketNo, setTicketNo] = useState("");
  const [occurredText, setOccurredText] = useState("");
  const [shiftId, setShiftId] = useState<WeighbridgeShift>(defaultShift);
  const [unitId, setUnitId] = useState<string>(WEIGHBRIDGE_TRUCKS[0]);
  const [route, setRoute] = useState<string>(WEIGHBRIDGE_ROUTES[0]);
  const [destination, setDestination] = useState<string>(
    WEIGHBRIDGE_DESTINATIONS[0]
  );
  const [grossText, setGrossText] = useState("");
  const [tareText, setTareText] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const validation = validateWeighbridgeTicket({
    ticketNo,
    occurredAt: occurredText,
    shiftId,
    unitId,
    route,
    destination,
    grossMT: grossText,
    tareMT: tareText,
  });
  const previewNet =
    validation.ok && validation.ticket
      ? validation.ticket.netMT
      : null;

  function handleOpenChange(next: boolean): void {
    if (busy) return;
    if (next) {
      setTicketNo("");
      setOccurredText(nowWitaInput());
      setShiftId(defaultShift);
      setUnitId(WEIGHBRIDGE_TRUCKS[0]);
      setRoute(WEIGHBRIDGE_ROUTES[0]);
      setDestination(WEIGHBRIDGE_DESTINATIONS[0]);
      setGrossText("");
      setTareText("");
      setTouched(false);
      setServerError(null);
    }
    setOpen(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (!validation.ok || !validation.ticket || busy) return;
    setBusy(true);
    setServerError(null);
    try {
      const response = await fetch("/api/weighbridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "manual", ticket: validation.ticket }),
      });
      const body = (await response.json().catch(() => ({}))) as ManualResponse;
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        const detail = body.errors?.[0]?.message;
        setServerError(
          detail ?? body.error ?? "The weighbridge ticket could not be saved."
        );
        return;
      }
      await onCreated();
      toast.success("Weighbridge ticket logged", {
        description: `${body.ticketNo ?? validation.ticket.ticketNo} · ${
          body.netMT ?? validation.ticket.netMT
        } MT net · ${
          validation.ticket.shiftId === "day" ? "Day" : "Night"
        } shift · audit logged.`,
      });
      setOpen(false);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "The weighbridge ticket could not be saved."
      );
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
          disabled={!canLog}
          title={
            canLog
              ? "Log a manual weighbridge ticket"
              : "Requires trip:create permission"
          }
        >
          <PlusIcon />
          Log ticket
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
                <WeightIcon className="size-4" />
                Log weighbridge ticket
              </DialogTitle>
              <DialogDescription>
                Record one manual weighing as source{" "}
                <span className="font-medium">manual</span>. Net weight is
                calculated as gross minus tare and written to the weighbridge
                register with an audit log row.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="grid gap-1.5">
              <Label htmlFor="wb-ticket-no">Ticket number</Label>
              <Input
                id="wb-ticket-no"
                maxLength={32}
                placeholder="e.g. WB-270102-073"
                value={ticketNo}
                onChange={(event) => {
                  setTicketNo(event.target.value);
                  setTouched(true);
                  setServerError(null);
                }}
                disabled={busy}
                autoComplete="off"
                className="font-mono text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                3–32 letters, digits, dots, dashes or underscores. Must be unique
                in the register.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="wb-occurred">Weighed at (WITA)</Label>
                <Input
                  id="wb-occurred"
                  type="datetime-local"
                  value={occurredText}
                  onChange={(event) => {
                    setOccurredText(event.target.value);
                    setTouched(true);
                  }}
                  disabled={busy}
                />
                <p className="text-[11px] text-muted-foreground">
                  Site clock: WITA (UTC+8).
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="wb-shift">Shift</Label>
                <Select
                  value={shiftId}
                  onValueChange={(value) => {
                    setShiftId(value as WeighbridgeShift);
                    setTouched(true);
                  }}
                  disabled={busy}
                >
                  <SelectTrigger id="wb-shift" className="w-full">
                    <SelectValue placeholder="Choose shift" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="day">Day shift</SelectItem>
                    <SelectItem value="night">Night shift</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="wb-truck">Dump truck</Label>
                <Select
                  value={unitId}
                  onValueChange={(value) => {
                    setUnitId(value);
                    setTouched(true);
                  }}
                  disabled={busy}
                >
                  <SelectTrigger id="wb-truck" className="w-full">
                    <SelectValue placeholder="Choose truck" />
                  </SelectTrigger>
                  <SelectContent>
                    {WEIGHBRIDGE_TRUCKS.map((truck) => (
                      <SelectItem key={truck} value={truck}>
                        {truck}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="wb-destination">Destination</Label>
                <Select
                  value={destination}
                  onValueChange={(value) => {
                    setDestination(value);
                    setTouched(true);
                  }}
                  disabled={busy}
                >
                  <SelectTrigger id="wb-destination" className="w-full">
                    <SelectValue placeholder="Choose destination" />
                  </SelectTrigger>
                  <SelectContent>
                    {WEIGHBRIDGE_DESTINATIONS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="wb-route">Route</Label>
              <Select
                value={route}
                onValueChange={(value) => {
                  setRoute(value);
                  setTouched(true);
                }}
                disabled={busy}
              >
                <SelectTrigger id="wb-route" className="w-full">
                  <SelectValue placeholder="Choose route" />
                </SelectTrigger>
                <SelectContent>
                  {WEIGHBRIDGE_ROUTES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="wb-gross">Gross weight (MT)</Label>
                <Input
                  id="wb-gross"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 77.45"
                  value={grossText}
                  onChange={(event) => {
                    setGrossText(event.target.value);
                    setTouched(true);
                  }}
                  disabled={busy}
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="wb-tare">Tare weight (MT)</Label>
                <Input
                  id="wb-tare"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="e.g. 23.40"
                  value={tareText}
                  onChange={(event) => {
                    setTareText(event.target.value);
                    setTouched(true);
                  }}
                  disabled={busy}
                  autoComplete="off"
                />
              </div>
            </div>

            <div
              className={cn(
                "rounded-lg border px-3.5 py-3 text-xs",
                validation.ok
                  ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-900 dark:text-emerald-200"
                  : "border-border/70 bg-muted/30 text-muted-foreground"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span>Net weight</span>
                <span className="font-heading text-base font-semibold tabular-nums">
                  {previewNet !== null
                    ? `${previewNet.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`
                    : "—"}
                </span>
              </div>
              <p className="mt-1 text-[11px] opacity-90">
                Gross − tare. Accepted range: gross 10–150 MT, tare 5–50 MT,
                net 1–120 MT.
              </p>
            </div>

            {!validation.ok &&
            touched &&
            validation.issues.length > 0 ? (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
              >
                <ul className="space-y-1">
                  {validation.issues.slice(0, 3).map((issue) => (
                    <li key={`${issue.field}-${issue.message}`}>
                      {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {serverError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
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
              <Button type="submit" disabled={!validation.ok || busy}>
                {busy ? (
                  <>
                    <Loader2Icon className="animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <PlusIcon />
                    Save ticket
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
