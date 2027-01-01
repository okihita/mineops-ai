import type { Metadata } from "next";
import Link from "next/link";
import {
  AnchorIcon,
  ArrowRightIcon,
  CompassIcon,
  DrillIcon,
  FactoryIcon,
  FileSignatureIcon,
  FuelIcon,
  GaugeIcon,
  LayersIcon,
  PickaxeIcon,
  ScaleIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShipIcon,
  SparklesIcon,
  TruckIcon,
  WrenchIcon,
  WorkflowIcon,
  ClipboardListIcon,
  type LucideIcon,
} from "lucide-react";
import PageHeader from "@/components/page-header";
import MermaidDiagram from "@/components/mermaid-diagram";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Ops Workflow",
  description:
    "How a coal mining shift runs end to end — from mine planning and overburden stripping to hauling, ROM stockpile, weighbridge, jetty dispatch and the digital control loop that records, audits and hands over the shift.",
};

const MAIN_WORKFLOW = `flowchart LR
  subgraph ROW1["1 · Pit preparation & coal loading"]
    A["01 · Mine planning & survey"] --> B["02 · Overburden stripping"] --> C["03 · Drilling & blasting"] --> D["04 · Coal excavation & loading"]
  end
  subgraph ROW2["2 · Hauling, handling & dispatch"]
    E["05 · Hauling: pit to ROM / jetty"] --> F["06 · ROM stockpile & crushing"] --> G["07 · Weighbridge & quality sampling"] --> H["08 · Jetty & barge dispatch"]
  end
`;

const DATA_FLOW = `flowchart LR
  A["Field records<br/>trips, MT, litres, idle minutes, engine hours"] --> B["Shift dataset<br/>per unit, per shift"]
  B --> C["KPI engine<br/>MT, L/MT, cycle time, variance"]
  C --> D["AI Shift Analyst<br/>summary and natural-language Q&A"]
  D --> E["Action<br/>fuel check, idle relief, work order, handover"]
  E -.-> A
`;

const CONTROL_LOOP = `flowchart LR
  subgraph ROW1["Capture, execute and record"]
    PLAN["Shift plan<br/>+ roster"] --> P2H["P2H field<br/>checks"] --> WO["Work orders<br/>maintenance"] --> DISPATCH["Dispatch<br/>Board"] --> TRIPS["Hauling<br/>trips"] --> WB["Weighbridge<br/>tickets"]
  end
  subgraph ROW2["Assure, hand over and learn"]
    STOCK["Stockpile<br/>+ quality"] --> PORT["Port<br/>+ Barge"] --> HAND["Handover<br/>sign-off"] --> AUDIT["Audit<br/>Trail"] --> INTEL["Ops Intelligence<br/>+ Tanya"]
  end
  WB --> STOCK
  INTEL -.->|next shift| PLAN
`;

type WorkspaceModule = {
  title: string;
  href: string;
  linkLabel: string;
  icon: LucideIcon;
  role: string;
  body: string;
};

