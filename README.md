# MineOps AI — Coal Hauling, Fleet & Fuel Operations MIS

## Why I Built This
I built **MineOps AI** as a live, working proof-of-concept for the **Senior Full Stack Engineer & AI Management** role at **PT Kahayan Pelayaran Nusantara** ([Jobstreet Posting](https://id.jobstreet.com/id/job/96672071)).

Instead of just sending a resume, this project demonstrates end-to-end execution across the core operational requirements of mining digital transformation:

- **Production & Hauling Monitoring:** Day/Night shift KPI strip for coal hauled (MT vs target), active fleet, fuel rate vs flag limit, cycle time and anomalies — plus a persistent hauling trip ledger (120 seeded trips, filters, pagination, CSV export, validated manual trip logging).
- **Fleet & Units workspace:** searchable/filterable fleet roster with unit detail sheets (fuel variance vs baseline, service hours remaining, recent trips, related work orders).
- **Fuel Management & Cost Control:** per-truck `L/MT` vs baseline variance, cost by route, fuel issue ledger with logging dialog, and an editable diesel benchmark.
- **Heavy Equipment Maintenance:** shared work-order queue (create, update status), preventive maintenance schedule sorted by engine hours, and a live sidebar badge for active orders.
- **Ops Workflow reference:** pit-to-barge workflow page with two Mermaid diagrams, stage-by-stage cards, support lanes and KPI/anomaly triggers.
- **Tanya Ops right-side assistant:** docked panel at ≥1280px, collapsed rail when closed, mobile sheet and sidebar entry, shared conversation, route-aware suggestion chips, deep-link actions, read-only guardrails and a **Panduan** page guide with persisted progress (`⌘J` / `Ctrl+J`).
- **Workspace settings:** diesel price, light/dark theme, demo dataset stats and a reset-demo confirmation.

## Screens & Data
| Route | Purpose |
|---|---|
| `/` | Shift Dashboard (KPIs, workspace cards for Fleet/Trips/Fuel/Maintenance, AI Shift Analyst) |
| `/fleet` | Fleet & Units roster with detail sheet |
| `/trips` | Hauling Trips ledger |
| `/fuel` | Fuel & Cost control |
| `/maintenance` | Equipment Maintenance |
| `/ops-workflow` | Ops Workflow reference with Mermaid diagrams |
| `/settings` | Workspace settings and demo reset |

Demo data is seeded and persisted in browser `localStorage` (`mineops.ops.v1`) — no database, auth or server persistence. Reset it from **Settings → Reset demo data**. Figures are illustrative.

## Tech Stack
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (radix-ui), lucide-react, Sonner, Mermaid 13
- **Backend routes:** `/api/analyze` (AI Shift Analyst) and `/api/ask` (Tanya Ops grounded answer engine)
- **AI:** deterministic local engine by default; optional server-side Google Gemini (`GEMINI_API_KEY`) for `/api/analyze`

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

Checks:
```bash
npx tsc --noEmit
npm run lint
npm run build
```
