"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useOps } from "@/components/ops-provider";
import {
  routeLabelForPath,
  suggestionsForRoute,
  type AskAction,
} from "@/lib/ops-assistant";

export type AssistantMode = "ask" | "guide";

export interface AssistantMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  intent?: string;
  actions?: AskAction[];
  scopeLabel?: string;
  error?: boolean;
}

export const ASSISTANT_GREETING =
  "Ask about this shift — fuel variance, idle units, maintenance risk, trips, work orders, cost or the pit-to-barge workflow.\n\n- Every answer is computed from the current demo dataset\n- The assistant is read-only; use the workspaces to change records";

export const ASSISTANT_DOCK_QUERY = "(min-width: 1280px)";
const ASSISTANT_OPEN_KEY = "mineops.assistant.open";

function subscribeDock(callback: () => void) {
  const mq = window.matchMedia(ASSISTANT_DOCK_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getDockSnapshot() {
  return window.matchMedia(ASSISTANT_DOCK_QUERY).matches;
}

function getDockServerSnapshot() {
  return false;
}

function persistAssistantOpen(next: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ASSISTANT_OPEN_KEY, next ? "1" : "0");
  } catch {
    // Storage unavailable; panel state stays in memory.
  }
}

interface AssistantValue {
  messages: AssistantMessage[];
  sending: boolean;
  ask: (question: string) => Promise<void>;
  reset: () => void;
  open: boolean;
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  dockedViewport: boolean;
  mode: AssistantMode;
  setMode: (mode: AssistantMode) => void;
  contextLabel: string;
  suggestions: string[];
}

const AssistantContext = createContext<AssistantValue | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const { state, units } = useOps();
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    { id: 0, role: "assistant", text: ASSISTANT_GREETING },
  ]);
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setModeState] = useState<AssistantMode>("ask");
  const nextIdRef = useRef(1);
  const sendingRef = useRef(false);
  const prevPathRef = useRef(pathname);
  const dockedViewport = useSyncExternalStore(
    subscribeDock,
    getDockSnapshot,
    getDockServerSnapshot
  );

  // Restore the docked panel preference after mount.
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        if (
          window.localStorage.getItem(ASSISTANT_OPEN_KEY) === "1" &&
          window.matchMedia(ASSISTANT_DOCK_QUERY).matches
        ) {
          setOpen(true);
        }
      } catch {
        // storage disabled: stay closed with the rail visible
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const setMode = useCallback((next: AssistantMode) => {
    setModeState(next);
  }, []);

  const openPanel = useCallback(() => {
    setModeState("ask");
    setOpen(true);
    persistAssistantOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    setModeState("ask");
    persistAssistantOpen(false);
  }, []);

  const togglePanel = useCallback(() => {
    if (open) {
      closePanel();
    } else {
      openPanel();
    }
  }, [open, closePanel, openPanel]);

  const reset = useCallback(() => {
    if (sendingRef.current) return;
    setMessages([
      { id: nextIdRef.current++, role: "assistant", text: ASSISTANT_GREETING },
    ]);
  }, []);

  const ask = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || sendingRef.current) return;
      sendingRef.current = true;
      setSending(true);
      const userMessage: AssistantMessage = {
        id: nextIdRef.current++,
        role: "user",
        text: question,
      };
      setMessages((prev) => [...prev, userMessage]);

      try {
        const snapshot = {
          shiftId: state.shiftId,
          units,
          workOrders: state.workOrders,
          fieldChecks: state.fieldChecks.map((check) => ({
            code: check.code,
            unitId: check.unitId,
            checkType: check.checkType,
            inspectorName: check.inspectorName,
            status: check.status,
            failedCount: check.failedCount,
            checkedAt: check.checkedAt,
            workOrderId: check.workOrderId,
            failedItems: check.items
              .filter((item) => item.result === "fail")
              .map((item) => ({
                label: item.label,
                note: item.note,
                photoUrl: item.photoUrl,
              })),
          })),
          shipments: state.shipments.map((shipment) => ({
            bargeName: shipment.bargeName,
            tugName: shipment.tugName,
            status: shipment.status,
            coalMT: shipment.coalMT,
            qualityGAR: shipment.qualityGAR,
            moisturePct: shipment.moisturePct,
            ashPct: shipment.ashPct,
            sulphurPct: shipment.sulphurPct,
            laycanStart: shipment.laycanStart,
            laycanEnd: shipment.laycanEnd,
            demurrageUSD: shipment.demurrageUSD,
            remarks: shipment.remarks,
          })),
          portMetrics: state.portMetrics
            ? {
                stockpileMT: state.portMetrics.stockpileMT,
                crushedMTToday: state.portMetrics.crushedMTToday,
                weighedMTToday: state.portMetrics.weighedMTToday,
                bargeLoadedMTToday: state.portMetrics.bargeLoadedMTToday,
                qualityGAR: state.portMetrics.qualityGAR,
                moisturePct: state.portMetrics.moisturePct,
                ashPct: state.portMetrics.ashPct,
                sulphurPct: state.portMetrics.sulphurPct,
                draftSurveyVariancePct:
                  state.portMetrics.draftSurveyVariancePct,
              }
            : null,
          tripsCount: state.trips.filter(
            (trip) => trip.shiftId === state.shiftId
          ).length,
          totalTrips: state.trips.length,
          dieselPrice: state.dieselPrice,
        };
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            context: {
              route: pathname,
              route_label: routeLabelForPath(pathname),
            },
            snapshot,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          intent?: string;
          answer?: string;
          scopeLabel?: string;
          actions?: AskAction[];
          error?: string;
        } | null;
        if (!res.ok || !data?.answer) {
          throw new Error(data?.error ?? "The assistant could not answer.");
        }
        setMessages((prev) => [
          ...prev,
          {
            id: nextIdRef.current++,
            role: "assistant",
            text: data.answer as string,
            intent: data.intent,
            actions: data.actions ?? [],
            scopeLabel: data.scopeLabel,
          },
        ]);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "The assistant could not answer.";
        setMessages((prev) => [
          ...prev,
          {
            id: nextIdRef.current++,
            role: "assistant",
            text: `Sorry, that question could not be answered. ${message}`,
            error: true,
          },
        ]);
      } finally {
        sendingRef.current = false;
        setSending(false);
      }
    },
    [pathname, state, units]
  );

  // Global shortcut: ⌘J / Ctrl+J toggles the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        togglePanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePanel]);

  // Escape closes the panel unless a modal dialog is stacked above it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelectorAll('[role="dialog"]').length > 1) return;
      closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closePanel]);

  // A docked panel stays open across navigation; an overlay panel closes.
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    if (dockedViewport) return;
    const id = window.setTimeout(() => {
      setOpen(false);
      setModeState("ask");
    }, 0);
    return () => window.clearTimeout(id);
  }, [pathname, dockedViewport]);

  const contextLabel = routeLabelForPath(pathname);
  const suggestions = suggestionsForRoute(pathname);

  const value = useMemo<AssistantValue>(
    () => ({
      messages,
      sending,
      ask,
      reset,
      open,
      openPanel,
      closePanel,
      togglePanel,
      dockedViewport,
      mode,
      setMode,
      contextLabel,
      suggestions,
    }),
    [
      messages,
      sending,
      ask,
      reset,
      open,
      openPanel,
      closePanel,
      togglePanel,
      dockedViewport,
      mode,
      setMode,
      contextLabel,
      suggestions,
    ]
  );

  return (
    <AssistantContext.Provider value={value}>
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistant(): AssistantValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error("useAssistant must be used inside AssistantProvider");
  return ctx;
}
