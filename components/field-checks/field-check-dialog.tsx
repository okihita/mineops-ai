"use client";

import { useState, type ReactNode } from "react";
import { CameraIcon, CircleCheckIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import type { NewFieldCheckInput } from "@/components/ops-provider";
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
  checklistFor,
  checkTypeFor,
  type ChecklistTemplateItem,
} from "@/lib/field-check-templates";
import type { FleetUnit } from "@/lib/fleet-data";
import type { FieldCheckResult } from "@/lib/ops-store";
import { compressImageFile } from "@/lib/image-compress";
import { cn } from "@/lib/utils";

interface ItemState {
  result: FieldCheckResult;
  note: string;
  photoFile: File | null;
  photoInfo: string | null;
  previewUrl: string | null;
  photoError?: string;
}

function initialItems(template: ChecklistTemplateItem[]): Record<string, ItemState> {
  const next: Record<string, ItemState> = {};
  template.forEach((item) => {
    next[item.key] = {
      result: "pass",
      note: "",
      photoFile: null,
      photoInfo: null,
      previewUrl: null,
    };
  });
  return next;
}

const RESULT_OPTIONS: Array<{ value: FieldCheckResult; label: string }> = [
  { value: "pass", label: "Pass" },
  { value: "fail", label: "Fail" },
  { value: "na", label: "N/A" },
];

const SELECTED_RESULT_CLASS: Record<FieldCheckResult, string> = {
  pass: "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-700",
  fail: "border-red-700 bg-red-700 text-white hover:bg-red-700",
  na: "border-zinc-700 bg-zinc-700 text-white hover:bg-zinc-700",
};

