"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  SHIFTS,
  computeShiftKPIs,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "@/lib/fleet-data";
import {
  createSeedOpsState,
  formatClock,
  loadOpsState,
  saveOpsState,
  type FuelIssue,
  type OpsState,
  type TripRecord,
} from "@/lib/ops-store";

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
}

interface OpsContextValue {
  state: OpsState;
  hydrated: boolean;
  shift: typeof SHIFTS[ShiftId];
  units: FleetUnit[];
  kpis: ReturnType<typeof computeShiftKPIs>;
  setShiftId: (next: ShiftId) => void;
  logTrip: (unitId: string, payloadMT: number, fuelLiters: number) => void;
  setWorkOrderStatus: (
    id: string,
    status: MaintenanceOrder["status"]
  ) => void;
  createWorkOrder: (input: NewWorkOrderInput) => void;
  addFuelIssue: (input: NewFuelIssueInput) => void;
  setDieselPrice: (price: number) => void;
  resetDemo: () => void;
}

const OpsContext = createContext<OpsContextValue | null>(null);

export function OpsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpsState>(() => createSeedOpsState());
  const [hydrated, setHydrated] = useState(false);

  // Restore the stored demo state after mount (localStorage is client-only).
  useEffect(() => {
    const id = window.setTimeout(() => {
      setState(loadOpsState());
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (hydrated) saveOpsState(state);
  }, [state, hydrated]);

  const setShiftId = useCallback((next: ShiftId) => {
    setState((prev) => (prev.shiftId === next ? prev : { ...prev, shiftId: next }));
  }, []);

  const logTrip = useCallback(
    (unitId: string, payloadMT: number, fuelLiters: number) => {
      setState((prev) => {
        const unit = prev.unitsByShift[prev.shiftId].find(
          (candidate) => candidate.id === unitId
        );
        if (!unit) return prev;

        const trip: TripRecord = {
          id: `TRP-M-${String(prev.nextTripNumber).padStart(4, "0")}`,
          time: formatClock(),
          shiftId: prev.shiftId,
          unitId,
          route: unit.route,
          payloadMT,
          fuelLiters,
          source: "manual",
        };

        return {
          ...prev,
          nextTripNumber: prev.nextTripNumber + 1,
          trips: [trip, ...prev.trips],
          unitsByShift: {
            ...prev.unitsByShift,
            [prev.shiftId]: prev.unitsByShift[prev.shiftId].map((candidate) =>
              candidate.id === unitId
                ? {
                    ...candidate,
                    trips: candidate.trips + 1,
                    payloadMT: candidate.payloadMT + payloadMT,
                    fuelLiters: candidate.fuelLiters + fuelLiters,
                  }
                : candidate
            ),
          },
        };
      });
    },
    []
  );

  const setWorkOrderStatus = useCallback(
    (id: string, status: MaintenanceOrder["status"]) => {
      setState((prev) => ({
        ...prev,
        workOrders: prev.workOrders.map((order) =>
          order.id === id ? { ...order, status } : order
        ),
      }));
    },
    []
  );

  const createWorkOrder = useCallback((input: NewWorkOrderInput) => {
    setState((prev) => {
      const order: MaintenanceOrder = {
        id: `WO-${prev.nextWorkOrderNumber}`,
        unitId: input.unitId,
        priority: input.priority,
        issue: input.issue.trim(),
        assignedTo: input.assignedTo.trim() || "Workshop team",
        status: "Open",
      };
      return {
        ...prev,
        nextWorkOrderNumber: prev.nextWorkOrderNumber + 1,
        workOrders: [order, ...prev.workOrders],
      };
    });
  }, []);

  const addFuelIssue = useCallback((input: NewFuelIssueInput) => {
    setState((prev) => {
      const issue: FuelIssue = {
        id: `FUL-M-${String(prev.nextFuelNumber).padStart(3, "0")}`,
        time: formatClock(),
        shiftId: prev.shiftId,
        unitId: input.unitId,
        litres: input.litres,
        note: input.note.trim() || "Manual fuel issue",
        source: "manual",
      };
      return {
        ...prev,
        nextFuelNumber: prev.nextFuelNumber + 1,
        fuelIssues: [issue, ...prev.fuelIssues],
      };
    });
  }, []);

  const setDieselPrice = useCallback((price: number) => {
    if (!Number.isFinite(price) || price <= 0) return;
    setState((prev) => ({ ...prev, dieselPrice: Math.round(price) }));
  }, []);

  const resetDemo = useCallback(() => {
    setState(createSeedOpsState());
  }, []);

  const shift = SHIFTS[state.shiftId];
  const units = state.unitsByShift[state.shiftId];
  const kpis = useMemo(
    () => computeShiftKPIs(units, state.dieselPrice),
    [units, state.dieselPrice]
  );

  const value = useMemo<OpsContextValue>(
    () => ({
      state,
      hydrated,
      shift,
      units,
      kpis,
      setShiftId,
      logTrip,
      setWorkOrderStatus,
      createWorkOrder,
      addFuelIssue,
      setDieselPrice,
      resetDemo,
    }),
    [
      state,
      hydrated,
      shift,
      units,
      kpis,
      setShiftId,
      logTrip,
      setWorkOrderStatus,
      createWorkOrder,
      addFuelIssue,
      setDieselPrice,
      resetDemo,
    ]
  );

  return <OpsContext.Provider value={value}>{children}</OpsContext.Provider>;
}

export function useOps(): OpsContextValue {
  const ctx = useContext(OpsContext);
  if (!ctx) throw new Error("useOps must be used inside OpsProvider");
  return ctx;
}