const WORKSPACE_MODULES: WorkspaceModule[] = [
  {
    title: "Field Checks & P2H",
    href: "/field-checks",
    linkLabel: "Open Field Checks",
    icon: ClipboardListIcon,
    role: "Capture + verify · offline PWA",
    body: "Pre-start inspections with a required photo per failed item, IndexedDB offline queue with Web Locks and idempotent sync, and automatic safety-priority work orders.",
  },
  {
    title: "Fleet, Trips & Fuel",
    href: "/trips",
    linkLabel: "Open Hauling Trips",
    icon: TruckIcon,
    role: "Shift roster + ledger",
    body: "Roster status, hauling trip ledger, payload and fuel per route, and L/MT variance against unit baselines; Fleet and Fuel & Cost add unit detail and fuel-issue evidence.",
  },
  {
    title: "Dispatch Board",
    href: "/dispatch",
    linkLabel: "Open Dispatch Board",
    icon: GaugeIcon,
    role: "Planner + Manager assign · all roles advance",
    body: "Roster-derived lanes with loader health, truck cycle state machine, queue order and an explainable 0–100 recommendation with confirmation. Manual board — no live GPS claim.",
  },
  {
    title: "Maintenance & Work Orders",
    href: "/maintenance",
    linkLabel: "Open Equipment Maintenance",
    icon: WrenchIcon,
    role: "Workshop queue + schedule",
    body: "Work orders raised manually or from failed P2H checks, service-hour forecast and one-step status workflow feeding the risk baseline and handover watchlist.",
  },
  {
    title: "Stockpile & Quality",
    href: "/stockpile",
    linkLabel: "Open Stockpile & Quality",
    icon: LayersIcon,
    role: "Planner + Manager writes",
    body: "Material ledger closing exactly at 12,480 MT, balance path, weighbridge/draft tolerances, GAR trend, manual lab sample intake with live export-spec preview and audited adjustments.",
  },
  {
    title: "Weighbridge Tickets",
    href: "/weighbridge",
    linkLabel: "Open Weighbridge Tickets",
    icon: ScaleIcon,
    role: "CSV import · port:update",
    body: "72-ticket seeded register tying exactly to the port weighed snapshot, filterable ledger, atomic CSV preview/validation/dedupe and manual ticket entry with live net preview.",
  },
  {
    title: "Port & Barge",
    href: "/port",
    linkLabel: "Open Port & Barge",
    icon: ShipIcon,
    role: "One-way status + Add barge · port:update",
    body: "Jetty quality snapshot, demurrage exposure, one-way Loading → Sailed → At anchorage → Transshipped workflow and manual barge-laycan registration with live spec preview.",
  },
  {
    title: "Reports & Handover",
    href: "/reports",
    linkLabel: "Open Reports & Handover",
    icon: FileSignatureIcon,
    role: "Publish · port:update; acknowledge · trip:create",
    body: "7/30-day performance charts, daily ledger CSV, deterministic handover sheet with A4 print, immutable handover snapshot publish/acknowledge lock and a read-only JSON snapshot inspector.",
  },
  {
    title: "Action Center & Ops Intelligence",
    href: "/actions",
    linkLabel: "Open Action Center",
    icon: SparklesIcon,
    role: "Derived exceptions + baseline",
    body: "Critical/High/Watch exceptions with named owners, audited follow-up and reopening; Ops Intelligence adds explainable maintenance risk, recovery simulator and model card.",
  },
  {
    title: "Audit Trail & AI Governance",
    href: "/audit",
    linkLabel: "Open Audit Trail",
    icon: ShieldCheckIcon,
    role: "Read-only explorer · Manager governance",
    body: "Searchable append-only audit_log with metadata JSON and CSV export; Manager-only AI governance adds read-only guards, telemetry, feedback and the 34-case deterministic eval suite.",
  },
];

type Stage = {
  step: string;
  phase: string;
  title: string;
  icon: LucideIcon;
  summary: string;
  equipment: string;
  data: string;
  kpi: string;
};

