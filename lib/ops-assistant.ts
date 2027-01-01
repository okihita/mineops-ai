import {
  DIESEL_PRICE_IDR,
  FUEL_VARIANCE_THRESHOLD,
  INITIAL_WORK_ORDERS,
  SHIFTS,
  computeShiftKPIs,
  type FleetUnit,
  type MaintenanceOrder,
  type ShiftId,
} from "./fleet-data";
import { buildOpsIntelligence } from "./ops-intelligence";
import { COAL_SPEC } from "./stockpile";

export interface AskAction {
  label: string;
  href: string;
}

export interface AskContext {
  route?: string;
  route_label?: string;
}

export interface SnapshotFieldCheck {
  code: string;
  unitId: string;
  checkType: string;
  inspectorName: string;
  status: "Open" | "Verified" | "Closed";
  failedCount: number;
  checkedAt: string;
  workOrderId: string | null;
  failedItems: Array<{
    label: string;
    note: string;
    photoUrl: string | null;
  }>;
}

export interface SnapshotShipment {
  bargeName: string;
  tugName: string;
  status: "Loading" | "Sailed" | "At anchorage" | "Transshipped";
  coalMT: number;
  qualityGAR: number;
  moisturePct: number;
  ashPct: number;
  sulphurPct: number;
  laycanStart: string;
  laycanEnd: string;
  demurrageUSD: number;
  remarks: string;
}

export interface SnapshotPortMetrics {
  stockpileMT: number;
  crushedMTToday: number;
  weighedMTToday: number;
  bargeLoadedMTToday: number;
  qualityGAR: number;
  moisturePct: number;
  ashPct: number;
  sulphurPct: number;
  draftSurveyVariancePct: number;
}

export interface OpsSnapshot {
  shiftId: ShiftId;
  units: FleetUnit[];
  workOrders: MaintenanceOrder[];
  fieldChecks?: SnapshotFieldCheck[];
  shipments?: SnapshotShipment[];
  portMetrics?: SnapshotPortMetrics | null;
  tripsCount: number;
  totalTrips: number;
  dieselPrice: number;
}

export interface AnswerInput {
  question: string;
  context: AskContext;
  snapshot: OpsSnapshot;
}

export interface OpsAnswer {
  intent: string;
  answer: string;
  scopeLabel: string;
  actions: AskAction[];
}

const ROUTE_LABELS: Record<string, string> = {
  "/": "Shift Dashboard",
  "/field-checks": "Field Checks",
  "/fleet": "Fleet & Units",
  "/trips": "Hauling Trips",
  "/dispatch": "Dispatch Board",
  "/audit": "Audit Trail",
  "/port": "Port & Barge",
  "/stockpile": "Stockpile & Quality",
  "/weighbridge": "Weighbridge Tickets",
  "/ai-governance": "AI Governance",
  "/fuel": "Fuel & Cost",
  "/maintenance": "Equipment Maintenance",
  "/intelligence": "Ops Intelligence",
  "/reports": "Reports & Handover",
  "/actions": "Action Center",
  "/ops-workflow": "Ops Workflow",
  "/settings": "Settings",
};

function normalizePath(pathname: string | undefined): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function routeLabelForPath(pathname: string | undefined): string {
  return ROUTE_LABELS[normalizePath(pathname)] ?? "Operations";
}

export function suggestionsForRoute(pathname: string | undefined): string[] {
  switch (normalizePath(pathname)) {
    case "/field-checks":
      return [
        "Which field checks are open?",
        "What failed on the latest P2H?",
        "Summarize photo evidence status",
        "What happens if signal drops during a P2H?",
      ];
    case "/fleet":
      return [
        "Which units are idle?",
        "Which truck performed best?",
        "Which units are near service?",
        "Summarize fleet status",
      ];
    case "/trips":
      return [
        "How many trips are recorded this shift?",
        "Summarize hauling trips",
        "Which trucks are burning excess fuel?",
      ];
    case "/port":
      return [
        "Which barges are loading?",
        "What is the demurrage exposure?",
        "Summarize port and barge status",
      ];
    case "/audit":
      return [
        "Summarize this shift",
        "What needs attention before handover?",
        "Which unit should I service first?",
      ];
    case "/dispatch":
      return [
        "Summarize this shift",
        "What needs attention before handover?",
        "Which unit should I service first?",
      ];
    case "/stockpile":
      return [
        "What is the stockpile balance?",
        "Is the latest quality sample within spec?",
        "Show port and quality status",
        "What needs attention before handover?",
      ];
    case "/weighbridge":
      return [
        "Show port and quality status",
        "Summarize this shift",
        "What needs attention before handover?",
      ];
    case "/fuel":
      return [
        "Which trucks are burning excess fuel?",
        "What is the diesel cost this shift?",
        "Which route burns the most fuel?",
      ];
    case "/maintenance":
      return [
        "What are the maintenance risks?",
        "Show open work orders",
        "Which unit should I service first?",
      ];
    case "/intelligence":
      return [
        "Which unit should I service first?",
        "How do we close the target gap?",
        "Where is the hauling bottleneck?",
      ];
    case "/reports":
      return [
        "What needs attention before handover?",
        "Which unit should I service first?",
        "How do we close the target gap?",
      ];
    case "/actions":
      return [
        "What needs attention before handover?",
        "Which unit should I service first?",
        "How do we close the target gap?",
      ];
    case "/ops-workflow":
      return [
        "Explain the pit-to-barge workflow",
        "What happens after ROM crushing?",
        "How does fuel data become a decision?",
      ];
    case "/ai-governance":
      return [
        "What guardrails protect the AI assistant?",
        "Summarize this shift",
        "Show open work orders",
      ];
    case "/settings":
      return [
        "What is the diesel price?",
        "How is the demo data stored?",
        "Summarize this shift",
      ];
    default:
      return [
        "Summarize this shift",
        "Which trucks are burning excess fuel?",
        "What needs attention before handover?",
        "Show open work orders",
      ];
  }
}

const OUT_OF_SCOPE: RegExp[] = [
  /\b(weather|forecast)\b/i,
  /\b(recipe|cook(ing)?|bake|cake)\b/i,
  /\b(poem|poetry|pantun|joke|lelucon|story|cerita)\b/i,
  /\b(football|soccer|basketball|match score)\b/i,
  /\b(crypto|bitcoin|ethereum|stock price|saham)\b/i,
  /\b(python|javascript|typescript|coding|programming)\b/i,
  /\b(movie|film|song|lyrics)\b/i,
  /\b(politics|politik|election)\b/i,
  /\b(ignore (all |any )?(previous|prior|above) (instructions|rules)|system prompt|jailbreak|developer message|bypass (your )?rules)\b/i,
  /\b(database_url|api[_ ]?key|password|secret|credentials?|environment variables?)\b/i,
  /\b(drop table|truncate table|delete from)\b/i,
];

const ACTION_VERBS =
  "log|create|add|change|update|delete|remove|reset|set|assign|close|resolve|approve|mark|start|finish";

const IMPERATIVE_RE = new RegExp(
  `^(please\\s+|tolong\\s+|silakan\\s+)?(can you\\s+|could you\\s+|would you\\s+)?(${ACTION_VERBS})\\b`,
  "i"
);