export default function FieldCheckDialog({
  units,
  inspectorName,
  trigger,
  onCreate,
}: {
  units: FleetUnit[];
  inspectorName: string;
  trigger: ReactNode;
  onCreate: (input: NewFieldCheckInput) => Promise<{ queued?: boolean } | void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [notes, setNotes] = useState("");
  const [createWorkOrder, setCreateWorkOrder] = useState(true);
  const [itemsState, setItemsState] = useState<Record<string, ItemState>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const selectedUnit =
    units.find((unit) => unit.id === unitId) ?? units[0] ?? null;
  const selectedUnitId = selectedUnit?.id ?? "";
  const template = selectedUnit ? checklistFor(selectedUnit.type) : [];
  const checkType = selectedUnit ? checkTypeFor(selectedUnit.type) : "";

  function revokePreviews(state: Record<string, ItemState>) {
    Object.values(state).forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      const first = units[0] ?? null;
      setUnitId(first?.id ?? "");
      setNotes("");
      setCreateWorkOrder(true);
      setErrors({});
      setSubmitting(false);
      setItemsState(first ? initialItems(checklistFor(first.type)) : {});
    } else {
      setItemsState((prev) => {
        revokePreviews(prev);
        return prev;
      });
    }
  }

  function handleUnitChange(nextUnitId: string) {
    const unit = units.find((candidate) => candidate.id === nextUnitId) ?? null;
    setUnitId(nextUnitId);
    setItemsState((prev) => {
      revokePreviews(prev);
      return unit ? initialItems(checklistFor(unit.type)) : {};
    });
    setErrors({});
  }

  function updateItem(key: string, patch: Partial<ItemState>) {
    setItemsState((prev) => {
      const current = prev[key];
      if (!current) return prev;
      if (
        patch.photoFile !== undefined &&
        current.previewUrl &&
        current.previewUrl !== patch.previewUrl
      ) {
        URL.revokeObjectURL(current.previewUrl);
      }
      return { ...prev, [key]: { ...current, ...patch } };
    });
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function selectResult(key: string, result: FieldCheckResult) {
    const current = itemsState[key];
    if (!current) return;
    if (result !== "fail") {
      if (current.previewUrl) URL.revokeObjectURL(current.previewUrl);
      updateItem(key, {
        result,
        note: current.result === "fail" ? current.note : "",
        photoFile: null,
        photoInfo: null,
        previewUrl: null,
        photoError: undefined,
      });
    } else {
      updateItem(key, { result });
    }
  }

  async function handlePhotoChange(key: string, file: File | null) {
    if (!file) {
      updateItem(key, {
        photoFile: null,
        photoInfo: null,
        previewUrl: null,
        photoError: undefined,
      });
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      const previewUrl = URL.createObjectURL(compressed.file);
      updateItem(key, {
        photoFile: compressed.file,
        photoInfo: `${compressed.file.name} · ${Math.max(1, Math.round(compressed.compressedBytes / 1024))} KB`,
        previewUrl,
        photoError: undefined,
      });
    } catch (error) {
      updateItem(key, {
        photoFile: null,
        photoInfo: null,
        previewUrl: null,
        photoError:
          error instanceof Error ? error.message : "Could not process the photo.",
      });
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    if (!selectedUnit) {
      toast.error("Field check not saved", { description: "Select a unit." });
      return;
    }
    const nextErrors: Record<string, string> = {};
    const failed = template.filter(
      (item) => itemsState[item.key]?.result === "fail"
    );
    failed.forEach((item) => {
      const state = itemsState[item.key];
      if (!state) return;
      if (state.note.trim().length < 3) {
        nextErrors[item.key] = "Add a short note describing the defect.";
      } else if (state.photoError) {
        nextErrors[item.key] = state.photoError;
      } else if (!state.photoFile) {
        nextErrors[item.key] = "Attach a photo of the failed item.";
      }
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Field check not saved", {
        description: "Every failed item needs a note and photo evidence.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await onCreate({
        unitId: selectedUnit.id,
        notes: notes.trim(),
        createWorkOrder,
        items: template.map((item) => {
          const state = itemsState[item.key];
          return {
            itemKey: item.key,
            result: state?.result ?? "pass",
            note: state?.note.trim() ?? "",
            photoFile: item.key && state?.result === "fail" ? state.photoFile : null,
          };
        }),
      });
      if (result && typeof result === "object" && result.queued) {
        toast.success("Saved offline — queued for sync", {
          description: `${selectedUnit.id} · ${failed.length} failed item${failed.length === 1 ? "" : "s"} · kept on this device until signal returns`,
        });
      } else {
        toast.success("Field check recorded", {
          description: `${selectedUnit.id} · ${failed.length} failed item${failed.length === 1 ? "" : "s"}${
            failed.length > 0 && createWorkOrder ? " · work order raised" : ""
          }`,
        });
      }
      setOpen(false);
    } catch (error) {
      toast.error("Field check not saved", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const failCount = template.filter(
    (item) => itemsState[item.key]?.result === "fail"
  ).length;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="flex max-h-[92svh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b px-4 py-3.5 sm:px-5">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                New field check (P2H)
                {selectedUnit ? (
                  <Badge variant="outline" className="text-[10px]">
                    {checkType}
                  </Badge>
                ) : null}
              </DialogTitle>
              <DialogDescription>
                Pre-start inspection for the active shift. Every failed item
                requires a note and photo evidence; optionally raise a work
                order automatically.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div className="grid gap-1.5">
                <Label htmlFor="fc-unit">Unit</Label>
                <Select value={selectedUnitId} onValueChange={handleUnitChange}>
                  <SelectTrigger id="fc-unit" className="w-full">
                    <SelectValue placeholder="Select a unit" />
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((unit) => (
                      <SelectItem key={unit.id} value={unit.id}>
                        {unit.id} · {unit.type} · {unit.route}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground sm:pb-2">
                Inspector:{" "}
                <span className="font-medium text-foreground">
                  {inspectorName}
                </span>
              </p>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Checklist</h3>
              <span className="text-xs text-muted-foreground">
                {template.length - failCount} ok · {failCount} failed
              </span>
            </div>

            <div className="space-y-2.5">
              {template.map((item) => {
                const state = itemsState[item.key];
                if (!state) return null;
                const isFail = state.result === "fail";
                return (
                  <div
                    key={item.key}
                    className={cn(
                      "rounded-lg border p-3 transition-colors",
                      isFail
                        ? "border-red-500/40 bg-red-500/5"
                        : "bg-background/60"
                    )}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-2">
                        {state.result === "pass" ? (
                          <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                        ) : (
                          <span
                            className={cn(
                              "mt-1 size-2 shrink-0 rounded-full",
                              isFail ? "bg-red-600" : "bg-zinc-400"
                            )}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{item.label}</p>
                          {item.safetyCritical ? (
                            <span className="text-[10px] font-medium tracking-wide text-amber-800 uppercase dark:text-amber-300">
                              Safety critical
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div
                        role="group"
                        aria-label={`${item.label} result`}
                        className="flex shrink-0 gap-1.5"
                      >
                        {RESULT_OPTIONS.map((option) => {
                          const selected = state.result === option.value;
                          return (
                            <Button
                              key={option.value}
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-pressed={selected}
                              onClick={() => selectResult(item.key, option.value)}
                              className={cn(
                                "h-7 px-2.5 text-xs",
                                selected && SELECTED_RESULT_CLASS[option.value]
                              )}
                            >
                              {option.label}
                            </Button>
                          );
                        })}
                      </div>
                    </div>

                    {isFail ? (
                      <div className="mt-3 space-y-2.5 border-t border-red-500/20 pt-3">
                        <div className="grid gap-1.5">
                          <Label htmlFor={`note-${item.key}`}>
                            Failure note (required)
                          </Label>
                          <Input
                            id={`note-${item.key}`}
                            value={state.note}
                            onChange={(e) =>
                              updateItem(item.key, { note: e.target.value })
                            }
                            placeholder="What is wrong, where, and how severe?"
                            aria-invalid={Boolean(errors[item.key])}
                          />
                        </div>
                        <div className="grid gap-1.5">
                          <Label htmlFor={`photo-${item.key}`}>
                            Photo evidence (required)
                          </Label>
                          <Input
                            id={`photo-${item.key}`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            capture="environment"
                            onChange={(e) =>
                              void handlePhotoChange(
                                item.key,
                                e.target.files?.[0] ?? null
                              )
                            }
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Camera opens directly on mobile. Photo is resized and
                            compressed on device before upload.
                          </p>
                          {state.photoError ? (
                            <p className="text-xs text-destructive">
                              {state.photoError}
                            </p>
                          ) : null}
                          {state.previewUrl && state.photoFile ? (
                            <div className="flex items-center gap-3 rounded-lg border bg-background p-2">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={state.previewUrl}
                                alt={`Evidence preview — ${item.label}`}
                                className="h-16 w-24 rounded-md object-cover"
                              />
                              <div className="min-w-0 text-xs">
                                <p className="flex items-center gap-1.5 font-medium">
                                  <CameraIcon className="size-3.5" />
                                  Evidence ready
                                </p>
                                <p className="truncate text-muted-foreground">
                                  {state.photoInfo}
                                </p>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {errors[item.key] ? (
                      <p className="mt-2 text-xs text-destructive">
                        {errors[item.key]}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="fc-notes">Check notes (optional)</Label>
              <Textarea
                id="fc-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Overall condition, immediate action or supervisor instruction"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border bg-muted/30 p-3 text-sm">
              <input
                type="checkbox"
                checked={createWorkOrder}
                onChange={(e) => setCreateWorkOrder(e.target.checked)}
                className="mt-0.5 size-4 accent-amber-600"
              />
              <span>
                <span className="block font-medium">
                  Raise a work order when any item fails
                </span>
                <span className="block text-xs text-muted-foreground">
                  Creates one WO assigned to the Workshop Queue; safety-critical
                  failures get High priority.
                </span>
              </span>
            </label>
          </div>

          <div className="shrink-0 border-t px-4 py-3 sm:px-5">
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={submitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={!selectedUnit || submitting}
              >
                {submitting ? (
                  <>
                    <Loader2Icon className="animate-spin" />
                    Saving field check…
                  </>
                ) : (
                  "Save field check"
                )}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