const STAGES: Stage[] = [
  {
    step: "01",
    phase: "Pit preparation",
    title: "Mine planning & survey",
    icon: CompassIcon,
    summary:
      "Geology and block models become a short-term dig plan: where to dig, how much coal and overburden to move, and the tonnage target for the shift.",
    equipment:
      "Survey GPS, drones, mine planning and grade-control software.",
    data: "Dig plan, target MT per shift, coal quality by block.",
    kpi: "Plan adherence: actual MT vs shift target.",
  },
  {
    step: "02",
    phase: "Pit preparation",
    title: "Overburden stripping",
    icon: LayersIcon,
    summary:
      "Dozers and excavators remove topsoil and overburden to expose the coal seams, then build and maintain haul roads and disposal dumps.",
    equipment:
      "Dozers, excavators and dump trucks for waste movement.",
    data: "Overburden volume (BCM), haul road condition, dump locations.",
    kpi: "Stripping ratio, haul road quality, dozer utilisation.",
  },
  {
    step: "03",
    phase: "Pit preparation",
    title: "Drilling & blasting",
    icon: DrillIcon,
    summary:
      "Drill rigs prepare blast holes and blasting fractures the rock so excavators can load efficiently. Poor fragmentation drives fuel burn and cycle time up.",
    equipment: "Drill rigs, explosive loading trucks, blast crew.",
    data: "Blast design, fragmentation quality, drilled metres.",
    kpi: "Excavator digging rate and fuel per MT.",
  },
  {
    step: "04",
    phase: "Coal extraction",
    title: "Coal excavation & loading",
    icon: PickaxeIcon,
    summary:
      "Hydraulic excavators load coal from the pit loading bay into dump trucks. The balance between excavator capacity and truck count sets the pace of the shift.",
    equipment:
      "Excavators (Komatsu PC1250, Hitachi EX1200) and loading bays.",
    data: "Truck loads per hour, loading wait time, idle minutes.",
    kpi: "Excavator idle, truck queue and loading cycle.",
  },
  {
    step: "05",
    phase: "Hauling",
    title: "Hauling to ROM or jetty",
    icon: TruckIcon,
    summary:
      "Dump trucks move coal from the pit to the ROM stockpile or toward the jetty. Route grade, road condition and crusher queues show up as cycle and fuel variance.",
    equipment:
      "Dump trucks (Komatsu HD785, CAT 777E, Volvo A45G).",
    data: "Trips, payload MT, fuel litres, cycle minutes, idle time.",
    kpi: "MT hauled, L/MT vs baseline, average cycle time, idle ≥ 60 min.",
  },
  {
    step: "06",
    phase: "Coal handling",
    title: "ROM stockpile & crushing",
    icon: FactoryIcon,
    summary:
      "Coal is pushed, blended and crushed to product size before dispatch. Stockpile reconciliation keeps physical tonnes aligned with the record.",
    equipment: "Dozers, crusher, stacker/conveyor and stockpile surveys.",
    data: "Stockpile balance, crusher throughput, blend ratio.",
    kpi: "Crusher queue time and stockpile variance.",
  },
  {
    step: "07",
    phase: "Quality & dispatch",
    title: "Weighbridge & quality sampling",
    icon: ScaleIcon,
    summary:
      "Every dispatched load crosses the weighbridge and is sampled for moisture, ash, sulphur and calorific value so shipments meet buyer specifications.",
    equipment: "Weighbridge, sampling lab and survey.",
    data: "Net tonnes per ticket, GAR, moisture, ash and sulphur quality results.",
    kpi: "Weighbridge accuracy and specification compliance.",
  },
  {
    step: "08",
    phase: "Quality & dispatch",
    title: "Jetty & barge dispatch",
    icon: ShipIcon,
    summary:
      "Coal moves from the jetty to barges and mother vessels for shipment. Dispatch readiness depends on a clean handover from hauling, stockpile and quality data.",
    equipment: "Jetty conveyor/loader, barges and transshipment vessel.",
    data: "Barge loaded tonnage, dispatch schedule, handover report.",
    kpi: "Shipped vs planned MT and turnaround time.",
  },
];

const SUPPORT_LANES = [
  {
    title: "Fuel management",
    icon: FuelIcon,
    body:
      "Bowser and station issues are measured per unit. Litres per MT above the unit baseline flag injector, filter, tyre or grade problems before they become cost.",
  },
  {
    title: "Preventive maintenance",
    icon: WrenchIcon,
    body:
      "Engine hours drive service intervals. Units within 25 hours of their interval are scheduled into the workshop before a breakdown removes capacity from the shift.",
  },
  {
    title: "Shift control & handover",
    icon: ClipboardListIcon,
    body:
      "Two shifts per day hand over MT hauled, trips, fuel, idle minutes, open work orders and anomalies so the next supervisor starts from facts, not memory.",
  },
];

const KPI_ROWS = [
  {
    kpi: "Coal hauled",
    formula: "Sum of dump-truck payload (MT) for the shift",
    watch: "Below shift target",
    action: "Rebalance fleet, relieve queue, check loading bay",
  },
  {
    kpi: "Fuel burn",
    formula: "Truck litres ÷ payload MT, per unit",
    watch: "+15% above the unit baseline",
    action: "Inspect injectors, air filter, tyres and grade → work order",
  },
  {
    kpi: "Cycle time",
    formula: "Average loaded cycle per truck",
    watch: "Rising > 10% versus recent shift",
    action: "Check crusher queue, loading wait and haul road",
  },
  {
    kpi: "Idle time",
    formula: "Idle minutes per unit",
    watch: "≥ 60 min in a shift",
    action: "Investigate loading bay or stockpile bottleneck",
  },
  {
    kpi: "Maintenance due",
    formula: "Engine hours vs service interval",
    watch: "Within 25 engine hours",
    action: "Schedule unit handover to the workshop",
  },
];