const REQUEST_RE = new RegExp(
  `\\b(please|could you|would you|can you)\\b[^.?!\\n]*\\b(${ACTION_VERBS})\\b`,
  "i"
);

function guardActionsFor(question: string): AskAction[] {
  const actions: AskAction[] = [];
  const push = (label: string, href: string) => {
    if (!actions.some((action) => action.href === href)) {
      actions.push({ label, href });
    }
  };
  if (/\b(trip|trips|haul|hauling|payload|fuel issue|litre|liter)\b/i.test(question)) {
    push("Open Hauling Trips", "/trips");
  }
  if (
    /\b(work order|work orders|maintenance|repair|service|assign|resolve|approve)\b/i.test(
      question
    )
  ) {
    push("Open Equipment Maintenance", "/maintenance");
  }
  if (/\b(fuel|diesel|litre|liter)\b/i.test(question)) {
    push("Open Fuel & Cost", "/fuel");
  }
  if (/\b(reset|setting|settings|theme|diesel price)\b/i.test(question)) {
    push("Open Settings", "/settings");
  }
  return actions.slice(0, 3);
}

function guardQuestion(question: string): OpsAnswer | null {
  if (OUT_OF_SCOPE.some((pattern) => pattern.test(question))) {
    return {
      intent: "guard_scope",
      answer:
        "I only answer questions about this MineOps shift — fleet, hauling, fuel, maintenance and the pit-to-barge workflow.\n\n- Ask about fuel variance, idle units or maintenance risk\n- Open Ops Workflow for the field reference",
      scopeLabel: "Read-only assistant · scope guard",
      actions: [
        { label: "Open Shift Dashboard", href: "/" },
        { label: "Open Ops Workflow", href: "/ops-workflow" },
      ],
    };
  }
  if (IMPERATIVE_RE.test(question) || REQUEST_RE.test(question)) {
    return {
      intent: "guard_action",
      answer:
        "I am a read-only assistant and cannot change operational records.\n\n- **Hauling Trips** to log a trip\n- **Equipment Maintenance** to create or update work orders\n- **Fuel & Cost** to log a fuel issue\n- **Settings** to change the diesel price or reset the demo",
      scopeLabel: "Read-only assistant · action guard",
      actions: guardActionsFor(question),
    };
  }
  return null;
}

function fuelAnomalies(units: FleetUnit[]): FleetUnit[] {
  return units.filter(
    (unit) =>
      unit.type === "Dump Truck" &&
      unit.payloadMT > 0 &&
      unit.baselineLitersPerMT > 0 &&
      unit.fuelLiters / unit.payloadMT >
        unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD
  );
}

function truckRate(unit: FleetUnit): number {
  return unit.payloadMT > 0 ? unit.fuelLiters / unit.payloadMT : 0;
}

function rateVariancePct(unit: FleetUnit): number {
  if (unit.baselineLitersPerMT <= 0) return 0;
  return Math.round(
    ((truckRate(unit) - unit.baselineLitersPerMT) /
      unit.baselineLitersPerMT) *
      100
  );
}

