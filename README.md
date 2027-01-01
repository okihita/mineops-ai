# MineOps AI — Coal Hauling, Fleet, Fuel & Port Operations MIS

[![CI](https://github.com/okihita/mineops-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/okihita/mineops-ai/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live-mineops--ai.vercel.app-000?logo=vercel&logoColor=white)](https://mineops-ai.vercel.app)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org)
[![Postgres](https://img.shields.io/badge/Neon-Postgres-00E599?logo=postgresql&logoColor=white)](https://neon.tech)

> **Live demo:** https://mineops-ai.vercel.app → one click signs you in as a demo
> persona (Field Supervisor, Ops Planner, Operations Manager).

## Why I Built This

**MineOps AI** is my working proof-of-work for the **Senior Full Stack Engineer &
AI Management** role at **PT Kahayan Pelayaran Nusantara**
([Jobstreet posting](https://id.jobstreet.com/id/job/96672071)). It is a
production-shaped operations MIS for a fictional Kalimantan open-pit coal
operation — pit → ROM stockpile → crusher → weighbridge → jetty → barge
transshipment — with a real Postgres database, authenticated RBAC, photo
evidence capture and governed AI, not a static mock.

The application is a full-stack Next.js 16 (App Router) app deployed on Vercel
against Neon Postgres. All tonnage, fuel, quality, people and photo data are
fictional demo values; this project is not affiliated with PT Kahayan Pelayaran
Nusantara.

| JD area | What is in this repo |
|---|---|
| Full-stack delivery | Next.js 16 + React 19 + TypeScript, 31 API route handlers, Neon Postgres schema + transactional writes, zod validation, audit log, deployed live |
| Mining domain | Shift dashboard (MT vs target, active fleet, L/MT vs flag limit, cycle time), hauling ledger, fuel variance & cost, P2H pre-start checks with photo evidence, work-order queue + preventive schedule, port stockpile / quality / laycan / demurrage, staged barge workflow, pit-to-barge reference |
| AI Management | **Ops Intelligence** explainable predictive-maintenance scoring + hauling/production recovery simulator + model card, Tanya Ops read-only assistant, AI Shift Analyst, scope/action/prompt-injection guards, per-call `ai_events` telemetry, thumbs feedback, model/cost kill switch, 34-case deterministic eval suite stored in `ai_eval_runs`, Manager-only governance dashboard |
| Auth, RBAC & security | Signed HTTP-only JWT sessions, server-side page gate (`proxy.ts`), 3 field roles with permission matrix enforced in every write route, rate-limited demo reset, security headers, image MIME/size validation |
| Closed-loop workflow | **Action Center** (`/actions`, authenticated `GET/PATCH /api/actions`): exceptions re-derived from live unit state, Ops Intelligence baseline drivers, open P2H evidence, shipment demurrage and port survey variance; prioritized Critical/High/Watch; suggested owner, assignee (3 demo users), acknowledge → resolve-with-note → reopen transitions with domain RBAC and audit log (`ops_actions` + `audit_log`); resolving never mutates KPIs/work orders |
| Reporting & handover | 7/30-day performance trends from `daily_kpis` (production vs target, fuel L/MT vs 0.66 limit, shift-lane comparison, daily log + CSV); deterministic server-built shift handover (priority actions, maintenance watchlist, outstanding WOs/P2H/shipments, sign-off lines) with Copy handover and A4 Print / Save PDF via print CSS; authenticated `/api/reports`. **Digital handover sign-off** (`/api/handovers`, `shift_handovers`) lets Planner/Manager publish an immutable snapshot with priorities and a derived headline, supersede an unacknowledged revision, and lets another persona with `trip:create` acknowledge and lock it (preparer cannot self-acknowledge); every publish, supersede and acknowledgement writes `audit_log`; **View snapshot** inspector (active card + history rows) renders the immutable stored JSONB payload read-only — headline, KPI tiles, priority actions, prepared/acknowledgement notes, collapsible raw JSON — with **Copy JSON** and **Download JSON** (`mineops-handover-<shift>-<date>-<id>.json`). `GET /api/handovers` includes the snapshot; publish/ack writes unchanged |
| Stockpile & quality | **Stockpile & Quality** (`/stockpile`, `GET/POST /api/stockpile`, `POST /api/stockpile/samples`): material ledger with Opening/Receipt/Load/Adjustment movements, running balance, event-sequence SVG balance path, weighbridge variance vs ±1.5% tolerance, draft-survey variance vs ±0.5%, coal quality spec compliance (illustrative export specs: GAR ≥4,200, TM ≤30%, Ash ≤7%, Sulphur ≤0.80), GAR trend with below-spec markers, sample table; Planner/Manager adjustment dialog posts signed delta in a transaction (`port_metrics.stockpile_mt` + `stockpile_movements` + `audit_log`), role-gated and validated; **Record sample** dialog captures manual lab results (reference, WITA time, source ROM/Stockpile/Barge loading, GAR, moisture, ash, sulphur, remarks) with live four-spec preview and `POST /api/stockpile/samples` validation/transactional insert into `coal_quality_samples` + `audit_log` (`stockpile.sample_recorded`) without touching the balance; seeded ledger closes at exactly 12,480 MT; both ledger and quality-sample tables export CSV client-side (`formatStockpileMovementsCsv` / `formatQualitySamplesCsv`, proper quoting/CRLF, sample spec pass/total/allPass columns, toast, no server round-trip; +2 tests) |
| Port & barge | **Port & Barge** (`/port`, `POST /api/shipments`, `PATCH /api/shipments/[id]`): jetty control-room snapshot (stockpile/crushed/weighed/barge-loaded MT, product quality GAR/TM/ash/sulphur, draft-survey variance warning), barge queue with laycan + demurrage and one-way Loading → Sailed → At anchorage → Transshipped transitions; **Add barge** dialog (`components/port/new-shipment-dialog.tsx`, Planner/Manager `port:update`, disabled title for Field Supervisor) registers a manual laycan — barge/tug names (active barge name unique), jetty, anchorage destination, coal 1,000–15,000 MT, GAR 2,000–6,500 whole, moisture 5–45%, ash 1–25%, sulphur 0.05–3% (≤2 decimals), laycan start/end valid dates ≤30 days apart, remarks ≤300 — with next `BGE-####` ID preview, live four-spec quality preview, shared pure validation `buildNewShipment` in `lib/shipment.ts`, and `POST /api/shipments` that locks `barge_shipments`, validates, inserts status `Loading` / demurrage `$0` and writes `audit_log` (`shipment.created`) in one transaction; 5 tests in `tests/shipments.test.ts`; no live barge/tug feed. |
| Weighbridge intake | **Weighbridge Tickets** (`/weighbridge`, `GET/POST /api/weighbridge`): seeded demo batch of **72 tickets / 3,895 MT net** tying exactly to `port_metrics.weighed_mt_today`; summary cards (register count/net, port weighed vs crushed +55 MT / +1.43%, import batches), filterable/paginated ticket register (shift, source, search), batch history and intake rules. CSV import (Planner/Manager `port:update`) parses/previews in-browser with BOM/CRLF/quoted fields, header and row validation, duplicate ticket detection (existing register + within batch), 500-row cap; server re-validates and commits `weighbridge_import_batches` + `weighbridge_tickets` + `audit_log` in one transaction, rejecting the whole batch on any issue. Manual ticket (`trip:create`, all roles) has live net = gross − tare preview and duplicate rejection; field supervisor gets 403 on CSV import. Pure `lib/weighbridge.ts` + 9 tests. No live weighbridge hardware feed is connected. |
| Dispatch control | **Dispatch Board** (`/dispatch`, `GET/PATCH /api/dispatch`): active-shift lanes derived from roster routes and loading-unit health; truck cycle states Queued → Loading → Hauling → Dumping → Returning → Queued (cycle increments only leaving Returning; Idle → Queued  resumes), queue order and shift production gap. Planner/Manager assign, reassign or unassign (`port:update`); all roles advance a cycle (`trip:create`). Explainable 0–100 recommendation baseline (base 55 + lane balance + loader health − queue) with reasons, warnings, Apply confirmation; seeded 4 assigned / 1 available unassigned DT-102 / 1 maintenance hold DT-104; pure `lib/dispatch.ts` + 9 tests; no live GPS/telematics feed. |
| Audit trail | **Audit Trail** (`/audit`, `GET /api/audit`): read-only searchable append-only log; literal-safe search across actor, action, entity type/ID and metadata JSON; action-category filter, 20/50/100 pagination, event details dialog with pretty JSON + UTC/WITA timestamps, Copy JSON, filtered CSV export up to 1,000 rows; `lib/audit-trail.ts` + 5 tests. |
| Command palette & global search | **Global search** in the header and with **⌘K / Ctrl+K**: a command palette that ranks workspace pages client-side by title, description and aliases (permission-gated pages hidden for roles without access) and searches live records through authenticated `GET /api/search?q=` across equipment, work orders, P2H field checks, weighbridge tickets, hauling trips, barge shipments, stockpile movements and coal quality samples — escaped ILIKE patterns, at most five results per group, zod-bounded query, 401 unauth / 400 over-length. Keyboard ↑/↓/Enter/Esc, grouped result cards with title + metadata + subtitle, visible scrollbar, loading/error/empty states and a touch-friendly mobile footer. Selecting an equipment, work-order, field-check, ticket, trip or barge result deep-links into `/fleet`, `/maintenance`, `/field-checks`, `/weighbridge`, `/trips` or `/port` with `?q=` pre-applied by `UrlFilterSync` so the target row is already filtered; Maintenance, Field Checks and Port gained search inputs (ID/code/unit/issue/status/assignee/inspector/notes), live shown counts and clearable empty states. Pure `lib/command-palette.ts` + 6 tests. |
| Evidence & UX | Installable **PWA** (manifest, icons, service worker app shell + offline fallback), mobile-first P2H dialog with camera capture and client-side compression, **IndexedDB offline P2H queue** with automatic reconnect sync, Web Locks cross-tab serialization and `clientRequestId` idempotency, required photo per failed item, automatic work order with safety-critical priority, authenticated attachment endpoint, light/dark theme, docked assistant on desktop + sheet/mobile |
| Testing & DevOps | 115 unit tests (Vitest, 16 files) across RBAC, KPI engine, P2H templates, Ops Intelligence, offline queue idempotency, Action Center exception derivation and RBAC mapping, stockpile reconciliation/quality spec validation/manual sample intake validation/CSV export formatting, weighbridge intake, dispatch lane/recommendation logic, handover sign-off validation, audit trail formatting/search/export, command palette page ranking/role filtering/search group flattening, assistant guards & eval suite, AI eval CLI, GitHub Actions CI, production build verified with no environment variables at build time |

## Architecture

```mermaid
flowchart LR
  Browser --> Next[Next.js 16 App Router]
  Next --> Proxy[proxy.ts session gate]
  Next --> API[API routes: auth, ops, reports, actions, stockpile, weighbridge, dispatch, shipments, handovers, audit, search, AI]
  API --> DB[(Neon Postgres)]
  API --> Blob[(Vercel Blob)]
  API -. fallback .-> DB
  API --> Engine[Deterministic AI engine]
  API -. optional gated .-> Gemini[Gemini 2.5 Flash]
```

- **Auth:** passwordless demo sign-in issues a signed JWT in an HTTP-only
  cookie (`jose`, HS256, server-only `AUTH_SECRET`). `proxy.ts` redirects
  unauthenticated page requests to `/login`; every API route checks the session
  itself. No secrets are exposed to the browser.
- **State:** the browser keeps only UI preferences (theme, assistant panel,
  guide progress, active shift) in `localStorage`. Every operational record is
  fetched from `/api/ops/state` and every mutation goes through an authenticated
  API route, inside a Postgres transaction, with an `audit_log` row.
- **Attachments:** field-check photos and fuel receipts are resized/re-encoded
  in the browser (`lib/image-compress.ts`) before upload. The server accepts
  JPEG/PNG/WebP up to 1.5 MB, stores to Vercel Blob when
  `BLOB_READ_WRITE_TOKEN` is configured, otherwise falls back to Postgres
  `bytea`. Images are served through `/api/attachments/[id]/content`, which
  requires a signed session.
- **Operations Intelligence:** `GET /api/intelligence` computes the shift's
  maintenance risk, route efficiency and recovery plan server-side from Postgres
  using the pure `lib/ops-intelligence.ts` baseline; `POST /api/intelligence`
  records the assessment in `ai_events`. The page shows every driver, weight,
  limitation and the model card — no trained ML model is claimed.
- **Reporting & handover:** `app/reports/page.tsx` reads `/api/reports?window=7|30&shift=all|day|night&handoverShift=day|night`. `lib/reporting.ts` is pure: `buildPerformanceReport` aggregates `daily_kpis` into daily/shift/window summaries with prior-window comparison, fuel-limit flags, best/lowest day and CSV-ready points; `buildHandoverReport` combines `computeShiftKPIs` and `buildOpsIntelligence` with open WOs, P2H checks, shipments/port and deterministic notes/actions. The handover sheet has `data-report-handover`; print CSS (`app/globals.css`) hides app chrome/screen sections and outputs an A4 handover. The sheet itself is read-only; the **Digital handover sign-off** card (`components/reports/handover-signoff.tsx`, `GET/POST /api/handovers`) writes `shift_handovers`: publish locks the full `HandoverReport` JSONB snapshot plus headline columns and note (`port:update`, ≥8 chars); a later publish supersedes an awaiting Published row (linked via `supersedes_id` and `handover.superseded` audit); an acknowledgement (`trip:create`, not the preparer) locks the row as Acknowledged and prevents replacement for that shift/date. A partial unique index enforces at most one active (Published/Acknowledged) handover per shift and WITA report date. `listShiftHandovers` selects `h.snapshot` and maps it onto `ShiftHandover.snapshot` (`HandoverReport | null`), so `GET /api/handovers` returns the stored JSONB payload as evidence. `components/reports/handover-snapshot-dialog.tsx` (`HandoverSnapshotDialog`) opens from **View snapshot** on the active card and every history row: header with status badge, WITA prepared/acknowledgement metadata, summary line, four KPI tiles (production, gap, risks + normal units, open actions + Now count + fuel), top four priority actions, prepared/ack note, snapshot generated/model footer, collapsible raw JSON payload, plus Copy JSON (clipboard failure toasted gracefully) and Download JSON (Blob anchor; filename `mineops-handover-<shiftId>-<reportDate>-<id>.json`). Read-only across all roles; no write or migration; mobile footer stacks secondary actions as equal columns with Close last.
- **Dispatch Board:** `app/dispatch/page.tsx` reads `/api/dispatch?shift=day|night` and renders four summary cards (assigned/available trucks, shift production vs target gap, cycle status, lanes/recommendations), active lane columns derived from `shift_units` routes with loading-unit health, truck cards with status badge, queue position, cycle progress, idle minutes and Advance/Manage actions, the available/maintenance pool and the explainable recommendation panel. `lib/dispatch.ts` is pure: `buildDispatchSnapshot` builds lanes, pools, summary and scorecards; `advanceDispatchAssignment` enforces the cycle state machine (cycle increments only when leaving Returning); `deriveTargetCycles` derives bounded per-truck target cycles from shift target and available trucks; `validateDispatchAssign` blocks Maintenance Due trucks and off-roster routes; the recommendation scores each lane out of 100 (base 55 + lane balance up to 30 + loader health +10/−25 + unmapped loader −10 − 4 per queued/loading truck) with reasons, warnings and confidence. `PATCH /api/dispatch` supports assign/reassign (upsert to new lane, queue end, cycles reset, `port:update`), unassign (`port:update`) and advance (`trip:create`); each locks the assignment row in a transaction and writes `audit_log`. Manual board only — no live GPS or telematics feed is connected.
- **Audit Trail:** `app/audit/page.tsx` reads `/api/audit` with `q`, `category` (action prefix), `page`, `pageSize=20|50|100` and optional `format=csv`. `lib/audit-trail.ts` is pure: LIKE wildcard escaping, friendly action/category labels, WITA timestamp formatting, pagination bounds, CSV cell escaping and `formatAuditCsv`. The API returns summary stats (total, WITA-today count, distinct actors), category list, filtered count and event rows with `metadata` parsed as JSONB; CSV export returns up to 1,000 filtered rows as an attachment. The page groups events newest-first with actor avatars, action code + readable label + category badge, entity reference, metadata preview and a Details dialog (pretty JSON, Copy JSON, UTC and WITA timestamps). Read-only for every authenticated role; `audit_log` rows are appended only by write routes.
- **Action Center:** `app/actions/page.tsx` fetches `/api/actions?shift=day|night` and renders derived exceptions + workflow state. `lib/action-center.ts` is pure: it builds the selected shift with `buildOpsIntelligence`, turns recommendations into stable keys (e.g. `maintenance_DT-104`, `hauling_idle_recovery`, `production_target_gap`, `fuel_excess_recovery`), adds per-check P2H and port demurrage/draft-variance exceptions, merges persisted `ops_actions` rows and assignees, and sorts Critical → High → Watch. `PATCH /api/actions` accepts `{ actionKey, action: acknowledge|assign|resolve|reopen, shift, assigneeId?, note? }`: it re-derives the target to look up its category, checks the existing domain permission (`work_order:update` for Maintenance, `field_check:verify` for Field Safety, `port:update` for Port, `fuel_issue:create` for Fuel, `trip:create` for Hauling/Production), validates transitions inside a Postgres transaction and writes `audit_log`. The UI dialog handles ownership, a required resolution note (≥4 chars), role read-only states and a reopen path. Resolving records human follow-up only — it does not rewrite KPIs, P2H checks or work orders.
- **Port & barge:** `app/port/page.tsx` reads live `OpsProvider` state (`barge_shipments` mapped by `buildOpsState`) and advances one-way status via `PATCH /api/shipments/[id]`. `lib/shipment.ts` is pure: `nextShipmentId` (max `BGE-####` + 1, default 3001), `parseShipmentDate`, `laycanDaysBetween` and `buildNewShipment(input, existingIds, existingActiveBargeNames)` enforce barge/tug names 2–60 chars, active barge name uniqueness (case-insensitive), jetty `Jetty A — Pit B river | Jetty B — ROM conveyor`, destination `Muara Berau anchorage | Taboneo anchorage`, coal 1,000–15,000 MT (≤2 decimals), GAR whole 2,000–6,500, moisture 5–45%, ash 1–25%, sulphur 0.05–3% (≤2 decimals), ISO laycan dates with end ≥ start and window ≤30 days, remarks ≤300; returns a normalized `Loading` plan with `demurrageUSD: 0`. `POST /api/shipments` requires `port:update` (Field Supervisor 403), runs zod schema, then inside `withTransaction` takes `LOCK TABLE barge_shipments IN SHARE ROW EXCLUSIVE MODE`, loads existing ids/active names, re-validates, INSERTs all 15 barge columns and writes `audit_log` `shipment.created` with id, names, jetty, destination, coal/GAR and laycan; returns 201 `{ok, shipment}`. `components/port/new-shipment-dialog.tsx` mounts **Add barge** in the Port `PageHeader`, shows the next ID and default laycan preview, runs the same pure validator client-side, previews the four illustrative quality specs via `assessCoalQuality`, posts and calls `refresh()`; disabled with permission title for Field Supervisor. Guide `/port` gained an add-barge step. No live barge or tug feed is connected; all entries are manual demo evidence.
- **Weighbridge Tickets:** `app/weighbridge/page.tsx` reads `/api/weighbridge` and renders four summary cards, a filterable 10-per-page ticket register, batch history and intake guidance. `lib/weighbridge.ts` is pure: `parseWeighbridgeCsv` handles BOM, CRLF, blank lines, quoted fields and header/column-count errors, returning row-level previews and normalised tickets; `validateWeighbridgeTicket` / `validateWeighbridgeBatch` enforce ticket number format/uniqueness, WITA-local or zoned timestamps, `DT-###` dump-truck units, destinations, 10–150 MT gross, 5–50 MT tare, 1–120 MT net, two-decimal precision and duplicate detection; `buildWeighbridgeSnapshot` sums register tonnes and reconciles against `port_metrics`. `POST /api/weighbridge` supports `mode: "manual"` (`trip:create`) and `mode: "import"` (`port:update`, 1–500 rows); both re-validate server-side, reject duplicates, and write `weighbridge_import_batches` + `weighbridge_tickets` + `audit_log` in one transaction (import all-or-nothing). The seeded demo batch is 72 tickets / 3,895 MT net and reconciles to the port weighed snapshot; no live hardware feed is connected.
- **Stockpile & Quality:** `app/stockpile/page.tsx` reads `/api/stockpile?days=7|14|30`. `lib/stockpile.ts` is pure: `buildStockpileSnapshot` filters ledger movements and samples by window, computes opening (Opening row or balance before first movement), receipts, loads, adjustments, closing, weighbridge variance and tolerance flags, latest sample assessment and breach count; `assessCoalQuality` evaluates the four illustrative specs with headroom; `validateStockpileAdjustment` enforces signed ±5,000 MT, up to two decimals, note ≥4 chars and non-negative next balance. `POST /api/stockpile` requires `port:update`, locks the `port_metrics` row `FOR UPDATE`, updates `stockpile_mt`, inserts an Adjustment movement with `balance_after_mt` and writes `audit_log` in one transaction. The ledger is seeded demo evidence; no live weighbridge or lab feed is connected.
- **Manual coal quality samples:** `components/stockpile/sample-dialog.tsx` mounts `Record sample` beside the quality spec badge. The form collects reference, WITA sampling time, source (ROM, Stockpile or Barge loading), GAR kcal/kg, total moisture, ash, total sulphur and optional remarks, renders the four-spec preview live using `assessCoalQuality`, and explains every guardrail before saving (`validateQualitySampleInput` + `QUALITY_INPUT_LIMITS` in `lib/stockpile.ts`: GAR 2,000–6,500 whole number, moisture 5–45%, ash 1–25%, sulphur 0.05–3%, at most two decimals, reference 2–40 chars, ≤10 min future skew, remarks ≤500; shared by client and server). `POST /api/stockpile/samples` requires `port:update` (Field Supervisor 403), validates zod types + the pure helper, normalises WITA/local timestamps through `normalizeWeighbridgeTimestamp`, and inside one transaction inserts `source='manual'` into `coal_quality_samples` and writes `audit_log` (`stockpile.sample_recorded`) with `specPass` and failure labels, returning 201 with sample + spec. The button is disabled with an explanatory title for Field Supervisor; stockpile balance is untouched and the quality cards/trend/table reload via `reloadSnapshot`. No lab instrument feed is connected — samples are manual demo evidence.
- **Global command palette & search:** `components/command-palette.tsx` is mounted once in `app-shell.tsx` and opens from the shared header `CommandPaletteTrigger` (dispatches `mineops:open-search`) or the global ⌘K / Ctrl+K listener. `lib/command-palette.ts` is pure: `COMMAND_PAGES` metadata + keywords, `commandPagesForRole` (hides `/ai-governance` without `ai_governance:view`), `filterCommandPages` ranking title/description/href/keywords, `normalizeSearchQuery` + `isSearchableQuery` (2–80 chars), `buildSearchGroups`/`flattenSearchGroups` and `truncateSearchText`. When the trimmed query is ≥2 chars the palette debounces (130 ms) to `GET /api/search?q=` (session required, zod max 120 chars; 401/400), which runs eight parallel ILIKE queries on `shift_units`, `work_orders`, `field_checks`, `weighbridge_tickets`, `trips`, `barge_shipments`, `stockpile_movements` and `coal_quality_samples` with wildcard escaping and 5-result caps, returning grouped items with title/subtitle/meta and workspace hrefs; equipment, work orders, field checks, tickets, trips and shipments carry `?q=` deep links consumed by `components/url-filter-sync.tsx` on `/fleet`, `/maintenance`, `/field-checks`, `/weighbridge`, `/trips` and `/port` after hydration (server render stays static). Keyboard ↑/↓/Enter/Esc, accessible listbox roles, Radix ScrollArea (`type="always"`), loading/error/empty states, role-filtered page list, and a touch footer ("Tap a result to open") on mobile.
- **PWA & offline field capture:** `app/manifest.ts` + icons make the app
  installable; `public/sw.js` precaches static assets, bypasses HTTP cache on
  navigations and serves `public/offline.html` when the network is unavailable
  (API responses are never cached). If a P2H save happens offline or the fetch
  fails at the network layer, `lib/offline-queue.ts` stores the record, note and
  compressed photo in IndexedDB (`mineops-offline`); the queued banner on
  `/field-checks` and header chip show status. On reconnect it posts the exact
  multipart payload automatically, serialized across tabs with Web Locks. The
  server enforces idempotency with `field_checks.client_request_id` (migration
  `0002_offline_capture.sql`, partial unique index): retries return the existing
  check/WO instead of duplicating them. The PWA card in `/settings` shows install
  state and browser/install instructions.

## Demo Access & RBAC

Sign in at `/login` as one of three seeded personas — no password because this
is a portfolio demo; production would use an OIDC/SSO identity provider with
the same server-side permission model.

| Persona | Role | Can do |
|---|---|---|
| Andi Saputra | Field Supervisor | Create P2H checks with photos, log trips and fuel issues |
| Sari Wulandari | Ops Planner | Above + create/update work orders, verify/close P2H checks, advance barge status |
| Rudi Hartono | Operations Manager | Above + change diesel price, reset demo data, view AI governance and persist eval runs |

Permissions are defined once in `lib/rbac.ts`: `trip:create`,
`fuel_issue:create`, `work_order:create`, `work_order:update`,
`field_check:create`, `field_check:verify`, `attachment:create`,
`port:update`, `settings:update`, `demo:reset`, `ai_governance:view`,
`ai:evaluate`. The UI hides/disables controls by role, and the API returns
`403` with the missing permission if bypassed.

## Workspaces

| Route | What it does |
|---|---|
| `/login` | One-click demo personas with role descriptions; session refresh |
| `/` | Shift Dashboard: KPI strip, Operations Intelligence snapshot, 6 workspace cards (Field Checks, Fleet, Trips, Port, Fuel, Maintenance), AI Shift Analyst |
| `/field-checks` | P2H pre-start inspections: summary counts, queued offline banner (sync/discard), evidence cards with photos, verify → close workflow, auto-raised work orders. **New field check** opens a mobile-first dialog that adapts the checklist to Dump Truck / Excavator / Dozer; failed items require a note + photo; saves are queued in IndexedDB when offline |
| `/fleet` | Search/filter roster, unit detail sheet with fuel variance, service hours, recent trips, field checks and work orders |
| `/trips` | Hauling ledger (10/page, filters, CSV, manual trip logging at the top, per-trip diesel price snapshot for cost) |
| `/dispatch` | **Dispatch Board:** summary cards, active-lane board from the shift roster, truck cycle status/queue/progress controls, available & maintenance pool, assignment dialog (assign/reassign/unassign), explainable recommendation baseline with warning confirmation, audit-logged writes; role gates `port:update` for planning and `trip:create` for advances |
| `/port` | Jetty control room: stockpile/crushed/weighed/loaded MT, product quality (GAR, TM, ash, sulphur), draft-survey variance warning, barge queue with laycan + demurrage, one-step-at-a-time status workflow, and a Planner/Manager **Add barge** dialog (next BGE id preview, live four-spec quality preview, shared pure validation, transactional insert + audit) |
| `/stockpile` | **Stockpile & Quality:** material balance summary cards, stockpile movement ledger + running-balance SVG, weighbridge/draft-survey tolerance checks, latest-sample spec compliance, GAR trend vs floor, quality samples table, Planner/Manager-only **Record adjustment** dialog (live new-balance preview, transactional write + audit), and Planner/Manager-only **Record sample** dialog (live four-spec preview, WITA time, shared validation, transactional `POST /api/stockpile/samples` + audit) |
| `/weighbridge` | **Weighbridge Tickets:** summary cards, CSV import dialog (file or paste preview, template download, row errors and duplicate detection, atomic commit), manual ticket dialog (live gross − tare preview), searchable/filterable paginated register (ticket, WITA time, shift, truck, route/destination, gross/tare/net, source), batch history and intake/RBAC rules |
| `/fuel` | L/MT vs baseline flags, route cost, fuel-issue ledger with optional pressure-test/receipt photo upload |
| `/maintenance` | Work-order queue (create, status transitions) and preventive schedule sorted by engine hours |
| `/actions` | **Action Center:** derived exceptions from the live shift sorted by severity; summary + exposure strips; severity/status filters; card list with suggested owner; detail dialog to assign, acknowledge, resolve with a note or reopen; read-only for roles without the domain permission |
| `/reports` | **Reports & Handover:** 7/30-day performance summary cards, production-vs-target and fuel-vs-limit SVG charts, shift-lane comparison, daily log table + CSV, **Digital handover sign-off** (publish immutable snapshot with priorities, supersede awaiting revision, incoming acknowledgement locking, handover history, and **View snapshot** inspector with Copy JSON / Download JSON of the locked JSONB payload), then a live deterministic shift handover sheet (Copy handover, Print / Save PDF); follows the active shift selector |
| `/intelligence` | **Ops Intelligence:** explainable predictive-maintenance risk scores with driver weights, route efficiency + fuel variance, what-if recovery simulator (idle → MT, fuel excess → Rp), ranked optimization playbook, AI ops brief (copy / log to `ai_events`), model card and honest limitations |
| `/audit` | **Audit Trail:** read-only append-only audit log explorer: summary stats, search across actor/action/entity/metadata, action-category and page-size filters, event stream with metadata preview and Details dialog (pretty JSON, Copy JSON, UTC + WITA timestamps), pagination and filtered CSV export |
| `/ops-workflow` | Pit-to-barge reference with **three Mermaid diagrams** (physical flow, data-to-decision loop, digital control loop), 8 stage cards, **10 workspace control-module cards** with links/permissions, support lanes and KPI triggers |
| `/ai-governance` | **Manager-only:** AI telemetry stats, active governance controls, live 34-case eval suite, saved runs, recent AI events with thumbs feedback |
| `/settings` | Diesel price benchmark (Manager-only write), appearance, **Field-ready PWA card** (install state, offline queue count, install guidance), dataset stats and guarded demo reset (Manager-only, 10 s rate limit) |

Press **⌘K / Ctrl+K** (or the header **Search** button) anywhere to open the
global **command palette**: jump to any workspace or search live equipment,
work orders, P2H checks, weighbridge tickets, trips, barges, stockpile
movements and quality samples.

Tanya Ops is docked on the right at ≥1280 px, collapses to a rail, and becomes
an overlay/sheet on smaller screens (`⌘J` / `Ctrl+J`). It answers from the
current in-memory workspace snapshot with route-aware suggestions, deep-link
actions and a **Panduan** tour per page.

## Data Model (23 tables)

`users`, `shifts`, `shift_units`, `fuel_prices`, `trips`, `attachments`,
`fuel_issues`, `work_orders`, `field_checks`, `field_check_items`, `audit_log`,
`daily_kpis`, `barge_shipments`, `port_metrics`, `stockpile_movements`, `coal_quality_samples`, `weighbridge_import_batches`, `weighbridge_tickets`, `dispatch_assignments`, `shift_handovers`, `ai_events`, `ai_eval_runs`, `ops_actions`.

Schema, migrations and demo seed live in `db/migrations/0001_init.sql`,
`db/migrations/0002_offline_capture.sql`, `db/migrations/0003_actions.sql`,
`db/migrations/0004_stockpile_quality.sql`, `db/migrations/0005_weighbridge.sql`,
and `scripts/seed.ts` / `lib/db/seed.ts`. `0002` adds
`field_checks.client_request_id` with a partial unique index for offline-sync
idempotency; `0003` adds `ops_actions` (action key, status, assignee,
acknowledgement/resolution columns, resolution note) for Action Center
follow-up; `0004` adds `stockpile_movements` (signed quantity, running
`balance_after_mt` ≥ 0, movement type Opening/Receipt/Load/Adjustment) and
`coal_quality_samples` (source ROM/Stockpile/Barge loading, GAR, moisture, ash,
sulphur); `0005` adds `weighbridge_import_batches` and `weighbridge_tickets`
(unique `ticket_no`, gross > tare, `net_mt = gross_mt - tare_mt`, source
seed/manual/import, optional batch FK, indexes for time/shift/batch); `0006` adds `dispatch_assignments` (one active assignment per truck per shift, status CHECK, cycles completed/target, queue position, indexes for shift/route/queue); `0007` adds `shift_handovers` (immutable JSONB snapshot, headline columns, status Published/Acknowledged/Superseded, prepared/acknowledged actors and notes, `supersedes_id`, partial unique active index on shift + report_date); `0008` adds audit query indexes on created_at/id, action and entity_type/entity_id. Highlights:

- Diesel price is append-only: `fuel_prices` rows have `effective_from`; trips
  and fuel issues keep their own `diesel_price_idr` snapshot so historical cost
  does not change when the Manager updates the benchmark.
- `field_checks` → `field_check_items` (one row per checklist item with
  `result`, `note`, optional photo), linking a failed check to one work order.
- `barge_shipments` status is one-way (`Loading → Sailed → At anchorage →
  Transshipped`); the API rejects skipped steps.
- `audit_log` records actor, role, action, entity and JSON metadata for every
  write; `ai_events` logs every assistant/analyst call.

## AI Governance & Evaluation

- **Deterministic by default:** answers are computed from the validated snapshot
  (`lib/ops-assistant.ts`); no network/model spend unless explicitly enabled.
- **Guards:** out-of-domain (weather, recipes, code, crypto, politics), prompt
  injection, secret/env requests and SQL-style asks return a scope refusal;
  imperative write requests return a read-only action guard with deep-links to
  the correct workspace instead of performing the write.
- **Telemetry:** `/api/ask`, `/api/analyze` and `POST /api/intelligence` require
  a session and insert an `ai_events` row (`actor`, `route`, `question`,
  `intent`, `provider`, `model`, `latency_ms`, `tokens`, `cost_usd`, `refusal`).
  Feedback updates `helpful` and writes an audit row.
- **Cost control:** external Gemini for the Shift Analyst only runs when
  `AI_LLM_ENABLED=true` **and** `GEMINI_API_KEY` are both set server-side;
  token usage and estimated USD cost are logged and failures fall back to the
  local engine. Neither variable is configured for this demo.
- **Evaluation:** `lib/ai-eval.ts` defines **34 deterministic cases** covering
  routing, answers, P2H evidence, port/barge answers, coal-quality spec
  pass/breakdown against illustrative thresholds, predictive-maintenance
  priority, hauling recovery, governance reference and scope/action refusals.
  Tanya has a dedicated `quality_spec` intent: it checks the active port quality
  snapshot (GAR kcal/kg, total moisture, ash, sulphur) against `COAL_SPEC`,
  reports PASS/BREACH with headroom/shortfall per check, verdict count and
  blending guidance on breach, cites illustrative thresholds, links to
  `/stockpile`, and never claims a live lab feed or ADB values.
  `GET /api/ai/evals` runs them live; `POST /api/ai/evals` (Manager-only
  `ai:evaluate`) persists a run to `ai_eval_runs`. CLI: `npm run eval:ai`.
- **Ops Intelligence baseline:** `lib/ops-intelligence.ts` is an explainable
  weighted heuristic (service hours, fuel variance, work orders, P2H failures,
  idle and cycle time) capped at 100, not a calibrated failure probability.
  Idle-to-MT and fuel-excess figures are transparent capacity equivalents. The
  `/intelligence` model card lists inputs, weights, limitations, evaluation
  gates and the data needed (6–12 months of outcomes) before training a real
  survival/classification model.

## Testing & CI

```bash
npm run check    # tsc --noEmit + eslint + 115 Vitest tests + 34/34 AI eval
npm run verify   # check + production build
```

- 16 test files / 115 tests: RBAC matrix, KPI engine, P2H checklist templates,
  Offline queue record/FormData/idempotency/network classification, offline assistant answer, reporting aggregation + shift handover, Action Center derivation/state merge/permission mapping, stockpile ledger reconciliation/window filtering/spec assessment/adjustment validation/manual quality sample validation, weighbridge snapshot reconciliation + ticket validation + CSV parsing/preview/duplicate/cap tests, dispatch lane snapshot/cycle transitions/recommendation scoring/role guards, handover note/acknowledgement validation and WITA date formats, audit trail category/label/WITA/CSV/pagination helpers, command palette page ranking/role filtering/query normalization/group flattening/truncation, Ops Intelligence risk/recovery model, assistant parsing/answer/guards, coal-quality spec answers and PASS/BREACH/no-metrics paths, AI eval suite invariants (34/34).
- `.github/workflows/ci.yml` runs install → typecheck → lint → tests →
  `eval:ai` → `next build` on pushes/PRs to `develop` and `main`.
- Production build is verified with no env files present; API routes are
  dynamic and do not touch Postgres at build time.

## Run Locally

```bash
npm install
cp .env.example .env.local     # fill DATABASE_URL, AUTH_SECRET
npm run db:migrate             # apply schema
npm run db:seed                # deterministic demo dataset (idempotent)
npm run dev                    # http://localhost:3000
```

Generate a secret with `openssl rand -base64 48`. `DATABASE_URL_UNPOOLED` is
used by migration/seed scripts; the app uses pooled `DATABASE_URL`.

## Deploy to Vercel

1. Import `okihita/mineops-ai` in Vercel (framework preset **Next.js**;
   production branch `main`).
2. Set server-only env vars for Production/Preview/Development:
   `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AUTH_SECRET`,
   `BLOB_READ_WRITE_TOKEN` (optional; DB fallback otherwise). Leave
   `AI_LLM_ENABLED` / `GEMINI_API_KEY` unset unless you want external LLM spend.
3. Run `npm run db:migrate && npm run db:seed` against the target Neon branch.
4. Deploy from `main` (CLI `vercel --prod --yes` or the Git integration).
5. `vercel.json` pins Vercel Functions to **`sin1` (Singapore)** so they sit
   next to Neon `aws-ap-southeast-1` — measured `/api/ops/state` latency dropped
   from ~2.8 s (default `iad1`) to ~0.18 s warm.

## Git Flow

- `feature/*` and `docs/*` branches branch off `develop` and merge back with
  `--no-ff`, then are deleted.
- Releases: `release/x.y.z` off `develop` → `--no-ff` into `main` + annotated
  tag `vX.Y.Z` → merged back into `develop`.
- `develop` and `main` are pushed to the public GitHub repo
  [`okihita/mineops-ai`](https://github.com/okihita/mineops-ai).

## Honest Limitations & Next Steps

- **Demo login is deliberately passwordless** for portfolio access. Real
  deployment needs SSO/OIDC, user provisioning and session revocation.
- **Shared demo database:** reset is Manager-only and rate-limited to 10 s, but
  wipes the shared dataset for all visitors. A production multi-tenant setup
  would isolate tenant/site data and snapshot before writes.
- **Evidence storage:** Vercel Blob URLs are unguessable but not private; the app
  reads thumbnails through the authenticated attachment endpoint. Production
  should use private blobs with short-lived signed URLs, malware scanning and
  retention policy.
- **AI:** the deterministic engine answers the known operational intents and
  refuses unknown asks; external LLM phrasing/vision OCR is intentionally gated
  off. Human review remains mandatory for evidence verification and work orders.
  Ops Intelligence is an explainable expert-weighted baseline, not a trained ML
  model — no claim of calibrated failure probabilities.
- **Mobile/PWA:** installable PWA with an offline `/field-checks` queue and
  offline fallback page; it is still not a native App Store/Play app. Queued
  evidence is device-local to that browser until synced (and requires a signed
  session); the service worker caches only static assets, never API responses.
- **Reporting output:** handover export uses the browser print dialog with A4 print CSS; it is not a server-rendered PDF pipeline yet (no PDF queue, templating engine or email delivery), and the printed handover reflects the snapshot at generation time.
- **Action Center scope:** exceptions are re-derived from the live shift snapshot and follow-up state is stored in `ops_actions`; there is no multi-step approval chain, SLA timer or auto-escalation engine yet, and resolving an action records human follow-up without mutating the underlying KPI, P2H or work-order systems.
- **Not yet built:** Docker/self-hosting image, Playwright browser E2E, PDF
  handover delivery, weighbridge/barge ticket ingestion, action SLA escalation and a trained predictive-maintenance model
  (the `/intelligence` model card documents the data and evaluation path).
- All operational data, people, photos and company context are **fictional**;
  this is a portfolio proof-of-work, not a production system for any company.
