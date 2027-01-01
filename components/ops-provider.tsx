"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  DIESEL_PRICE_IDR,
  SHIFTS,
  computeShiftKPIs,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "@/lib/fleet-data";
import {
  buildFieldCheckForm,
  createOfflineFieldCheckRecord,
  isLikelyNetworkError,
  listOfflineFieldChecks,
  removeOfflineFieldCheck,
  saveOfflineFieldCheck,
  type OfflineFieldCheckRecord,
} from "@/lib/offline-queue";
import type { OpsState, ShipmentStatus } from "@/lib/ops-store";
import { Button } from "@/components/ui/button";

export interface NewWorkOrderInput {
  unitId: string;
  priority: MaintenanceOrder["priority"];
  issue: string;
  assignedTo: string;
}

export interface NewFuelIssueInput {
  unitId: string;
  litres: number;
  note: string;
  receiptFile?: File | null;
}

export interface NewFieldCheckInput {
  unitId: string;
  notes: string;
  createWorkOrder: boolean;
  items: Array<{
    itemKey: string;
    result: "pass" | "fail" | "na";
    note: string;
    photoFile?: File | null;
  }>;
}

interface OpsContextValue {
  state: OpsState;
  hydrated: boolean;
  shift: typeof SHIFTS[ShiftId];
  units: FleetUnit[];
  kpis: ReturnType<typeof computeShiftKPIs>;
  refresh: () => Promise<void>;
  setShiftId: (next: ShiftId) => void;
  logTrip: (unitId: string, payloadMT: number, fuelLiters: number) => Promise<void>;
  setWorkOrderStatus: (
    id: string,
    status: MaintenanceOrder["status"]
  ) => Promise<void>;
  createWorkOrder: (input: NewWorkOrderInput) => Promise<void>;
  addFuelIssue: (input: NewFuelIssueInput) => Promise<void>;
  createFieldCheck: (input: NewFieldCheckInput) => Promise<{ queued: boolean }>;
  queuedFieldChecks: OfflineFieldCheckRecord[];
  syncingQueued: boolean;
  syncQueuedFieldChecks: () => Promise<void>;
  discardQueuedFieldCheck: (id: string) => Promise<void>;
  updateFieldCheckStatus: (
    id: string,
    status: "Verified" | "Closed"
  ) => Promise<void>;
  updateShipmentStatus: (
    id: string,
    status: ShipmentStatus
  ) => Promise<void>;
  setDieselPrice: (price: number) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const OpsContext = createContext<OpsContextValue | null>(null);

async function readApiResponse(
  response: Response
): Promise<{ state?: OpsState; error?: string }> {
  if (response.status === 401) {
    window.dispatchEvent(new Event("mineops:session-expired"));
    throw new Error("Your session has expired. Sign in again.");
  }
  const data = (await response.json().catch(() => null)) as {
    state?: OpsState;
    error?: string;
  } | null;
  if (!response.ok) {
    throw new Error(data?.error ?? "Request failed");
  }
  return data ?? {};
}

export function OpsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpsState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [queuedFieldChecks, setQueuedFieldChecks] = useState<
    OfflineFieldCheckRecord[]
  >([]);
  const [syncingQueued, setSyncingQueued] = useState(false);
  const syncingQueuedRef = useRef(false);