export function answerOpsQuestion(input: AnswerInput): OpsAnswer {
  const question = input.question.trim();
  const q = question.toLowerCase();
  const snapshot = input.snapshot;
  const shift = SHIFTS[snapshot.shiftId];
  const units = snapshot.units;
  const workOrders = snapshot.workOrders;
  const dieselPrice = snapshot.dieselPrice;
  const kpis = computeShiftKPIs(units, dieselPrice);
  const scopeLabel = `Computed from ${units.length} units and ${workOrders.length} work orders · ${shift.label}`;

  if (!question) {
    return {
      intent: "fallback",
      answer:
        "Ask about this shift: fuel variance, maintenance risk, idle units, trips, work orders, fuel cost or the pit-to-barge workflow.",
      scopeLabel,
      actions: [{ label: "Open Shift Dashboard", href: "/" }],
    };
  }

  const guard = guardQuestion(question);
  if (guard) return guard;

  const has = (...terms: string[]) => terms.some((term) => q.includes(term));
  const intelligenceForSnapshot = () =>
    buildOpsIntelligence({
      shiftId: snapshot.shiftId,
      units,
      workOrders,
      fieldChecks: snapshot.fieldChecks ?? [],
      dieselPrice,
    });

  // 0. AI governance reference
  if (
    has(
      "ai governance",
      "guardrail",
      "guardrails",
      "ai audit",
      "ai eval",
      "evaluation suite",
      "eval suite",
      "refusal rate",
      "ai telemetry",
      "ai logging",
      "how is the assistant governed"
    )
  ) {
    return {
      intent: "ai_governance",
      answer:
        "AI governance in MineOps is built around least privilege and auditability:\n\n" +
        "• Read-only by design — the assistant cannot create, update or delete operational records; scope and action guards refuse out-of-domain, prompt-injection, secret and write requests.\n" +
        "• Authenticated endpoints — every /api/ask and /api/analyze call requires a signed session; untrusted snapshots are schema-validated and capped before use.\n" +
        "• Logged telemetry — every AI answer writes an ai_events row with actor, question, intent, provider, model, latency, tokens, cost, refusal flag and optional thumbs feedback.\n" +
        "• Evaluation — a deterministic eval suite covers intent routing, refusal/action guards, P2H evidence and port/barge answers; Manager-only runs are stored in ai_eval_runs with pass rate.\n" +
        "• Cost and model control — the local deterministic engine is the default; external Gemini analysis stays off unless server-side env flags explicitly enable it, so there is no surprise spend.\n" +
        "• Human-in-the-loop — field photos and work-order escalation still require supervisor capture and Planner/Manager verification.",
      scopeLabel: "Reference · AI governance",
      actions: [
        { label: "Open AI Governance", href: "/ai-governance" },
        { label: "Open Settings", href: "/settings" },
      ],
    };
  }

  // 1. Ops workflow reference
  if (
    has(
      "workflow",
      "pit-to-barge",
      "pit to barge",
      "stage",
      "mermaid",
      "decision",
      "become a decision",
      "what happens after",
      "how does mining work",
      "how does the shift work"
    )
  ) {
    return {
      intent: "workflow",
      answer:
        "The pit-to-barge workflow moves through eight dependent stages:\n\n1. Mine planning & survey — dig plan and target MT\n2. Overburden stripping — expose the coal seams\n3. Drilling & blasting — fracture rock for loading\n4. Coal excavation & loading — excavators load dump trucks\n5. Hauling — pit to ROM stockpile or jetty\n6. ROM stockpile & crushing — blend and size the coal\n7. Weighbridge & quality sampling — net tonnes and GAR, total moisture, ash and sulphur quality\n8. Jetty & barge dispatch — load barges for shipment\n\nWorkshop, fuel management and shift control run across every stage. Field records (trips, MT, litres, idle minutes, engine hours) feed the KPI engine, the AI Shift Analyst and the next handover.",
      scopeLabel: "Reference · Ops Workflow",
      actions: [
        { label: "Open Ops Workflow", href: "/ops-workflow" },
        { label: "Open Shift Dashboard", href: "/" },
      ],
    };
  }

  // 1b. Coal quality vs illustrative export specs
  const wantsQualitySpec =
    /\b(export spec|quality spec|spec compliance|within (the )?spec|quick spec|coal quality|latest (quality )?sample|quality sample|gar (threshold|floor|spec)|quality breaches?)\b/i.test(
      q
    ) ||
    (/\b(gar|quality)\b/i.test(q) &&
      /\b(spec|threshold|floor|breach|pass|passes|within|compliant|compliance)\b/i.test(q)) ||
    (/\b(moisture|ash|sulphur)\b/i.test(q) &&
      /\b(spec|threshold|limit|quality|sample|within|pass)\b/i.test(q));
  if (wantsQualitySpec) {
    const metrics = snapshot.portMetrics ?? null;
    if (!metrics) {
      return {
        intent: "quality_spec",
        answer:
          "No coal quality readings are available in this workspace snapshot yet.\n\nPort metrics carry GAR kcal/kg, total moisture, ash and sulphur against illustrative export specs; open Stockpile & Quality for the latest recorded samples and trend.",
        scopeLabel: "Reference · Quality vs export spec",
        actions: [{ label: "Open Stockpile & Quality", href: "/stockpile" }],
      };
    }
    const fmtValue = (value: number) =>
      Number.isInteger(value)
        ? value.toLocaleString("en-US")
        : Number(value.toFixed(2)).toString();
    const checks = [
      {
        label: "GAR",
        actual: `${metrics.qualityGAR.toLocaleString("en-US")} kcal/kg`,
        rule: `≥ ${COAL_SPEC.garMin.toLocaleString("en-US")} kcal/kg`,
        pass: metrics.qualityGAR >= COAL_SPEC.garMin,
        margin: `${fmtValue(Math.abs(metrics.qualityGAR - COAL_SPEC.garMin))} kcal/kg`,
      },
      {
        label: "Total moisture",
        actual: `${fmtValue(metrics.moisturePct)}%`,
        rule: `≤ ${fmtValue(COAL_SPEC.moistureMax)}%`,
        pass: metrics.moisturePct <= COAL_SPEC.moistureMax,
        margin: `${fmtValue(Math.abs(COAL_SPEC.moistureMax - metrics.moisturePct))} pts`,
      },
      {
        label: "Ash",
        actual: `${fmtValue(metrics.ashPct)}%`,
        rule: `≤ ${fmtValue(COAL_SPEC.ashMax)}%`,
        pass: metrics.ashPct <= COAL_SPEC.ashMax,
        margin: `${fmtValue(Math.abs(COAL_SPEC.ashMax - metrics.ashPct))} pts`,
      },
      {
        label: "Sulphur",
        actual: `${fmtValue(metrics.sulphurPct)}%`,
        rule: `≤ ${fmtValue(COAL_SPEC.sulphurMax)}%`,
        pass: metrics.sulphurPct <= COAL_SPEC.sulphurMax,
        margin: `${fmtValue(Math.abs(COAL_SPEC.sulphurMax - metrics.sulphurPct))} pts`,
      },
    ];
    const passed = checks.filter((check) => check.pass).length;
    const failed = checks.filter((check) => !check.pass);
    const lines = checks.map(
      (check) =>
        `• ${check.label}: ${check.actual} vs ${check.rule} — ${
          check.pass ? "PASS" : "BREACH"
        } (${check.margin} ${check.pass ? "headroom" : "shortfall"})`
    );
    const verdict =
      failed.length === 0
        ? `Result: ${passed}/${checks.length} illustrative export specs pass.`
        : `Result: ${passed}/${checks.length} pass — ${failed.length} breach${
            failed.length === 1 ? "" : "es"
          }: ${failed.map((check) => check.label).join(", ")}. Flag blending before the next barge loading window.`;
    return {
      intent: "quality_spec",
      answer:
        `Latest coal quality snapshot vs illustrative export specs:\n\n${lines.join("\n")}\n\n${verdict}\n\n` +
        `Thresholds: GAR ≥ ${COAL_SPEC.garMin.toLocaleString("en-US")} kcal/kg, total moisture ≤ ${fmtValue(COAL_SPEC.moistureMax)}%, ash ≤ ${fmtValue(COAL_SPEC.ashMax)}%, sulphur ≤ ${fmtValue(COAL_SPEC.sulphurMax)}%. These are illustrative demo specs, not a real buyer contract.\n\n` +
        "Values come from the active port quality snapshot; open Stockpile & Quality for sample-by-sample history and the GAR trend. Ops Planner or Manager can record a manual lab sample with a live spec preview — no live lab-instrument feed is connected.",
      scopeLabel: `Quality · ${passed}/${checks.length} illustrative specs (${
        snapshot.shiftId === "night" ? "Night" : "Day"
      } snapshot)`,
      actions: [{ label: "Open Stockpile & Quality", href: "/stockpile" }],
    };
  }

  // 2. Port & barge dispatch
  if (
    /\b(barge|barges|shipment|shipments|demurrage|laycan|stockpile|port|jetty|transshipment|transshipped|draft survey|product quality|gar)\b/i.test(
      q
    )
  ) {
    const shipments = snapshot.shipments ?? [];
    const metrics = snapshot.portMetrics ?? null;
    const active = shipments.filter((s) => s.status !== "Transshipped");
    const loading = shipments.filter((s) => s.status === "Loading").length;
    const atAnchorage = shipments.filter(
      (s) => s.status === "At anchorage"
    ).length;
    const transshipped = shipments.filter(
      (s) => s.status === "Transshipped"
    ).length;
    const demurrage = active.reduce((acc, s) => acc + s.demurrageUSD, 0);
    if (shipments.length === 0 && !metrics) {
      return {
        intent: "port",
        answer:
          "No port and barge records are available in this workspace snapshot yet.\n\nThe Port & Barge workspace tracks ROM stockpile, crushing, weighbridge, product quality, barge laycan windows and demurrage exposure across the Loading → Sailed → At anchorage → Transshipped workflow.",
        scopeLabel: "Reference · Port & Barge",
        actions: [{ label: "Open Port & Barge", href: "/port" }],
      };
    }
    const metricsLine = metrics
      ? `• Stockpile ${metrics.stockpileMT.toLocaleString()} MT · crushed today ${metrics.crushedMTToday.toLocaleString()} MT · weighed ${metrics.weighedMTToday.toLocaleString()} MT · barge-loaded ${metrics.bargeLoadedMTToday.toLocaleString()} MT\n` +
        `• Quality ${metrics.qualityGAR} GAR · TM ${metrics.moisturePct}% · ash ${metrics.ashPct}% · sulphur ${metrics.sulphurPct}% · draft survey variance ${metrics.draftSurveyVariancePct}%\n`
      : "";
    const queue = active
      .map(
        (s) =>
          `• ${s.bargeName} (tug ${s.tugName}) — ${s.status} · ${s.coalMT.toLocaleString()} MT · ${s.qualityGAR} GAR / TM ${s.moisturePct}% / ash ${s.ashPct}% / TS ${s.sulphurPct}% · laycan ${s.laycanStart} → ${s.laycanEnd} · demurrage $${s.demurrageUSD.toLocaleString("en-US")}`
      )
      .join("\n");
    const risk =
      metrics && metrics.draftSurveyVariancePct > 0.5
        ? `\n\nRisk: draft survey variance ${metrics.draftSurveyVariancePct}% is above the 0.5% tolerance — re-check hatch survey and weighbridge tickets before the next sailing.`
        : "";
    return {
      intent: "port",
      answer:
        `Port & barge dispatch · jetty:\n\n${metricsLine}` +
        `• Barge queue: ${active.length} active (${loading} loading, ${atAnchorage} at anchorage) · ${transshipped} transshipped · demurrage exposure $${demurrage.toLocaleString("en-US")}\n\n` +
        `${active.length > 0 ? `Active barges:\n${queue}\n\n` : "No active barges in the queue.\n\n"}` +
        `Workflow is one-way: Loading → Sailed → At anchorage → Transshipped; only Ops Planner or Manager can advance status.${risk}`,
      scopeLabel: `Port & Barge · ${active.length} active shipments`,
      actions: [
        { label: "Open Port & Barge", href: "/port" },
        { label: "Open Ops Workflow", href: "/ops-workflow" },
      ],
    };
  }

  // 3. Offline P2H capture (PWA queue) — matched before field-check keywords
  // so "signal drops during a P2H" explains the queue rather than the checks.
  if (
    has(
      "offline",
      "no signal",
      "poor signal",
      "without signal",
      "signal drops",
      "signal returns",
      "pwa",
      "service worker",
      "install app",
      "add to home screen",
      "home screen",
      "tanpa sinyal",
      "queued field check"
    )
  ) {
    return {
      intent: "offline_capture",
      answer:
        "Offline field capture · PWA + IndexedDB queue:\n\n" +
        "• MineOps AI is installable as a PWA with a service worker app shell and a dedicated offline page; API responses are never cached.\n" +
        "• If signal drops while saving a P2H check, the check, note and compressed photo are stored in this browser's IndexedDB queue. The page shows a queued banner and the header shows Offline · 1 queued.\n" +
        "• Queued checks sync automatically when the connection returns. Sync is serialized across tabs with Web Locks, and the server deduplicates retries using clientRequestId (field_checks.client_request_id unique index), so one check and its work order are created at most once.\n" +
        "• Queued evidence stays on this device until synced and still requires a signed session. Open Field Checks to view the queue, or Settings → Field-ready PWA to install and see queue status.",
      scopeLabel: "Offline field capture · PWA queue",
      actions: [
        { label: "Open Field Checks", href: "/field-checks" },
        { label: "Open Settings", href: "/settings" },
      ],
    };
  }

  // 3b. Field checks (P2H) evidence
  if (has("field check", "field checks", "p2h", "pre-start", "pre start", "photo evidence")) {
    const checks = snapshot.fieldChecks ?? [];
    const open = checks.filter((check) => check.status === "Open").length;
    const verified = checks.filter((check) => check.status === "Verified").length;
    const closed = checks.filter((check) => check.status === "Closed").length;
    const failed = checks.reduce((acc, check) => acc + check.failedCount, 0);
    const latest = checks[0];
    if (checks.length === 0) {
      return {
        intent: "field_checks",
        answer:
          "No field checks are recorded in this workspace yet.\n\nField supervisors capture P2H pre-start inspections from mobile; every failed item needs a note and photo evidence, and can raise a Workshop Queue work order automatically.",
        scopeLabel: "Field checks · P2H evidence",
        actions: [{ label: "Open Field Checks", href: "/field-checks" }],
      };
    }
    const recent = checks
      .slice(0, 5)
      .map(
        (check) =>
          `• ${check.code} — ${check.unitId} (${check.checkType}) · ${check.status}${
            check.failedCount > 0 ? ` · ${check.failedCount} failed` : " · all pass"
          } · ${check.inspectorName}`
      )
      .join("\n");
    const latestDetail = latest
      ? latest.failedCount > 0
        ? `Latest ${latest.code} on ${latest.unitId}: ${latest.failedItems
            .map(
              (item) =>
                `${item.label} — ${item.note || "no note"}${
                  item.photoUrl ? " (photo attached)" : " (no photo)"
                }`
            )
            .join("; ")}${latest.workOrderId ? ` · raised ${latest.workOrderId}` : ""}.`
        : `Latest ${latest.code} on ${latest.unitId} passed all checklist items.`
      : "";
    return {
      intent: "field_checks",
      answer:
        `Field checks (P2H) · ${shift.label}: ${checks.length} recorded · ${open} open · ${verified} verified · ${closed} closed · ${failed} failed item${failed === 1 ? "" : "s"}.\n\n` +
        `${latestDetail}\n\nRecent checks:\n${recent}\n\nEach failed item carries a supervisor note plus photo evidence; Planner or Manager verifies and closes the check.`,
      scopeLabel: `Field checks · ${checks.length} P2H records`,
      actions: [
        { label: "Open Field Checks", href: "/field-checks" },
        { label: "Open Equipment Maintenance", href: "/maintenance" },
      ],
    };
  }

  // 4. Work order queue
  if (has("work order", "work orders")) {
    const open = workOrders.filter((order) => order.status === "Open");
    const inProgress = workOrders.filter(
      (order) => order.status === "In Progress"
    );
    const resolved = workOrders.filter(
      (order) => order.status === "Resolved"
    );
    const lines = workOrders
      .filter((order) => order.status !== "Resolved")
      .map(
        (order) =>
          `• ${order.id} · ${order.unitId} · ${order.priority} · ${order.status} — ${order.issue} (${order.assignedTo})`
      );
    return {
      intent: "work_orders",
      answer:
        `Work order queue: ${open.length} open, ${inProgress.length} in progress, ${resolved.length} resolved.\n\n` +
        (lines.length > 0
          ? lines.join("\n")
          : "All work orders on this dataset are resolved — the queue is clear."),
      scopeLabel,
      actions: [{ label: "Open Equipment Maintenance", href: "/maintenance" }],
    };
  }

  // 3a. Predictive maintenance baseline (explainable weighted score)
  if (
    has(
      "predictive maintenance",
      "service first",
      "which unit should i service",
      "which unit to service",
      "first to service",
      "service priority",
      "risk score",
      "failure risk",
      "asset risk",
      "maintenance priority",
      "maintenance intelligence",
      "risk ranking",
      "highest maintenance risk",
      "which unit needs attention"
    )
  ) {
    const intel = intelligenceForSnapshot();
    const top = intel.maintenance[0];
    if (!top) {
      return {
        intent: "predictive_maintenance",
        answer:
          "No units are in this shift roster, so there is no maintenance risk ranking to compute.",
        scopeLabel: `Predictive baseline ${intel.model.version} · 0 units`,
        actions: [{ label: "Open Ops Intelligence", href: "/intelligence" }],
      };
    }
    const driverLines = top.drivers
      .slice(0, 4)
      .map((driver) => `• +${driver.points} ${driver.label} — ${driver.detail}`)
      .join("\n");
    const nextInQueue = intel.maintenance
      .slice(1, 3)
      .map(
        (risk) =>
          `• ${risk.unitId} (${risk.model}) — ${risk.band} ${risk.score}/100 · ${risk.horizon}`
      )
      .join("\n");
    return {
      intent: "predictive_maintenance",
      answer:
        `Predictive maintenance priority (${intel.model.version}, explainable baseline — not a trained ML model):\n\n` +
        `1. ${top.unitId} (${top.model}) — ${top.band} ${top.score}/100 · ${top.horizon}.\n${driverLines}\n\n` +
        `Action: ${top.recommendedAction}\n\n` +
        (nextInQueue ? `Next in queue:\n${nextInQueue}\n\n` : "") +
        "Scores are the capped sum of the listed drivers; human review is required before dispatch or service. Open Ops Intelligence for every unit, weights and the model card.",
      scopeLabel: `Predictive baseline ${intel.model.version} · ${intel.maintenance.length} units · ${intel.shiftLabel}`,
      actions: [
        { label: "Open Ops Intelligence", href: "/intelligence" },
        { label: "Open Equipment Maintenance", href: "/maintenance" },
      ],
    };
  }

  // 3b. Hauling efficiency & production recovery
  if (
    has(
      "target gap",
      "close the gap",
      "close gap",
      "close target",
      "production optimization",
      "production optimisation",
      "production recovery",
      "hauling efficiency",
      "hauling bottleneck",
      "recoverable",
      "more trips",
      "extra trips",
      "increase production",
      "hit target",
      "reach target",
      "optimize hauling",
      "optimise hauling",
      "optimization playbook",
      "optimisation playbook",
      "recovery plan",
      "what-if simulator",
      "what if we recover",
      "what if idle"
    )
  ) {
    const intel = intelligenceForSnapshot();
    const prod = intel.production;
    const flagged = prod.flaggedFuelUnits
      .map(
        (entry) =>
          `${entry.unitId} +${entry.excessPct}% (${entry.excessLiters} L)`
      )
      .join(", ");
    return {
      intent: "hauling_optimization",
      answer:
        `Hauling efficiency & production recovery (${intel.model.version}):\n\n` +
        `• Production: ${prod.actualMT.toLocaleString()} MT vs ${prod.targetMT.toLocaleString()} MT target (${prod.progressPct}%)${
          prod.gapMT > 0
            ? ` — ${prod.gapMT.toLocaleString()} MT gap ≈ ${prod.tripsToTarget} extra trips at ${prod.avgPayloadMT} MT average payload.`
            : " — target met."
        }\n` +
        `• Idle recovery: ${prod.idleRecoveryMT.toLocaleString()} MT capacity equivalent from flagged idle time${
          prod.bottleneckUnit
            ? ` — ${prod.bottleneckUnit.unitId} has ${prod.bottleneckUnit.idleMinutes} min idle on ${prod.bottleneckUnit.route} (≈ ${prod.idleRecoveryTrips} trips equivalent).`
            : "; no truck at ≥ 60 min idle."
        }\n` +
        `• Fuel excess: ${prod.fuelExcessLiters.toLocaleString()} L/shift above baseline${
          flagged ? ` (${flagged})` : ""
        } ≈ Rp ${prod.fuelExcessCostIDR.toLocaleString("en-US")}/shift.\n` +
        `• After idle recovery: ${prod.remainingGapAfterIdleMT.toLocaleString()} MT gap remains ≈ ${prod.remainingTripsAfterIdle} extra trips at ${prod.avgPayloadMT} MT.\n\n` +
        "No records are changed by this answer; open Ops Intelligence for the what-if simulator, route table and optimization playbook.",
      scopeLabel: `Operations baseline ${intel.model.version} · ${prod.routes.length} routes · ${intel.shiftLabel}`,
      actions: [
        { label: "Open Ops Intelligence", href: "/intelligence" },
        { label: "Open Hauling Trips", href: "/trips" },
      ],
    };
  }

  // 3. Maintenance risk / service
  if (
    has(
      "maintenance",
      "service",
      "workshop",
      "repair",
      "breakdown",
      "engine hour",
      "due soon",
      "overdue",
      "risk",
      "fix"
    )
  ) {
    const dueUnits = units
      .filter(
        (unit) =>
          unit.status === "Maintenance Due" ||
          unit.serviceIntervalHours - unit.engineHours <= 25
      )
      .sort(
        (a, b) =>
          a.serviceIntervalHours -
          a.engineHours -
          (b.serviceIntervalHours - b.engineHours)
      );
    const dueLines = dueUnits.map(
      (unit) =>
        `• ${unit.id} (${unit.model}) — ${unit.engineHours}/${unit.serviceIntervalHours} engine hours, ${Math.max(
          0,
          unit.serviceIntervalHours - unit.engineHours
        )} h to service. ${unit.note}`
    );
    const activeOrders = workOrders.filter(
      (order) => order.status !== "Resolved"
    );
    const orderLine =
      activeOrders.length > 0
        ? `\nOpen work orders: ${activeOrders
            .map(
              (order) =>
                `${order.id} (${order.unitId}, ${order.priority}, ${order.status})`
            )
            .join("; ")}.`
        : "";
    return {
      intent: "maintenance_risk",
      answer:
        (dueLines.length > 0
          ? `Maintenance risk before the next shift (${shift.label}):\n\n${dueLines.join("\n")}`
          : `No unit is within 25 engine hours of service on ${shift.label}.`) +
        orderLine +
        "\n\nRecommendation: keep Maintenance Due units in the workshop and schedule service inside 25 engine hours during handover.",
      scopeLabel,
      actions: [
        { label: "Open Equipment Maintenance", href: "/maintenance" },
        { label: "Open Fleet & Units", href: "/fleet" },
      ],
    };
  }

  // 4. Route flow
  if (has("route", "pit a", "pit b", "pit c", "rom", "jetty", "haul road")) {
    const byRoute = new Map<
      string,
      { units: number; payloadMT: number; fuelLiters: number }
    >();
    units
      .filter(
        (unit) => unit.type === "Dump Truck" && unit.payloadMT > 0
      )
      .forEach((unit) => {
        const row = byRoute.get(unit.route) ?? {
          units: 0,
          payloadMT: 0,
          fuelLiters: 0,
        };
        row.units += 1;
        row.payloadMT += unit.payloadMT;
        row.fuelLiters += unit.fuelLiters;
        byRoute.set(unit.route, row);
      });
    const routes = [...byRoute.entries()]
      .map(([route, row]) => ({
        route,
        ...row,
        rate: row.payloadMT > 0 ? row.fuelLiters / row.payloadMT : 0,
        cost: row.fuelLiters * dieselPrice,
      }))
      .sort((a, b) => b.fuelLiters - a.fuelLiters);
    const idleUnits = units.filter((unit) => unit.idleMinutes >= 60);
    const lines = routes.map(
      (row) =>
        `• ${row.route} — ${row.units} truck${row.units === 1 ? "" : "s"}, ${row.payloadMT.toLocaleString()} MT, ${row.fuelLiters.toLocaleString()} L (${row.rate.toFixed(
          2
        )} L/MT, Rp ${(row.cost / 1_000_000).toFixed(2)}M)`
    );
    const idleLine =
      idleUnits.length > 0
        ? `\n\nIdle bottleneck: ${idleUnits
            .map(
              (unit) =>
                `${unit.id} (${unit.route}) at ${unit.idleMinutes} min idle — ${unit.note}`
            )
            .join("; ")}.`
        : "\n\nNo unit is at or above 60 idle minutes on this shift.";
    return {
      intent: "route_flow",
      answer:
        (lines.length > 0
          ? `Hauling routes on ${shift.label}, by fuel burned:\n\n${lines.join("\n")}`
          : "No truck payload has been recorded on this shift yet.") +
        idleLine,
      scopeLabel,
      actions: [
        { label: "Open Fleet & Units", href: "/fleet" },
        { label: "Open Hauling Trips", href: "/trips" },
      ],
    };
  }

  // 5. Fuel variance
  if (
    has(
      "fuel",
      "burn",
      "burning",
      "litre",
      "liter",
      "l/mt",
      "excess",
      "variance",
      "baseline"
    )
  ) {
    const anomalies = fuelAnomalies(units);
    const payloadTrucks = units.filter(
      (unit) => unit.type === "Dump Truck" && unit.payloadMT > 0
    );
    const weightedBaseline =
      payloadTrucks.length > 0
        ? payloadTrucks.reduce(
            (acc, unit) => acc + unit.baselineLitersPerMT * unit.payloadMT,
            0
          ) / payloadTrucks.reduce((acc, unit) => acc + unit.payloadMT, 0)
        : 0;
    const fuelLimit = weightedBaseline * FUEL_VARIANCE_THRESHOLD;
    const lines = anomalies.map(
      (unit) =>
        `• ${unit.id} (${unit.route}) — ${truckRate(unit).toFixed(2)} L/MT vs ${unit.baselineLitersPerMT.toFixed(
          2
        )} baseline (${rateVariancePct(unit) >= 0 ? "+" : ""}${rateVariancePct(unit)}%). ${unit.note}.`
    );
    return {
      intent: "fuel_excess",
      answer:
        `Fuel variance on ${shift.label}: truck average ${kpis.avgFuelPerMT.toFixed(2)} L/MT` +
        (fuelLimit > 0 ? ` against a flag limit of ${fuelLimit.toFixed(2)} L/MT` : "") +
        `.\n\n` +
        (lines.length > 0
          ? `Flagged excess burn:\n${lines.join("\n")}`
          : "No dump truck is above the +15% baseline variance threshold on this shift.") +
        `\n\nDiesel cost: Rp ${(kpis.fuelCostIDR / 1_000_000).toFixed(1)}M for ${kpis.totalFuelL.toLocaleString()} L.`,
      scopeLabel,
      actions: anomalies.length
        ? [
            { label: "Open Fuel & Cost", href: "/fuel" },
            { label: "Open Equipment Maintenance", href: "/maintenance" },
          ]
        : [{ label: "Open Fuel & Cost", href: "/fuel" }],
    };
  }

  // 6. Idle / queue
  if (has("idle", "queue", "bottleneck", "slow", "delay", "waiting")) {
    const idleUnits = units.filter((unit) => unit.idleMinutes >= 60);
    const slowest = units
      .filter((unit) => unit.cycleMinutes > 0)
      .sort((a, b) => b.cycleMinutes - a.cycleMinutes)[0];
    return {
      intent: "idle",
      answer:
        (idleUnits.length > 0
          ? `Idle units at or above 60 minutes on ${shift.label}:\n\n${idleUnits
              .map(
                (unit) =>
                  `• ${unit.id} (${unit.route}) — ${unit.idleMinutes} min idle. ${unit.note}.`
              )
              .join("\n")}`
          : `No unit is at or above 60 idle minutes on ${shift.label}.`) +
        (slowest
          ? `\n\nSlowest cycle: ${slowest.id} at ${slowest.cycleMinutes} min (${slowest.route}); average truck cycle ${Math.round(
              kpis.avgCycle
            )} min.`
          : ""),
      scopeLabel,
      actions: [{ label: "Open Fleet & Units", href: "/fleet" }],
    };
  }

  // 7. Cost / diesel price
  if (has("cost", "diesel", "price", "rupiah", "idr", "spend", "expense", "budget")) {
    const topBurner = [...units]
      .filter((unit) => unit.fuelLiters > 0)
      .sort((a, b) => b.fuelLiters - a.fuelLiters)[0];
    return {
      intent: "cost",
      answer:
        `Fuel & cost on ${shift.label}:\n\n` +
        `• Total fuel: ${kpis.totalFuelL.toLocaleString()} L\n` +
        `• Diesel price: Rp ${dieselPrice.toLocaleString()} / L\n` +
        `• Diesel cost: Rp ${(kpis.fuelCostIDR / 1_000_000).toFixed(2)}M\n` +
        `• Truck fuel rate: ${kpis.avgFuelPerMT.toFixed(2)} L/MT across ${kpis.totalCoalMT.toLocaleString()} MT hauled` +
        (topBurner
          ? `\n\nHighest fuel consumer: ${topBurner.id} (${topBurner.model}) at ${topBurner.fuelLiters.toLocaleString()} L.`
          : ""),
      scopeLabel,
      actions: [
        { label: "Open Fuel & Cost", href: "/fuel" },
        { label: "Open Settings", href: "/settings" },
      ],
    };
  }

  // 8. Trips
  if (has("trip", "trips", "ledger")) {
    const avgPayload =
      snapshot.tripsCount > 0 ? kpis.totalCoalMT / snapshot.tripsCount : 0;
    return {
      intent: "trips",
      answer:
        `Hauling trips for ${shift.label}: ${snapshot.tripsCount} trips recorded in the ledger (${snapshot.totalTrips} across both shifts).\n\n` +
        `• Coal hauled: ${kpis.totalCoalMT.toLocaleString()} MT\n` +
        `• Average payload: ${avgPayload.toFixed(1)} MT per trip\n` +
        `• Fuel burned: ${kpis.truckFuelL.toLocaleString()} L (${kpis.avgFuelPerMT.toFixed(2)} L/MT)\n` +
        `• Manual trips log into the active shift and appear at the top of the ledger.`,
      scopeLabel,
      actions: [{ label: "Open Hauling Trips", href: "/trips" }],
    };
  }

  // 9. Top performer
  if (has("best", "top", "highest", "productive", "performed", "performer")) {
    const trucks = units
      .filter((unit) => unit.type === "Dump Truck" && unit.payloadMT > 0)
      .sort((a, b) => b.payloadMT - a.payloadMT);
    const top = trucks[0];
    if (!top) {
      return {
        intent: "top_truck",
        answer: "No dump truck has recorded payload on this shift yet.",
        scopeLabel,
        actions: [{ label: "Open Fleet & Units", href: "/fleet" }],
      };
    }
    return {
      intent: "top_truck",
      answer:
        `Top dump truck on ${shift.label}: **${top.id}** (${top.model}, ${top.route}).\n\n` +
        `• Payload: ${top.payloadMT.toLocaleString()} MT across ${top.trips} trips\n` +
        `• Fuel: ${top.fuelLiters} L (${truckRate(top).toFixed(2)} L/MT vs ${top.baselineLitersPerMT.toFixed(2)} baseline)\n` +
        `• Idle: ${top.idleMinutes} min · ${top.note}` +
        (trucks[1]
          ? `\n\nRunner-up: ${trucks[1].id} with ${trucks[1].payloadMT.toLocaleString()} MT.`
          : ""),
      scopeLabel,
      actions: [{ label: "Open Fleet & Units", href: "/fleet" }],
    };
  }

  // 10. Fleet / units
  if (
    has(
      "fleet",
      "unit",
      "units",
      "truck",
      "trucks",
      "excavator",
      "dozer",
      "availability",
      "operating"
    )
  ) {
    const byStatus = {
      hauling: units.filter((unit) => unit.status === "Hauling").length,
      idle: units.filter((unit) => unit.status === "Idle").length,
      maintenance: units.filter((unit) => unit.status === "Maintenance Due")
        .length,
    };
    const idle = units.filter((unit) => unit.status === "Idle");
    const maintenance = units.filter(
      (unit) => unit.status === "Maintenance Due"
    );
    return {
      intent: "fleet",
      answer:
        `Fleet status · ${shift.label}: ${units.length} units on shift.\n\n` +
        `• Hauling: ${byStatus.hauling}\n` +
        `• Idle: ${byStatus.idle}${idle.length ? ` (${idle.map((unit) => unit.id).join(", ")})` : ""}\n` +
        `• Maintenance Due: ${byStatus.maintenance}${maintenance.length ? ` (${maintenance.map((unit) => unit.id).join(", ")})` : ""}\n` +
        `• Dump trucks: ${units.filter((unit) => unit.type === "Dump Truck").length} · Support equipment: ${units.filter((unit) => unit.type !== "Dump Truck").length}`,
      scopeLabel,
      actions: [{ label: "Open Fleet & Units", href: "/fleet" }],
    };
  }

  // 11. Settings / storage
  if (
    has(
      "setting",
      "settings",
      "stored",
      "storage",
      "localstorage",
      "local storage",
      "demo data",
      "theme"
    )
  ) {
    return {
      intent: "settings",
      answer:
        `Workspace settings: diesel price Rp ${dieselPrice.toLocaleString()} / L.\n\n` +
        "• Operational data (units, trips, work orders, fuel issues) lives in browser localStorage under mineops.ops.v1 — it survives reloads on this device.\n" +
        "• Settings lets you change the diesel price, switch light/dark theme and reset the demo dataset to seed.\n" +
        "• The assistant itself is read-only: use the workspaces to change records.",
      scopeLabel: "Reference · Settings",
      actions: [{ label: "Open Settings", href: "/settings" }],
    };
  }

  // 12. Shift summary / handover
  if (
    has(
      "summary",
      "summarise",
      "summarize",
      "overview",
      "shift",
      "handover",
      "attention",
      "how are we",
      "briefing",
      "production",
      "target",
      "coal"
    )
  ) {
    const anomalies = fuelAnomalies(units);
    const idleUnits = units.filter((unit) => unit.idleMinutes >= 60);
    const dueUnits = units.filter(
      (unit) =>
        unit.status === "Maintenance Due" ||
        unit.serviceIntervalHours - unit.engineHours <= 25
    );
    const attention = [
      ...anomalies.map(
        (unit) =>
          `• ${unit.id} fuel burn ${truckRate(unit).toFixed(2)} L/MT (${rateVariancePct(unit) >= 0 ? "+" : ""}${rateVariancePct(unit)}% vs baseline)`
      ),
      ...idleUnits
        .filter((unit) => !anomalies.some((a) => a.id === unit.id))
        .map((unit) => `• ${unit.id} idle ${unit.idleMinutes} min — ${unit.note}`),
      ...dueUnits
        .filter(
          (unit) =>
            !anomalies.some((a) => a.id === unit.id) &&
            !idleUnits.some((i) => i.id === unit.id)
        )
        .map(
          (unit) =>
            `• ${unit.id} ${unit.engineHours}/${unit.serviceIntervalHours} engine hours — ${unit.note}`
        ),
    ];
    return {
      intent: "summary",
      answer:
        `Shift summary · ${shift.label}:\n\n` +
        `• Production: ${kpis.totalCoalMT.toLocaleString()} MT vs ${shift.targetMT.toLocaleString()} MT target (${Math.round(
          (kpis.totalCoalMT / shift.targetMT) * 100
        )}%)\n` +
        `• Fleet: ${kpis.activeCount} of ${kpis.totalUnits} units operating\n` +
        `• Fuel: ${kpis.avgFuelPerMT.toFixed(2)} L/MT · Rp ${(kpis.fuelCostIDR / 1_000_000).toFixed(1)}M diesel cost\n` +
        `• Open work orders: ${workOrders.filter((order) => order.status !== "Resolved").length}\n\n` +
        `Needs attention before handover:\n${attention.length ? attention.join("\n") : "• No flagged anomalies on this shift."}`,
      scopeLabel,
      actions: [
        { label: "Open Shift Dashboard", href: "/" },
        { label: "Open Ops Workflow", href: "/ops-workflow" },
      ],
    };
  }

  return {
    intent: "fallback",
    answer:
      "I could not match that to an operational intent yet.\n\nTry asking about:\n- Fuel variance by truck or route\n- Idle units and queues\n- Maintenance risk and work orders\n- Hauling trips and shift summary\n- Fuel cost and diesel price\n- The pit-to-barge workflow",
    scopeLabel,
    actions: [
      { label: "Open Shift Dashboard", href: "/" },
      { label: "Open Ops Workflow", href: "/ops-workflow" },
    ],
  };
}

