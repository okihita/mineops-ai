# MineOps AI — Coal Hauling, Fleet & Fuel Operations MIS

## Why I Built This
I built **MineOps AI** as a live, working proof-of-concept for the **Senior Full Stack Engineer & AI Management** role at **PT Kahayan Pelayaran Nusantara** ([Jobstreet Posting](https://id.jobstreet.com/id/job/96672071)).

Instead of just sending a resume, this project demonstrates end-to-end execution across the core operational requirements of mining digital transformation:
- **Production & Hauling Monitoring:** Multi-shift (`Day` / `Night`) KPI tracking for coal hauled (MT), cycle times, active fleet, and live trip logging.
- **Fuel Management & Cost Control:** Per-unit diesel consumption (`L/MT`) vs. baseline variance alerts and shift fuel cost calculation (IDR).
- **Heavy Equipment Maintenance:** Active work-order tracking with priority levels and status updates.
- **AI-Powered Operational Analyst:** One-click shift anomaly detection and natural-language Q&A over live shift data (runs 100% locally out of the box, with optional Gemini API support via `GEMINI_API_KEY`).

## Tech Stack
- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend:** Next.js Route Handlers (`/api/analyze`)
- **AI:** Local deterministic shift-analysis engine + optional Google Gemini 2.5 Flash

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.
