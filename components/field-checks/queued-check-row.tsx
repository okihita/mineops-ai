"use client";

import { useEffect, useState } from "react";
import { ImageIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OfflineFieldCheckRecord } from "@/lib/offline-queue";

interface QueuedCheckRowProps {
  record: OfflineFieldCheckRecord;
  checkType: string;
  shiftLabel: string;
  queuedAtLabel: string;
  disabled: boolean;
  onDiscard: () => void;
}

export default function QueuedCheckRow({
  record,
  checkType,
  shiftLabel,
  queuedAtLabel,
  disabled,
  onDiscard,
}: QueuedCheckRowProps) {
  const failedItem = record.items.find(
    (item) => item.result === "fail" && item.photo
  );
  const notedItem = record.items.find(
    (item) => item.result === "fail" && item.note
  );
  const thumbBlob = failedItem?.photo?.blob ?? null;
  const [thumbUrl] = useState<string | null>(() =>
    thumbBlob ? URL.createObjectURL(thumbBlob) : null
  );

  useEffect(() => {
    return () => {
      if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    };
  }, [thumbUrl]);

  return (
    <div className="flex items-start gap-3 rounded-lg border bg-background/80 p-2.5 text-xs">
      <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- local Blob preview, not a remote asset
          <img
            src={thumbUrl}
            alt={`Queued P2H evidence for ${record.unitId}`}
            className="size-full object-cover"
          />
        ) : (
          <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium text-foreground">
          {record.unitId} · {checkType}
          <span className="ml-2 font-normal text-muted-foreground">
            {record.failedCount} failed item
            {record.failedCount === 1 ? "" : "s"}
            {record.createWorkOrder && record.failedCount > 0
              ? " · auto work order on sync"
              : ""}
          </span>
        </p>
        {notedItem?.note ? (
          <p className="line-clamp-2 text-muted-foreground">
            &ldquo;{notedItem.note}&rdquo;
          </p>
        ) : null}
        <p className="text-muted-foreground">
          Queued in {shiftLabel} · {queuedAtLabel} · stored on this device only
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onDiscard}
        disabled={disabled}
      >
        <Trash2Icon />
        Discard
      </Button>
    </div>
  );
}