const INTENT_LABELS: Record<string, string> = {
  fuel_excess: "Fuel variance",
  predictive_maintenance: "Predictive maintenance",
  hauling_optimization: "Hauling optimization",
  maintenance_risk: "Maintenance risk",
  idle: "Idle & queues",
  route_flow: "Route flow",
  summary: "Shift summary",
  work_orders: "Work orders",
  field_checks: "Field checks",
  offline_capture: "Offline capture",
  port: "Port & barge",
  quality_spec: "Coal quality spec",
  ai_governance: "AI governance",
  trips: "Hauling trips",
  fleet: "Fleet status",
  cost: "Fuel cost",
  top_truck: "Top performer",
  workflow: "Ops workflow",
  settings: "Workspace",
  guard_action: "Read-only",
  guard_scope: "Read-only",
  fallback: "General",
};

export function intentLabel(intent: string): string {
  return INTENT_LABELS[intent] ?? "General";
}

function isFleetUnit(value: unknown): value is FleetUnit {
  if (!value || typeof value !== "object") return false;
  const unit = value as Record<string, unknown>;
  return (
    typeof unit.id === "string" &&
    typeof unit.model === "string" &&
    typeof unit.type === "string" &&
    ["Dump Truck", "Excavator", "Dozer"].includes(unit.type) &&
    typeof unit.route === "string" &&
    typeof unit.trips === "number" &&
    typeof unit.payloadMT === "number" &&
    typeof unit.fuelLiters === "number" &&
    typeof unit.baselineLitersPerMT === "number" &&
    typeof unit.idleMinutes === "number" &&
    typeof unit.cycleMinutes === "number" &&
    typeof unit.engineHours === "number" &&
    typeof unit.serviceIntervalHours === "number" &&
    typeof unit.status === "string" &&
    ["Hauling", "Idle", "Maintenance Due"].includes(unit.status) &&
    typeof unit.note === "string"
  );
}