  const loadState = useCallback(async () => {
    try {
      const response = await fetch("/api/ops/state", { cache: "no-store" });
      const data = await readApiResponse(response);
      if (!data.state) throw new Error("Workspace state was empty");
      let savedShift: ShiftId = "day";
      try {
        const stored = window.localStorage.getItem("mineops.shiftId");
        if (stored === "night") savedShift = "night";
      } catch {
        // localStorage unavailable; keep day shift.
      }
      setState({ ...data.state, shiftId: savedShift });
      setLoadError(null);
      setHydrated(true);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Could not load workspace data"
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadState();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadState]);

  const adoptState = useCallback((next: OpsState) => {
    setState((prev) =>
      prev ? { ...next, shiftId: prev.shiftId } : next
    );
  }, []);

  const applyMutation = useCallback(
    async (url: string, init: RequestInit): Promise<void> => {
      try {
        const response = await fetch(url, init);
        const data = await readApiResponse(response);
        if (data.state) adoptState(data.state);
      } catch (error) {
        if (error instanceof Error && error.message.includes("session")) {
          throw error;
        }
        throw error instanceof Error ? error : new Error("Request failed");
      }
    },
    [adoptState]
  );

  const activeShift: ShiftId = state?.shiftId ?? "day";

  const setShiftId = useCallback((next: ShiftId) => {
    setState((prev) => (prev ? { ...prev, shiftId: next } : prev));
    try {
      window.localStorage.setItem("mineops.shiftId", next);
    } catch {
      // ignore storage failures
    }
  }, []);

  const logTrip = useCallback(
    async (unitId: string, payloadMT: number, fuelLiters: number) => {
      await applyMutation("/api/ops/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shiftId: activeShift,
          unitId,
          payloadMT,
          fuelLiters,
        }),
      });
    },
    [activeShift, applyMutation]
  );

  const setWorkOrderStatus = useCallback(
    async (id: string, status: MaintenanceOrder["status"]) => {
      await applyMutation(`/api/ops/work-orders/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
    },
    [applyMutation]
  );

  const createWorkOrder = useCallback(
    async (input: NewWorkOrderInput) => {
      await applyMutation("/api/ops/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
    },
    [applyMutation]
  );

  const addFuelIssue = useCallback(
    async (input: NewFuelIssueInput) => {
      if (input.receiptFile) {
        const form = new FormData();
        form.set("shiftId", activeShift);
        form.set("unitId", input.unitId);
        form.set("litres", String(input.litres));
        form.set("note", input.note);
        form.set("receipt", input.receiptFile);
        await applyMutation("/api/ops/fuel-issues", {
          method: "POST",
          body: form,
        });
      } else {
        await applyMutation("/api/ops/fuel-issues", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shiftId: activeShift,
            unitId: input.unitId,
            litres: input.litres,
            note: input.note,
          }),
        });
      }
    },
    [activeShift, applyMutation]
  );

  const createFieldCheck = useCallback(
    async (input: NewFieldCheckInput): Promise<{ queued: boolean }> => {
      const record = createOfflineFieldCheckRecord(activeShift, input);
      const queueRecord = async (): Promise<{ queued: boolean }> => {
        try {
          await saveOfflineFieldCheck(record);
        } catch (error) {
          throw new Error(
            error instanceof Error
              ? `Offline queue unavailable: ${error.message}`
              : "Offline queue unavailable on this browser."
          );
        }
        setQueuedFieldChecks((prev) =>
          [...prev, record].sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))
        );
        return { queued: true };
      };

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return queueRecord();
      }

      try {
        const response = await fetch("/api/field-checks", {
          method: "POST",
          body: buildFieldCheckForm(record),
        });
        const data = await readApiResponse(response);
        if (data.state) adoptState(data.state);
        return { queued: false };
      } catch (error) {
        if (isLikelyNetworkError(error)) {
          return queueRecord();
        }
        throw error;
      }
    },
    [activeShift, adoptState]
  );

  const syncQueuedFieldChecks = useCallback(async () => {
    const run = async () => {
    if (syncingQueuedRef.current) return;
    const pending = await listOfflineFieldChecks();
    if (pending.length === 0) {
      setQueuedFieldChecks([]);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setQueuedFieldChecks(pending);
      return;
    }
    syncingQueuedRef.current = true;
    setSyncingQueued(true);
    let synced = 0;
    let latestState: OpsState | null = null;
    let rejectedMessage: string | null = null;
    try {
      for (const record of pending) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          break;
        }
        try {
          const response = await fetch("/api/field-checks", {
            method: "POST",
            body: buildFieldCheckForm(record),
          });
          const data = await readApiResponse(response);
          if (data.state) latestState = data.state;
          await removeOfflineFieldCheck(record.id);
          synced += 1;
        } catch (error) {
          if (
            error instanceof Error &&
            /session/i.test(error.message)
          ) {
            break;
          }
          if (isLikelyNetworkError(error)) {
            break;
          }
          await removeOfflineFieldCheck(record.id);
          rejectedMessage =
            error instanceof Error ? error.message : "Queued check rejected.";
        }
      }
      const remaining = await listOfflineFieldChecks();
      setQueuedFieldChecks(remaining);
      if (latestState) adoptState(latestState);
      if (synced > 0) {
        toast.success(
          `${synced} offline field check${synced === 1 ? "" : "s"} synced`,
          {
            description:
              "Captured in the pit and now recorded with a signed audit trail.",
          }
        );
      }
      if (rejectedMessage) {
        toast.error("Queued field check rejected", {
          description: rejectedMessage,
        });
      }
    } finally {
      syncingQueuedRef.current = false;
      setSyncingQueued(false);
    }
    };
    // Serialize across tabs where Web Locks exist; IndexedDB record removal +
    // server clientRequestId idempotency cover the remaining race windows.
    type QueueLocks = {
      request: (
        name: string,
        options: { ifAvailable: boolean },
        callback: (lock: unknown) => Promise<void>
      ) => Promise<void>;
    };
    const locks = (navigator as Navigator & { locks?: QueueLocks }).locks;
    if (locks?.request) {
      await locks.request(
        "mineops-offline-queue-sync",
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            // Another tab is syncing the same queue. Re-read shortly so this
            // tab's banner/count clears once that tab removes the record.
            window.setTimeout(() => {
              void listOfflineFieldChecks().then(setQueuedFieldChecks);
            }, 1200);
            return;
          }
          await run();
        }
      );
    } else {
      await run();
    }
  }, [adoptState]);

  const discardQueuedFieldCheck = useCallback(async (id: string) => {
    try {
      await removeOfflineFieldCheck(id);
    } catch (error) {
      toast.error("Queued check not discarded", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
      return;
    }
    setQueuedFieldChecks((prev) =>
      prev.filter((record) => record.id !== id)
    );
  }, []);

  const updateFieldCheckStatus = useCallback(
    async (id: string, status: "Verified" | "Closed") => {
      await applyMutation(`/api/field-checks/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
    },
    [applyMutation]
  );

  const updateShipmentStatus = useCallback(
    async (id: string, status: ShipmentStatus) => {
      await applyMutation(`/api/shipments/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
    },
    [applyMutation]
  );

  const setDieselPrice = useCallback(
    async (price: number) => {
      await applyMutation("/api/ops/settings/diesel-price", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price }),
      });
    },
    [applyMutation]
  );

  const resetDemo = useCallback(async () => {
    await applyMutation("/api/ops/reset", { method: "POST" });
  }, [applyMutation]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void listOfflineFieldChecks().then((records) => {
        if (!active) return;
        setQueuedFieldChecks(records);
        if (records.length > 0) void syncQueuedFieldChecks();
      });
    }, 0);
    const handleOnline = () => {
      void syncQueuedFieldChecks();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", handleOnline);
    };
  }, [syncQueuedFieldChecks]);

  const shift = SHIFTS[activeShift];
  const units = useMemo(
    () => state?.unitsByShift[activeShift] ?? [],
    [state, activeShift]
  );
  const kpis = useMemo(
    () => computeShiftKPIs(units, state?.dieselPrice ?? DIESEL_PRICE_IDR),
    [units, state?.dieselPrice]
  );

  if (!state) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        {loadError ? (
          <>
            <p className="text-sm font-medium text-destructive">{loadError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLoadError(null);
                void loadState();
              }}
            >
              Retry loading workspace
            </Button>
          </>
        ) : (
          <>
            <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Loading operations workspace…
            </p>
          </>
        )}
      </div>
    );
  }

  const value: OpsContextValue = {
    state,
    hydrated,
    shift,
    units,
    kpis,
    refresh: loadState,
    setShiftId,
    logTrip,
    setWorkOrderStatus,
    createWorkOrder,
    addFuelIssue,
    createFieldCheck,
    queuedFieldChecks,
    syncingQueued,
    syncQueuedFieldChecks,
    discardQueuedFieldCheck,
    updateFieldCheckStatus,
    updateShipmentStatus,
    setDieselPrice,
    resetDemo,
  };

  return <OpsContext.Provider value={value}>{children}</OpsContext.Provider>;
}

export function useOps(): OpsContextValue {
  const ctx = useContext(OpsContext);
  if (!ctx) throw new Error("useOps must be used inside OpsProvider");
  return ctx;
}