export default function OpsWorkflowPage() {
  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Ops Workflow" },
        ]}
      >
        <Badge variant="outline">Field reference</Badge>
      </PageHeader>

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
          <section className="space-y-3">
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            >
              Kalimantan Coal Pit A/B/C
            </Badge>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance md:text-3xl">
              From pit to barge: the coal mining &amp; fleet workflow
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground md:text-base">
              A coal mining shift is a chain of dependent stages. Overburden
              must move before coal is exposed, coal must be loaded before it
              can be hauled, and every tonne must be weighed and sampled before
              it ships. Fleet data captures what happens at each handover, and
              MineOps wraps that material chain in an auditable digital control
              loop — from P2H checks and dispatch lanes to locked handover
              snapshots and the append-only audit trail.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="secondary">8 workflow stages</Badge>
              <Badge variant="secondary">3 Mermaid diagrams</Badge>
              <Badge variant="secondary">10 control modules</Badge>
              <Badge variant="secondary">5 shift KPI triggers</Badge>
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <WorkflowIcon className="size-4 text-amber-600 dark:text-amber-400" />
                End-to-end operations workflow
              </CardTitle>
              <CardDescription>
                Stages run left to right and continue from the first row into
                stage 05 on the second row. Cross-cutting support lanes —
                workshop, fuel and shift control — are detailed below the
                stages.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MermaidDiagram
                chart={MAIN_WORKFLOW}
                label="Coal mining and fleet workflow: pit preparation, coal extraction and hauling, coal handling and dispatch, with continuous support and control."
                className="min-w-[520px] max-w-[820px]"
              />
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-0 w-6 border-t-2 border-muted-foreground/60" />
                  Material flow
                </span>
                <span>
                  Support lanes: workshop &amp; maintenance · fuel management ·
                  shift control
                </span>
              </div>
            </CardContent>
          </Card>

          <section aria-labelledby="stages-heading" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2
                id="stages-heading"
                className="font-heading text-lg font-semibold tracking-tight"
              >
                Stage-by-stage breakdown
              </h2>
              <span className="text-xs text-muted-foreground">
                Day and night shift, 12 hours each
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {STAGES.map((stage) => (
                <Card key={stage.step} className="h-full">
                  <CardHeader className="gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                          <stage.icon className="size-4" />
                        </span>
                        <div>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Stage {stage.step}
                          </p>
                          <CardTitle className="text-base">
                            {stage.title}
                          </CardTitle>
                        </div>
                      </div>
                      <Badge
                        variant="secondary"
                        className="shrink-0 text-[10px]"
                      >
                        {stage.phase}
                      </Badge>
                    </div>
                    <CardDescription className="text-[13px] leading-relaxed">
                      {stage.summary}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3 text-xs">
                    <Separator />
                    <dl className="grid grid-cols-[86px_1fr] gap-x-3 gap-y-2">
                      <dt className="text-muted-foreground">Equipment</dt>
                      <dd>{stage.equipment}</dd>
                      <dt className="text-muted-foreground">Data captured</dt>
                      <dd>{stage.data}</dd>
                      <dt className="text-muted-foreground">Watch KPI</dt>
                      <dd>{stage.kpi}</dd>
                    </dl>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                How field data becomes a shift decision
              </CardTitle>
              <CardDescription>
                Every trip sheet, litre and engine hour feeds one loop: collect
                field records, compute shift KPIs, explain anomalies and turn
                them into an action for the next handover.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MermaidDiagram
                chart={DATA_FLOW}
                label="Data flow from field records to the shift dataset, KPI engine, AI shift analyst, and operational action, which feeds back into field records."
                className="min-w-[640px]"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <SearchIcon className="size-4 text-amber-600 dark:text-amber-400" />
                Digital control loop and workspace map
              </CardTitle>
              <CardDescription>
                The physical stages above are wrapped by a second loop: capture
                evidence, plan and dispatch, record tonnes and quality, sign the
                handover, then keep every write accountable in the audit log.
                The same loop powers the header Search button and ⌘K command
                palette over role-filtered pages and eight live record tables.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <MermaidDiagram
                chart={CONTROL_LOOP}
                label="Digital control loop: shift plan and roster to P2H field checks, work orders, Dispatch Board, hauling trips, weighbridge tickets, stockpile and quality, Port and Barge, handover sign-off, Audit Trail, Ops Intelligence and Tanya, feeding back to the next shift plan."
                className="min-w-[760px] max-w-[1100px]"
              />
              <p className="text-[11px] text-muted-foreground">
                Solid arrows follow the shift record; the dashed arrow feeds the
                next plan. No live GPS, weighbridge hardware, lab instrument,
                barge or tug feed is connected — every record is manual or
                seeded demo evidence and every write is audited.
              </p>
            </CardContent>
          </Card>

          <section aria-labelledby="modules-heading" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2
                id="modules-heading"
                className="font-heading text-lg font-semibold tracking-tight"
              >
                How each workspace closes the loop
              </h2>
              <span className="text-xs text-muted-foreground">
                Planner, Manager and Field Supervisor permissions apply
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {WORKSPACE_MODULES.map((module) => (
                <Card key={module.title} className="flex h-full flex-col">
                  <CardHeader className="gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                        <module.icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <CardTitle className="text-base">
                          {module.title}
                        </CardTitle>
                        <Badge
                          variant="secondary"
                          className="h-auto text-[10px] leading-tight whitespace-normal"
                        >
                          {module.role}
                        </Badge>
                      </div>
                    </div>
                    <CardDescription className="text-[12.5px] leading-relaxed">
                      {module.body}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full gap-1.5 text-xs"
                    >
                      <Link href={module.href}>
                        {module.linkLabel}
                        <ArrowRightIcon className="size-3.5" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section aria-labelledby="support-heading" className="space-y-3">
            <h2
              id="support-heading"
              className="font-heading text-lg font-semibold tracking-tight"
            >
              Continuous support lanes
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              {SUPPORT_LANES.map((lane) => (
                <Card key={lane.title} size="sm">
                  <CardHeader>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <lane.icon className="size-4" />
                    </span>
                    <CardTitle className="mt-1 text-sm">
                      {lane.title}
                    </CardTitle>
                    <CardDescription className="text-[13px] leading-relaxed">
                      {lane.body}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AnchorIcon className="size-4 text-amber-600 dark:text-amber-400" />
                KPIs and anomaly triggers
              </CardTitle>
              <CardDescription>
                Thresholds behind the flagged anomalies on the Shift Dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="px-3">KPI</TableHead>
                      <TableHead className="px-3">Formula</TableHead>
                      <TableHead className="px-3">Watch when</TableHead>
                      <TableHead className="px-3">Typical action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {KPI_ROWS.map((row) => (
                      <TableRow key={row.kpi}>
                        <TableCell className="px-3 py-3 align-top font-medium">
                          {row.kpi}
                        </TableCell>
                        <TableCell className="px-3 py-3 align-top whitespace-normal text-muted-foreground">
                          {row.formula}
                        </TableCell>
                        <TableCell className="px-3 py-3 align-top whitespace-normal">
                          {row.watch}
                        </TableCell>
                        <TableCell className="px-3 py-3 align-top whitespace-normal text-muted-foreground">
                          {row.action}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardHeader>
              <CardTitle className="text-base">
                See the workflow in the live dashboard
              </CardTitle>
              <CardDescription>
                The Shift Dashboard turns this workflow into numbers you can
                inspect: fleet status, fuel variance, work orders and the AI
                Shift Analyst.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/">
                  Open Shift Dashboard
                  <ArrowRightIcon />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
            <span>
              MineOps AI · Ops Workflow · Illustrative reference for the demo
              dataset.
            </span>
            <Link
              href="/"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Back to Shift Dashboard
            </Link>
          </footer>
        </div>
      </div>
    </>
  );
}