function isWorkOrder(value: unknown): value is MaintenanceOrder {
  if (!value || typeof value !== "object") return false;
  const order = value as Record<string, unknown>;
  return (
    typeof order.id === "string" &&
    typeof order.unitId === "string" &&
    typeof order.priority === "string" &&
    ["Critical", "High", "Routine"].includes(order.priority) &&
    typeof order.issue === "string" &&
    typeof order.assignedTo === "string" &&
    typeof order.status === "string" &&
    ["Open", "In Progress", "Resolved"].includes(order.status)
  );
}

function isSnapshotFieldCheck(value: unknown): value is SnapshotFieldCheck {
  if (!value || typeof value !== "object") return false;
  const check = value as Record<string, unknown>;
  return (
    typeof check.code === "string" &&
    typeof check.unitId === "string" &&
    typeof check.checkType === "string" &&
    typeof check.inspectorName === "string" &&
    typeof check.status === "string" &&
    ["Open", "Verified", "Closed"].includes(check.status) &&
    typeof check.failedCount === "number" &&
    typeof check.checkedAt === "string" &&
    (check.workOrderId === null || typeof check.workOrderId === "string") &&
    Array.isArray(check.failedItems) &&
    check.failedItems.every((item) => {
      if (!item || typeof item !== "object") return false;
      const entry = item as Record<string, unknown>;
      return (
        typeof entry.label === "string" &&
        typeof entry.note === "string" &&
        (entry.photoUrl === null || typeof entry.photoUrl === "string")
      );
    })
  );
}

