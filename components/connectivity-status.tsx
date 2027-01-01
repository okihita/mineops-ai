"use client";

import {
  CloudUploadIcon,
  Loader2Icon,
  WifiOffIcon,
} from "lucide-react";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/lib/use-online";

export default function ConnectivityStatus() {
  const online = useOnline();
  const { queuedFieldChecks, syncingQueued, syncQueuedFieldChecks } = useOps();
  const queued = queuedFieldChecks.length;

  if (online && queued === 0) return null;

  if (!online) {
    return (
      <Badge
        variant="outline"
        title="No connection. P2H checks you submit are stored on this device and sync when signal returns."
        className="gap-1.5 border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300"
      >
        <WifiOffIcon className="size-3.5" />
        Offline
        {queued > 0 ? ` · ${queued} queued` : " · capture still queues"}
      </Badge>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void syncQueuedFieldChecks()}
      disabled={syncingQueued}
      title="Queued offline P2H checks sync automatically; click to retry now."
      className="gap-1.5 border-sky-500/35 bg-sky-500/10 text-xs text-sky-800 hover:bg-sky-500/15 dark:text-sky-300"
    >
      {syncingQueued ? (
        <Loader2Icon className="animate-spin" />
      ) : (
        <CloudUploadIcon />
      )}
      {syncingQueued
        ? "Syncing queued check…"
        : `${queued} queued offline check${queued === 1 ? "" : "s"} · Sync`}
    </Button>
  );
}
