"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  UploadIcon,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  WEIGHBRIDGE_CSV_HEADERS,
  WEIGHBRIDGE_CSV_TEMPLATE,
  parseWeighbridgeCsv,
  type WeighbridgeIssue,
} from "@/lib/weighbridge";
import { cn } from "@/lib/utils";

interface ImportCsvDialogProps {
  existingTicketNos: string[];
  canImport: boolean;
  onImported: () => Promise<void>;
}

interface ImportResponse {
  batchId?: string;
  rowCount?: number;
  totalNetMT?: number;
  error?: string;
  errors?: WeighbridgeIssue[];
}

const PREVIEW_LIMIT = 50;

export function ImportCsvDialog({
  existingTicketNos,
  canImport,
  onImported,
}: ImportCsvDialogProps) {
  const [open, setOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [filename, setFilename] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverIssues, setServerIssues] = useState<WeighbridgeIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = csvText.trim()
    ? parseWeighbridgeCsv(csvText, new Set(existingTicketNos))
    : null;
  const previewRows = parsed?.rows.slice(0, PREVIEW_LIMIT) ?? [];
  const totalIssues = parsed
    ? parsed.headerErrors.length + parsed.errors.length
    : 0;

  function resetState(): void {
    setCsvText("");
    setFilename("");
    setFileError(null);
    setServerError(null);
    setServerIssues([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleOpenChange(next: boolean): void {
    if (busy) return;
    if (!next) resetState();
    setOpen(next);
  }

  async function handleFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = event.target.files?.[0];
    setServerError(null);
    setServerIssues([]);
    if (!file) return;
    if (file.size > 1_000_000) {
      setFileError("CSV file must be 1 MB or smaller.");
      return;
    }
    try {
      const text = await file.text();
      setFilename(file.name);
      setCsvText(text);
      setFileError(null);
    } catch {
      setFileError(
        "Could not read that file. Try pasting the CSV rows instead."
      );
    }
  }

  function handleDownloadTemplate(): void {
    const blob = new Blob([WEIGHBRIDGE_CSV_TEMPLATE], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "weighbridge-tickets-template.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed || !parsed.ok || parsed.normalized.length === 0 || busy) return;
    setBusy(true);
    setServerError(null);
    setServerIssues([]);
    try {
      const response = await fetch("/api/weighbridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "import",
          filename: filename.trim() || "pasted-weighbridge-tickets.csv",
          tickets: parsed.normalized,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as ImportResponse;
      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event("mineops:session-expired"));
        }
        setServerError(
          body.error ?? "The weighbridge batch could not be imported."
        );
        if (Array.isArray(body.errors)) setServerIssues(body.errors);
        return;
      }
      await onImported();
      toast.success("Weighbridge batch imported", {
        description: `${body.rowCount ?? parsed.normalized.length} tickets · ${
          (body.totalNetMT ?? parsed.totalNetMT).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        } MT net · batch #${body.batchId ?? "—"} · audit logged.`,
      });
      resetState();
      setOpen(false);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "The weighbridge batch could not be imported."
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
          variant="outline"
          size="sm"
          disabled={!canImport}
          title={
            canImport
              ? "Import a weighbridge CSV batch"
              : "Requires Ops Planner or Manager (port:update)"
          }
        >
          <UploadIcon />
          Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileSpreadsheetIcon className="size-4" />
                Import weighbridge tickets
              </DialogTitle>
              <DialogDescription>
                Upload a CSV or paste rows. The browser previews and validates
                each row against the current register; the server re-validates
                and commits the whole batch in one transaction. Any invalid or
                duplicate ticket rejects every row.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {!canImport ? (
              <p
                role="alert"
                className="rounded-lg border border-amber-500/35 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
              >
                CSV batch import requires Ops Planner or Manager
                (port:update). You can still log an individual ticket.
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div className="grid gap-1.5">
                <Label htmlFor="weighbridge-file">CSV file</Label>
                <Input
                  ref={fileInputRef}
                  id="weighbridge-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  disabled={busy || !canImport}
                  className="h-9 cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-medium"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplate}
                className="sm:mb-0"
              >
                <DownloadIcon />
                Download template
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Required columns:{" "}
              <span className="font-mono text-[10.5px] text-foreground">
                {WEIGHBRIDGE_CSV_HEADERS.join(", ")}
              </span>
              . Max 500 rows. Timestamps without a zone are treated as WITA
              (UTC+8); gross and tare are MT with up to two decimals.
            </p>

            {fileError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
              >
                {fileError}
              </p>
            ) : null}

            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="weighbridge-csv-text">Or paste CSV rows</Label>
                <span className="text-[10.5px] text-muted-foreground">
                  {parsed
                    ? `${parsed.totalRows} row${parsed.totalRows === 1 ? "" : "s"} parsed`
                    : "Waiting for CSV"}
                </span>
              </div>
              <Textarea
                id="weighbridge-csv-text"
                rows={5}
                spellCheck={false}
                placeholder={`${WEIGHBRIDGE_CSV_HEADERS.join(",")}\nWB-270101-073,2027-01-02T07:15:00+08:00,day,DT-101,ROM Stockpile -> Jetty,Jetty stockpile,77.45,23.4`}
                value={csvText}
                onChange={(event) => {
                  setCsvText(event.target.value);
                  setServerError(null);
                  setServerIssues([]);
                }}
                disabled={busy || !canImport}
                className="font-mono text-[11px]"
              />
            </div>

            {parsed ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {parsed.totalRows} rows
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px]",
                      parsed.validCount > 0
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-muted/60 text-muted-foreground"
                    )}
                  >
                    <CheckCircle2Icon className="size-3" />
                    {parsed.validCount} ready
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px]",
                      totalIssues === 0
                        ? "border-border bg-muted/60 text-muted-foreground"
                        : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                    )}
                  >
                    <CircleAlertIcon className="size-3" />
                    {totalIssues} error{totalIssues === 1 ? "" : "s"}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    Ready net{" "}
                    {parsed.totalNetMT.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    MT
                  </Badge>
                </div>

                {parsed.headerErrors.length > 0 ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
                  >
                    {parsed.headerErrors.map((message) => (
                      <p key={message}>{message}</p>
                    ))}
                  </div>
                ) : null}

                {parsed.errors.length > 0 ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
                  >
                    <p className="font-semibold">
                      Fix {parsed.errors.length} issue
                      {parsed.errors.length === 1 ? "" : "s"} before importing
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {parsed.errors.slice(0, 6).map((issue, index) => (
                        <li key={`${issue.row}-${issue.field}-${index}`}>
                          {issue.row === 0
                            ? issue.message
                            : `Row ${issue.row}${issue.ticketNo ? ` (${issue.ticketNo})` : ""}: ${issue.message}`}
                        </li>
                      ))}
                      {parsed.errors.length > 6 ? (
                        <li className="opacity-80">
                          +{parsed.errors.length - 6} more issue
                          {parsed.errors.length - 6 === 1 ? "" : "s"}
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ) : parsed.ok ? (
                  <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                    All {parsed.validCount} rows are ready. No ticket numbers
                    collide with the current register or each other.
                  </p>
                ) : null}

                {parsed.rows.length > 0 ? (
                  <>
                    <div className="max-h-[240px] overflow-auto rounded-lg border border-border/70">
                      <Table className="min-w-[860px]">
                        <TableHeader className="sticky top-0 z-10 bg-card">
                          <TableRow>
                            <TableHead className="pl-3">CSV line</TableHead>
                            <TableHead>Ticket</TableHead>
                            <TableHead>When (as entered)</TableHead>
                            <TableHead>Shift</TableHead>
                            <TableHead>Truck</TableHead>
                            <TableHead>Route / destination</TableHead>
                            <TableHead className="text-right">Gross</TableHead>
                            <TableHead className="text-right">Tare</TableHead>
                            <TableHead className="text-right">Net</TableHead>
                            <TableHead className="pr-3">Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {previewRows.map((row) => (
                            <TableRow key={row.row}>
                              <TableCell className="pl-3 align-top text-[11px] text-muted-foreground">
                                {row.row}
                              </TableCell>
                              <TableCell className="align-top text-[11px] font-medium whitespace-nowrap">
                                {row.ticketNo || "—"}
                              </TableCell>
                              <TableCell className="align-top text-[11px] whitespace-nowrap text-muted-foreground">
                                {row.occurredAt || "—"}
                              </TableCell>
                              <TableCell className="align-top text-[11px]">
                                {row.shiftId || "—"}
                              </TableCell>
                              <TableCell className="align-top text-[11px] whitespace-nowrap">
                                {row.unitId || "—"}
                              </TableCell>
                              <TableCell className="max-w-[220px] align-top text-[11px]">
                                <p className="truncate">{row.route || "—"}</p>
                                <p className="text-[10px] text-muted-foreground">
                                  {row.destination || "—"}
                                </p>
                              </TableCell>
                              <TableCell className="text-right align-top text-[11px] tabular-nums">
                                {row.grossMT || "—"}
                              </TableCell>
                              <TableCell className="text-right align-top text-[11px] tabular-nums">
                                {row.tareMT || "—"}
                              </TableCell>
                              <TableCell className="text-right align-top text-[11px] font-semibold tabular-nums">
                                {row.netMT}
                              </TableCell>
                              <TableCell className="pr-3 align-top">
                                {row.status === "ready" ? (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  >
                                    Ready
                                  </Badge>
                                ) : (
                                  <div className="space-y-1">
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                                    >
                                      Error
                                    </Badge>
                                    <p className="max-w-[220px] text-[10px] leading-snug break-words text-red-700 dark:text-red-300">
                                      {row.errors[0]}
                                    </p>
                                  </div>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    {parsed.rows.length > PREVIEW_LIMIT ? (
                      <p className="text-[11px] text-muted-foreground">
                        Showing the first {PREVIEW_LIMIT} of {parsed.rows.length}{" "}
                        rows in the preview; all rows are validated and imported.
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 px-4 py-6 text-center text-xs text-muted-foreground">
                Choose a CSV file or paste rows above to preview the batch
                before anything is written.
              </div>
            )}

            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
              >
                <p className="font-semibold">{serverError}</p>
                {serverIssues.length > 0 ? (
                  <ul className="mt-1.5 space-y-1">
                    {serverIssues.slice(0, 6).map((issue, index) => (
                      <li key={`${issue.row}-${issue.field}-${index}`}>
                        {issue.row > 0 ? `Row ${issue.row}: ` : ""}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={!canImport || !parsed?.ok || busy}
              >
                {busy ? (
                  <>
                    <Loader2Icon className="animate-spin" />
                    Importing…
                  </>
                ) : (
                  <>
                    <UploadIcon />
                    Import{" "}
                    {parsed?.ok ? `${parsed.normalized.length} tickets` : "batch"}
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