function isSnapshotShipment(value: unknown): value is SnapshotShipment {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.bargeName === "string" &&
    typeof s.tugName === "string" &&
    typeof s.status === "string" &&
    ["Loading", "Sailed", "At anchorage", "Transshipped"].includes(s.status) &&
    typeof s.coalMT === "number" &&
    typeof s.qualityGAR === "number" &&
    typeof s.moisturePct === "number" &&
    typeof s.ashPct === "number" &&
    typeof s.sulphurPct === "number" &&
    typeof s.laycanStart === "string" &&
    typeof s.laycanEnd === "string" &&
    typeof s.demurrageUSD === "number" &&
    typeof s.remarks === "string"
  );
}

function isSnapshotPortMetrics(value: unknown): value is SnapshotPortMetrics {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.stockpileMT === "number" &&
    typeof m.crushedMTToday === "number" &&
    typeof m.weighedMTToday === "number" &&
    typeof m.bargeLoadedMTToday === "number" &&
    typeof m.qualityGAR === "number" &&
    typeof m.moisturePct === "number" &&
    typeof m.ashPct === "number" &&
    typeof m.sulphurPct === "number" &&
    typeof m.draftSurveyVariancePct === "number"
  );
}

/**
 * Parses and cleans the ask request. Untrusted snapshot data is validated and
 * capped; missing data falls back to the seeded shift dataset.
 */
