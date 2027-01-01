export interface GuideStep {
  id: string;
  label: string;
  detail: string;
}

export interface GuidePlan {
  title: string;
  steps: GuideStep[];
}

const GUIDES: Record<string, GuidePlan> = {
  "/": {
    title: "Shift Dashboard tour",
    steps: [
      {
        id: "kpis",
        label: "Read the five shift KPIs",
        detail:
          "Coal hauled vs target, active fleet, fuel rate against the flag limit, cycle time and flagged anomalies.",
      },
      {
        id: "shift",
        label: "Switch day and night shift",
        detail:
          "Use the shift selector in the header. Every workspace follows the active shift.",
      },
      {
        id: "workspaces",
        label: "Open a workspace card",
        detail:
          "The six dashboard cards jump to Field Checks, Fleet, Hauling Trips, Port & Barge, Fuel and Maintenance; the sidebar adds Dispatch Board, Stockpile & Quality, Weighbridge Tickets, Action Center, Reports & Handover and Audit Trail.",
      },
      {
        id: "search",
        label: "Jump anywhere with ⌘K",
        detail:
          "Press ⌘K / Ctrl+K or click Search in the header to open the command palette. Match pages by name or search live records — equipment, work orders, P2H checks, weighbridge tickets, trips, barge shipments, stockpile movements and coal quality samples — then press Enter to open the workspace. Esc closes.",
      },
      {
        id: "trip",
        label: "Log a hauling trip",
        detail:
          "Log trip opens a validated dialog; KPI totals update and the row lands in Hauling Trips.",
      },
      {
        id: "ask",
        label: "Ask Tanya Ops a question",
        detail:
          "Open the right-side assistant with ⌘J or the rail, then try a suggested question.",
      },
    ],
  },
  "/fleet": {
    title: "Fleet & Units tour",
    steps: [
      {
        id: "filter",
        label: "Filter the fleet roster",
        detail: "Search by unit, model or route, and combine type and status filters.",
      },
      {
        id: "detail",
        label: "Open a unit detail sheet",
        detail:
          "Details shows fuel rate vs baseline, service hours remaining, recent trips and related work orders.",
      },
      {
        id: "service",
        label: "Check service remaining hours",
        detail:
          "Units close to their service interval are the first candidates for a maintenance order.",
      },
      {
        id: "export",
        label: "Export the filtered fleet list",
        detail: "Export fleet CSV downloads the current filter result.",
      },
    ],
  },
  "/trips": {
    title: "Hauling Trips tour",
    steps: [
      {
        id: "filter",
        label: "Filter trips by shift or search",
        detail: "Narrow the ledger down to a unit, trip ID or route.",
      },
      {
        id: "log",
        label: "Log a manual trip",
        detail:
          "Log trip adds a manual record to the active shift and updates unit totals immediately.",
      },
      {
        id: "page",
        label: "Page through the seeded ledger",
        detail:
          "The seed data expands each truck's aggregated shift totals into individual trips.",
      },
      {
        id: "export",
        label: "Export the filtered trip ledger",
        detail: "Export CSV downloads every trip matching the current filters.",
      },
    ],
  },
  "/port": {
    title: "Port & Barge tour",
    steps: [
      {
        id: "stockpile",
        label: "Read the jetty control-room snapshot",
        detail:
          "Stockpile MT, crushed/weighed/barge-loaded today, product quality and draft survey variance live at the top.",
      },
      {
        id: "demurrage",
        label: "Check demurrage exposure",
        detail:
          "Active barges accrue USD demurrage; the summary exposes the total and flags a draft survey variance above 0.5%.",
      },
      {
        id: "create",
        label: "Register a new barge laycan",
        detail:
          "Add barge (Ops Planner / Manager · port:update) registers a manual barge shipment: barge and tug names (active barge names unique), jetty, anchorage destination, coal volume 1,000–15,000 MT, GAR 2,000–6,500 kcal/kg whole number, moisture 5–45%, ash 1–25%, sulphur 0.05–3% with at most two decimals, laycan start/end within 30 days and optional remarks. The next BGE-#### id is reserved under a table lock; new barges start in Loading with $0 demurrage, preview the four illustrative quality specs live, and write barge_shipments + audit_log (shipment.created) in one transaction. Field Supervisor sees the button disabled and would get 403.",
      },
      {
        id: "advance",
        label: "Advance a barge one workflow step",
        detail:
          "Loading → Sailed → At anchorage → Transshipped. The server rejects skipping steps; Planner or Manager only.",
      },
      {
        id: "audit",
        label: "Every status change is audit-logged",
        detail:
          "Shipment status updates write a before/after audit row with the signed-in user and timestamp.",
      },
    ],
  },
  "/fuel": {
    title: "Fuel & Cost tour",
    steps: [
      {
        id: "variance",
        label: "Compare truck burn to baseline",
        detail:
          "Each truck is flagged when L/MT exceeds its baseline by more than 15%.",
      },
      {
        id: "route",
        label: "Review cost by route",
        detail: "Route cards group payload, fuel and diesel cost for the active shift.",
      },
      {
        id: "issue",
        label: "Log a fuel issue",
        detail: "Fuel issues record litres from the bowser; they are separate from burn telemetry.",
      },
      {
        id: "price",
        label: "Check the diesel benchmark",
        detail: "Change the price in Settings to recalculate every cost figure.",
      },
    ],
  },
  "/maintenance": {
    title: "Maintenance tour",
    steps: [
      {
        id: "orders",
        label: "Review active work orders",
        detail: "Open, In Progress and Resolved counts reflect the shared work-order store.",
      },
      {
        id: "create",
        label: "Create a work order",
        detail: "New work order captures unit, priority, issue and assignee.",
      },
      {
        id: "status",
        label: "Change work order status",
        detail: "Use the status dropdown; changes persist and show in Fleet & Units.",
      },
      {
        id: "schedule",
        label: "Check the preventive schedule",
        detail:
          "Units within 25 engine hours are Due soon — Schedule pre-fills a work order.",
      },
    ],
  },
  "/field-checks": {
    title: "Field Checks (P2H) tour",
    steps: [
      {
        id: "create",
        label: "Start a new field check",
        detail:
          "Pick a unit on the active shift; the checklist template adapts to Dump Truck, Excavator or Dozer.",
      },
      {
        id: "fail",
        label: "Record a failed item with photo evidence",
        detail:
          "Switch an item to Fail, add a note and take a photo. The browser compresses the image before upload.",
      },
      {
        id: "workorder",
        label: "Raise a work order from the check",
        detail:
          "Keep the checkbox ticked to create a Workshop Queue work order automatically; safety-critical failures get High priority.",
      },
      {
        id: "offline",
        label: "Capture with no signal",
        detail:
          "If signal drops while saving, the P2H check and compressed photo queue in this browser's IndexedDB; they sync automatically when signal returns, with retries deduplicated by clientRequestId.",
      },
      {
        id: "verify",
        label: "Verify and close the check",
        detail:
          "Planner or Manager verifies the failed item, then closes it once the defect is rectified.",
      },
    ],
  },
  "/ops-workflow": {
    title: "Ops Workflow tour",
    steps: [
      {
        id: "diagram",
        label: "Read the end-to-end workflow",
        detail: "Stages 01–04 run in the first row and continue into 05–08 in the second.",
      },
      {
        id: "stages",
        label: "Walk the stage cards",
        detail: "Each stage lists equipment, data captured and the KPI to watch.",
      },
      {
        id: "data",
        label: "Follow the data loop",
        detail:
          "Field records become the shift dataset, KPI engine, analyst answer and action.",
      },
      {
        id: "control",
        label: "Trace the digital control loop",
        detail:
          "A second Mermaid diagram links shift plan + roster → P2H checks → work orders → Dispatch Board → trips → weighbridge tickets → stockpile + quality → Port & Barge → locked handover sign-off → Audit Trail → Ops Intelligence + Tanya, feeding back to the next plan. The 10 workspace cards beneath it summarise each module's role, permission and what it closes; the header Search / ⌘K palette searches every page and eight live record tables.",
      },
      {
        id: "triggers",
        label: "Review KPI triggers",
        detail: "The table maps formulas and thresholds to typical actions.",
      },
    ],
  },
  "/ai-governance": {
    title: "AI Governance tour",
    steps: [
      {
        id: "controls",
        label: "Review the active controls",
        detail:
          "Read-only guards, session auth, telemetry, model/cost controls, evaluation and human-in-the-loop are each mapped to code.",
      },
      {
        id: "telemetry",
        label: "Inspect logged AI calls",
        detail:
          "Every /api/ask and /api/analyze call lands in ai_events with actor, intent, provider, latency, tokens, cost and refusal flag.",
      },
      {
        id: "eval",
        label: "Run the deterministic evaluation",
        detail:
          "The 34-case suite runs live; Manager-only 'Run evaluation & save' persists pass rate and case results into ai_eval_runs.",
      },
      {
        id: "feedback",
        label: "Record thumbs feedback",
        detail:
          "Feedback updates ai_events.helpful and writes an audit row; helpful rate recalculates on the summary cards.",
      },
    ],
  },
  "/intelligence": {
    title: "Ops Intelligence tour",
    steps: [
      {
        id: "brief",
        label: "Read the AI operations brief",
        detail:
          "The brief summarises the production gap, idle recovery, fuel excess and maintenance priority for the active shift. Copy it or log it to ai_events telemetry.",
      },
      {
        id: "risk",
        label: "Inspect an explainable maintenance score",
        detail:
          "Each unit's capped 100-point score is the sum of listed drivers — service hours, fuel variance, P2H failures, work orders, idle and cycle time. Use 'Show normal units' for the full roster.",
      },
      {
        id: "simulator",
        label: "Move the recovery levers",
        detail:
          "The what-if simulator converts recovered idle time into MT and fuel excess into Rupiah; it is a capacity equivalent, not a forecast.",
      },
      {
        id: "model",
        label: "Read the model card and production path",
        detail:
          "The baseline is honest about being untrained. The model card lists weights, limitations and the data/evaluation steps needed before a trained predictive-maintenance model.",
      },
    ],
  },
  "/reports": {
    title: "Reports & Handover tour",
    steps: [
      {
        id: "window",
        label: "Read the trailing performance window",
        detail:
          "Switch 7 or 30 days and All/Day/Night rows. Production, fuel burn, cycle and availability aggregate only from daily_kpis; the prior window is shown for comparison.",
      },
      {
        id: "charts",
        label: "Inspect production and fuel trends",
        detail:
          "The daily chart compares actual coal MT with target MT, and the fuel chart plots daily L/MT against the 0.66 limit; points above the limit are red.",
      },
      {
        id: "signoff",
        label: "Publish and acknowledge the digital handover",
        detail:
          "The sign-off card writes shift_handovers and audit_log. Ops Planner or Manager (port:update) publishes a locked snapshot with a priorities note (8–600 characters); publishing a revision supersedes the awaiting Published version until acknowledged. Any role with trip:create can acknowledge as the incoming reviewer, except the preparer — acknowledgement locks the snapshot for the shift and report date and cannot be replaced. The active snapshot is shown once; superseded revisions and earlier dated snapshots stay in Handover history.",
      },
      {
        id: "handover",
        label: "Prepare the print-ready handover",
        detail:
          "The handover sheet is generated from the live active-shift snapshot: summary line, four tiles, priority actions, maintenance watchlist, outstanding WOs/P2H/shipments, notes and signature lines. The sheet itself is read-only; only the digital sign-off card writes records.",
      },
      {
        id: "print",
        label: "Copy or print / save as PDF",
        detail:
          "Copy handover puts plain text on the clipboard for WhatsApp or email; Print / Save PDF outputs an A4 handover with sidebar and screen controls hidden.",
      },
    ],
  },
  "/stockpile": {
    title: "Stockpile & Quality tour",
    steps: [
      {
        id: "balance",
        label: "Read the material balance",
        detail:
          "Stockpile on hand ties the ledger closing balance to port_metrics.stockpile_mt. Today's net movement compares crushed inflow with barge loading outflow; weighbridge and draft-survey cards show variance against illustrative tolerances (±1.5% / ±0.5%).",
      },
      {
        id: "ledger",
        label: "Follow the stockpile ledger",
        detail:
          "The ledger lists Opening, Receipt, Load and Adjustment movements newest first with signed tonnes and running balance; the balance path chart plots the same running balance. The seeded demo ledger closes at exactly 12,480 MT and uses no live weighbridge feed.",
      },
      {
        id: "quality",
        label: "Check coal quality against export spec",
        detail:
          "Spec compliance shows GAR ≥4,200 kcal/kg, total moisture ≤30%, ash ≤7% and sulphur ≤0.80 for the latest sample, with margins and Pass/Fail badges. The GAR trend marks samples below the floor; the table lists every sample in the window. Specs are illustrative, not a real buyer contract.",
      },
      {
        id: "adjustment",
        label: "Post a surveyed stockpile adjustment",
        detail:
          "Record adjustment is enabled for Ops Planner and Manager (port:update). Enter a signed delta within ±5,000 MT, a reason and note; the dialog previews the new balance. Posting locks port_metrics, updates stockpile_mt, appends an Adjustment movement and writes audit_log in one transaction; negative balances and invalid notes are rejected.",
      },
      {
        id: "sample",
        label: "Record a coal quality sample",
        detail:
          "Record sample (Ops Planner / Manager · port:update) captures a manual lab result: reference, WITA sampling time, source (ROM, Stockpile or Barge loading), GAR kcal/kg, total moisture, ash, sulphur and optional remarks. The dialog previews the four illustrative export-spec checks live before saving; validation bounds (GAR 2,000–6,500 whole number, moisture 5–45%, ash 1–25%, sulphur 0.05–3%, ≤10 min future skew) mirror POST /api/stockpile/samples. Saving writes coal_quality_samples and audit_log in one transaction without changing the stockpile balance; the trend, latest-sample card and spec compliance refresh immediately.",
      },
      {
        id: "export",
        label: "Export the ledger or quality samples as CSV",
        detail:
          "Both tables have an Export CSV button. The ledger exports newest first with id, occurred_at, movement type, reference, description, signed quantity, running balance, source and recorded_by; quality samples export id, sampled_at, source, reference, GAR, moisture, ash, sulphur, spec_passed/spec_total/spec_all_pass (from the illustrative specs) and notes. Files are built client-side from the active window snapshot with CRLF endings and proper comma/quote/newline escaping, named mineops-stockpile-ledger-<days>d.csv and mineops-quality-samples-<days>d.csv, and toast how many rows/window were exported; no server round-trip and no validation/audit write is needed for a read-only export.",
      },
    ],
  },
  "/audit": {
    title: "Audit Trail tour",
    steps: [
      {
        id: "summary",
        label: "Read the log summary",
        detail:
          "Summary cards show total audit_log rows, events counted for today's WITA date (00:00 WITA to now), distinct actor names and the filtered result count. Actor names and roles are snapshotted at write time; seeds are included and labelled by action category.",
      },
      {
        id: "filters",
        label: "Filter by search, category and page size",
        detail:
          "Search matches actor name, action, entity type or ID, and metadata JSON with literal wildcard escaping. The category select filters by action prefix (dispatch, handover, stockpile, weighbridge, field_check, work_order, ai, auth, demo, fuel, fuel_price, shipment, trip). Active filters appear as badges; page size is 20, 50 or 100.",
      },
      {
        id: "stream",
        label: "Read events and inspect metadata",
        detail:
          "Events are newest first with a friendly action label, raw action code, category badge, actor + role, entity reference and a metadata preview. Details opens the full JSONB metadata plus the UTC ISO and WITA timestamps in a scrollable dialog. Times render in WITA (UTC+8).",
      },
      {
        id: "export",
        label: "Export filtered CSV (read-only)",
        detail:
          "Export CSV downloads up to 1,000 filtered rows with id, timestamps, actor, action, category, entity and metadata columns; cells with quotes, commas or newlines are escaped. This viewer never updates or deletes audit_log and needs no special role beyond sign-in.",
      },
    ],
  },
  "/dispatch": {
    title: "Dispatch Board tour",
    steps: [
      {
        id: "summary",
        label: "Read shift coverage and the gap",
        detail:
          "Summary cards show assigned trucks against available roster trucks (with maintenance holds separated), shift production vs target (3,840 MT vs 4,200 MT, 360 MT gap ≈ 7 trips at 53.3 MT), cycle progress (34/64 cycles seeded day shift) and lane recommendations. No live GPS or telematics feed is connected.",
      },
      {
        id: "lanes",
        label: "Work the active lanes",
        detail:
          "Each lane derives route, loading bay and loader equipment from the active shift roster. Truck cards show queue position, status (Queued, Loading, Hauling, Dumping, Returning, Idle), completed/target cycles and idle minutes. Advance moves a truck one step through the cycle; Returning → Queued increments completed cycles. Field Supervisor can advance cycles (trip:create).",
      },
      {
        id: "pool",
        label: "Assign, reassign or unassign trucks",
        detail:
          "Available pool lists unassigned trucks that are not Maintenance Due; Maintenance hold lists trucks held for service with a workshop link. Manage opens the assignment dialog: choosing another lane reassigns the truck to the end of that queue and resets completed cycles; unassign returns it to the available pool. These planning changes require Ops Planner or Manager (port:update) and write dispatch_assignments + audit_log in one transaction.",
      },
      {
        id: "recommendation",
        label: "Use the explainable recommendation",
        detail:
          "The recommendation scores each eligible lane out of 100 from a deterministic baseline: base 55, lane balance up to 30, loader health +10 / −25, unmapped loader −10 and −4 per waiting truck. Reasons show lane counts, loader status, target gap and lane scores; warnings flag unmapped or Maintenance Due loaders and high-idle trucks. Apply assignment as Planner/Manager posts the chosen lane with Queued status, a derived target cycle count and an audit row — not a trained ML model.",
      },
    ],
  },
  "/weighbridge": {
    title: "Weighbridge Tickets tour",
    steps: [
      {
        id: "register",
        label: "Read the ticket register",
        detail:
          "Summary cards show tickets in the register, net tonnes ticketed, the port weighed snapshot and import batch count. The seeded demo batch has 72 tickets (3,895 MT net) that tie exactly to port_metrics.weighed_mt_today; the port variance against crushed (3,840 MT) is +55 MT (+1.43%), inside the illustrative ±1.5% tolerance. No live weighbridge hardware feed is connected.",
      },
      {
        id: "table",
        label: "Filter and page through tickets",
        detail:
          "Search by ticket number, truck or route; filter by shift (day/night) and source (import/manual). Newest first, 10 per page. Each row shows ticket number, WITA weighing time, truck, route/destination, gross, tare, computed net and source badge.",
      },
      {
        id: "import",
        label: "Import a CSV batch atomically",
        detail:
          "Import CSV requires Ops Planner or Manager (port:update). Upload a file or paste rows using the required headers; the browser parses and previews rows with ready/error status before anything is written. Limits: max 500 rows, dump-truck units DT-###, 10–150 MT gross, 5–50 MT tare, 1–120 MT net, destinations Jetty stockpile / ROM stockpile / Barge loading, WITA timestamps or ISO with zone, unique ticket_no. Server re-validates and rejects the whole batch on any invalid or duplicate ticket. A successful import writes weighbridge_import_batches + weighbridge_tickets + audit_log in one transaction.",
      },
      {
        id: "manual",
        label: "Log one manual ticket",
        detail:
          "Log ticket requires trip:create (Field Supervisor, Ops Planner or Manager). It computes net = gross − tare live, validates the same rules, rejects duplicate ticket numbers, inserts one manual ticket with its own audit_log row, and refreshes the register and batch counts.",
      },
    ],
  },
  "/actions": {
    title: "Action Center tour",
    steps: [
      {
        id: "derive",
        label: "Read the derived exceptions",
        detail:
          "Every exception is recomputed on load from the live shift units, Ops Intelligence baseline drivers, open P2H evidence, shipment demurrage and port survey variance. Severity is sorted Critical, High, Watch; nothing is auto-written.",
      },
      {
        id: "filters",
        label: "Filter by severity and status",
        detail:
          "Severity chips isolate Critical, High or Watch; Status switches between Active (open + acknowledged), Resolved and All. The summary cards count active, open, in-progress and resolved actions on the selected shift.",
      },
      {
        id: "followup",
        label: "Acknowledge, assign and resolve",
        detail:
          "Open Review & act for evidence and the recommended next step. Acknowledge takes ownership and records it; Assign picks one of the three demo users; Resolve requires a note of at least four characters; Reopen returns an action to the queue. Permissions follow the domain (e.g. Maintenance needs Planner/Manager).",
      },
      {
        id: "boundary",
        label: "Know what resolving does not do",
        detail:
          "Resolving records the human follow-up and keeps the audit trail; it never changes KPIs, P2H checks or work orders, so the underlying live signal continues to show where it belongs.",
      },
    ],
  },
  "/settings": {
    title: "Settings tour",
    steps: [
      {
        id: "price",
        label: "Set the diesel price",
        detail: "Changing it recalculates fuel cost and cost-by-route immediately.",
      },
      {
        id: "theme",
        label: "Switch appearance",
        detail: "Light is the default; the choice persists in this browser.",
      },
      {
        id: "pwa",
        label: "Install the field-ready PWA",
        detail:
          "The Field-ready PWA card shows install state and queued offline checks. Queued P2H evidence lives in this device's IndexedDB and syncs on reconnect.",
      },
      {
        id: "dataset",
        label: "Inspect the demo dataset",
        detail:
          "Units, trips, work orders, P2H checks, barge shipments and AI events live in the shared Postgres demo database, not your browser.",
      },
      {
        id: "reset",
        label: "Reset demo data",
        detail: "Reset restores the seed dataset after a confirmation.",
      },
    ],
  },
};

export function guideForRoute(pathname: string | undefined): GuidePlan {
  const normalized = !pathname || pathname === "/" ? "/" : pathname.replace(/\/+$/, "") || "/";
  return GUIDES[normalized] ?? GUIDES["/"];
}

export const GUIDE_STORAGE_KEY = "mineops.guide.v1";

export function readGuideProgress(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(GUIDE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const result: Record<string, string[]> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([route, ids]) => {
      if (Array.isArray(ids)) {
        result[route] = ids.filter((id): id is string => typeof id === "string");
      }
    });
    return result;
  } catch {
    return {};
  }
}

export function writeGuideProgress(progress: Record<string, string[]>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUIDE_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage unavailable; guide progress stays in memory for this session.
  }
}