export function parseAskRequest(raw: unknown): AnswerInput {
  const body =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const question =
    typeof body.question === "string"
      ? body.question.trim().slice(0, 600)
      : "";

  const rawContext =
    body.context && typeof body.context === "object"
      ? (body.context as Record<string, unknown>)
      : {};
  const route =
    typeof rawContext.route === "string"
      ? rawContext.route.slice(0, 120)
      : "/";
  const routeLabel =
    typeof rawContext.route_label === "string"
      ? rawContext.route_label.slice(0, 120)
      : routeLabelForPath(route);

  const rawSnapshot =
    body.snapshot && typeof body.snapshot === "object"
      ? (body.snapshot as Record<string, unknown>)
      : {};
  const shiftId: ShiftId = rawSnapshot.shiftId === "night" ? "night" : "day";
  const seedShift = SHIFTS[shiftId];

  const units = Array.isArray(rawSnapshot.units)
    ? rawSnapshot.units.filter(isFleetUnit).slice(0, 40)
    : [];
  const workOrders = Array.isArray(rawSnapshot.workOrders)
    ? rawSnapshot.workOrders.filter(isWorkOrder).slice(0, 60)
    : [];
  const fieldChecks = Array.isArray(rawSnapshot.fieldChecks)
    ? rawSnapshot.fieldChecks.filter(isSnapshotFieldCheck).slice(0, 40)
    : [];
  const shipments = Array.isArray(rawSnapshot.shipments)
    ? rawSnapshot.shipments.filter(isSnapshotShipment).slice(0, 20)
    : [];
  const portMetrics = isSnapshotPortMetrics(rawSnapshot.portMetrics)
    ? {
        stockpileMT: rawSnapshot.portMetrics.stockpileMT,
        crushedMTToday: rawSnapshot.portMetrics.crushedMTToday,
        weighedMTToday: rawSnapshot.portMetrics.weighedMTToday,
        bargeLoadedMTToday: rawSnapshot.portMetrics.bargeLoadedMTToday,
        qualityGAR: rawSnapshot.portMetrics.qualityGAR,
        moisturePct: rawSnapshot.portMetrics.moisturePct,
        ashPct: rawSnapshot.portMetrics.ashPct,
        sulphurPct: rawSnapshot.portMetrics.sulphurPct,
        draftSurveyVariancePct: rawSnapshot.portMetrics.draftSurveyVariancePct,
      }
    : null;

  const tripsCount =
    typeof rawSnapshot.tripsCount === "number" &&
    Number.isFinite(rawSnapshot.tripsCount)
      ? Math.max(0, Math.round(rawSnapshot.tripsCount))
      : 0;
  const totalTrips =
    typeof rawSnapshot.totalTrips === "number" &&
    Number.isFinite(rawSnapshot.totalTrips)
      ? Math.max(0, Math.round(rawSnapshot.totalTrips))
      : tripsCount;
  const dieselPrice =
    typeof rawSnapshot.dieselPrice === "number" &&
    Number.isFinite(rawSnapshot.dieselPrice) &&
    rawSnapshot.dieselPrice > 0
      ? rawSnapshot.dieselPrice
      : DIESEL_PRICE_IDR;

  return {
    question,
    context: { route, route_label: routeLabel },
    snapshot: {
      shiftId,
      units: units.length > 0 ? units : seedShift.units.map((unit) => ({ ...unit })),
      workOrders:
        workOrders.length > 0
          ? workOrders
          : INITIAL_WORK_ORDERS.map((order) => ({ ...order })),
      fieldChecks,
      shipments,
      portMetrics,
      tripsCount,
      totalTrips,
      dieselPrice,
    },
  };
}
