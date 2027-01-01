import type { Pool, PoolClient } from "pg";
import {
  SHIFTS,
  INITIAL_WORK_ORDERS,
  computeShiftKPIs,
  type FleetUnit,
  type ShiftId,
} from "@/lib/fleet-data";
import {
  createSeedFuelIssues,
  createSeedTrips,
  type BargeShipment,
  type DailyKpi,
} from "@/lib/ops-store";
import {
  checklistFor,
  checkTypeFor,
  isSafetyCriticalKey,
} from "@/lib/field-check-templates";
import type { UserRole } from "@/lib/rbac";
import { deriveTargetCycles } from "@/lib/dispatch";
import { seedInitialHandover } from "./handover";

export interface DemoUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    email: "andi.supervisor@demo.mineops.id",
    name: "Andi Saputra",
    role: "field_supervisor",
    title: "Field Supervisor — Pit A/B",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    email: "sari.planner@demo.mineops.id",
    name: "Sari Wulandari",
    role: "ops_planner",
    title: "Ops Planner & Dispatch",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    email: "rudi.manager@demo.mineops.id",
    name: "Rudi Hartono",
    role: "manager",
    title: "Operations Manager",
  },
];

const DAY_MS = 86_400_000;

function isoDateOffset(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}

function hoursAgo(hours: number): Date {
  return new Date(Date.now() - hours * 3_600_000);
}

function daysAgo(days: number, hours = 0): Date {
  return new Date(Date.now() - days * DAY_MS - hours * 3_600_000);
}

function witaDateParts(date = new Date()): { isoDate: string; compact: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  return {
    isoDate: `${year}-${month}-${day}`,
    compact: `${year.slice(-2)}${month}${day}`,
  };
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Deterministic pseudo-random in [0, 1) so reseeding is repeatable. */
function prand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43_758.5453;
  return x - Math.floor(x);
}

function buildDailyKpis(): DailyKpi[] {
  const rows: DailyKpi[] = [];
  (["day", "night"] as ShiftId[]).forEach((shiftId, shiftIndex) => {
    const shift = SHIFTS[shiftId];
    const totalUnits = shift.units.length;

    for (let offset = 29; offset >= 0; offset -= 1) {
      const date = isoDateOffset(-offset);
      const seed = offset * 2 + shiftIndex + 1;
      const dieselPrice = offset <= 12 ? 14500 : 14200;

      if (offset === 0) {
        const kpis = computeShiftKPIs(shift.units, dieselPrice);
        const obBCM = shiftId === "day" ? 13_824 : 9_345;
        rows.push({
          date,
          shiftId,
          coalMT: kpis.totalCoalMT,
          targetMT: shift.targetMT,
          obBCM,
          strippingRatio: round(obBCM / Math.max(kpis.totalCoalMT, 1), 3),
          fuelLiters: kpis.totalFuelL,
          dieselPrice,
          dieselCostIDR: kpis.fuelCostIDR,
          avgCycleMinutes: Math.round(kpis.avgCycle),
          activeUnits: kpis.activeCount,
          totalUnits,
          anomalyCount: kpis.anomalyCount,
          rainfallMM: shiftId === "day" ? 4.5 : 2.0,
          downtimeMinutes: shiftId === "day" ? 25 : 40,
        });
        continue;
      }

      const rainfallMM = round(prand(seed) * 34, 1);
      const downtimeMinutes = Math.round(
        rainfallMM * 2.1 + prand(seed + 0.7) * 55
      );
      const weatherFactor = rainfallMM > 22 ? 0.88 : 1;
      const coalMT = Math.round(
        (shift.targetMT * (0.84 + prand(seed + 1.3) * 0.23) * weatherFactor) /
          10
      ) * 10;
      const fuelRate = 0.57 + prand(seed + 2.1) * 0.07;
      const fuelLiters = Math.round(coalMT * fuelRate);
      const obBCM = Math.round(coalMT * (3.25 + prand(seed + 3.1) * 0.75));
      const totalActive =
        shiftId === "day"
          ? 7 + Math.round(prand(seed + 4) * 2)
          : 4 + Math.round(prand(seed + 4) * 1);

      rows.push({
        date,
        shiftId,
        coalMT,
        targetMT: shift.targetMT,
        obBCM,
        strippingRatio: round(obBCM / Math.max(coalMT, 1), 3),
        fuelLiters,
        dieselPrice,
        dieselCostIDR: fuelLiters * dieselPrice,
        avgCycleMinutes: Math.round(38 + prand(seed + 5) * 11),
        activeUnits: Math.min(totalUnits, totalActive),
        totalUnits,
        anomalyCount: Math.round(prand(seed + 6) * 3),
        rainfallMM,
        downtimeMinutes,
      });
    }
  });
  return rows;
}

function buildShipments(): BargeShipment[] {
  return [
    {
      id: "BGE-3001",
      bargeName: "BG Anjungan 08",
      tugName: "TB Sejahtera 12",
      jetty: "Jetty A — Pit B river",
      destination: "Muara Berau anchorage",
      coalMT: 7800,
      qualityGAR: 4200,
      ashPct: 5.4,
      moisturePct: 28.5,
      sulphurPct: 0.8,
      status: "Loading",
      laycanStart: isoDateOffset(-1),
      laycanEnd: isoDateOffset(2),
      demurrageUSD: 0,
      remarks: "Loading 62% complete; draft survey pending after completion.",
    },
    {
      id: "BGE-3002",
      bargeName: "BG Anjungan 09",
      tugName: "TB Sejahtera 14",
      jetty: "Jetty A — Pit B river",
      destination: "Muara Berau anchorage",
      coalMT: 8200,
      qualityGAR: 4150,
      ashPct: 5.6,
      moisturePct: 29.1,
      sulphurPct: 0.82,
      status: "At anchorage",
      laycanStart: isoDateOffset(-4),
      laycanEnd: isoDateOffset(-1),
      demurrageUSD: 18500,
      remarks: "Awaiting floating crane window; 2 days demurrage accrued.",
    },
    {
      id: "BGE-3003",
      bargeName: "BG Sungai 04",
      tugName: "TB Bahari 07",
      jetty: "Jetty B — ROM conveyor",
      destination: "Taboneo anchorage",
      coalMT: 7500,
      qualityGAR: 4280,
      ashPct: 5.0,
      moisturePct: 27.8,
      sulphurPct: 0.71,
      status: "Sailed",
      laycanStart: isoDateOffset(-5),
      laycanEnd: isoDateOffset(-2),
      demurrageUSD: 0,
      remarks: "Sailed on schedule; ETA anchorage in 18 hours.",
    },
    {
      id: "BGE-3004",
      bargeName: "BG Anjungan 10",
      tugName: "TB Sejahtera 15",
      jetty: "Jetty A — Pit B river",
      destination: "Muara Berau anchorage",
      coalMT: 8100,
      qualityGAR: 4190,
      ashPct: 5.3,
      moisturePct: 28.9,
      sulphurPct: 0.78,
      status: "Transshipped",
      laycanStart: isoDateOffset(-8),
      laycanEnd: isoDateOffset(-4),
      demurrageUSD: 0,
      remarks: "Transshipped to mother vessel; draft survey variance +0.42%.",
    },
    {
      id: "BGE-3005",
      bargeName: "BG Anjungan 11",
      tugName: "TB Sejahtera 16",
      jetty: "Jetty B — ROM conveyor",
      destination: "Taboneo anchorage",
      coalMT: 8500,
      qualityGAR: 4210,
      ashPct: 5.2,
      moisturePct: 28.3,
      sulphurPct: 0.76,
      status: "Loading",
      laycanStart: isoDateOffset(0),
      laycanEnd: isoDateOffset(3),
      demurrageUSD: 0,
      remarks: "Loading slot 20:00; barge alongside jetty B.",
    },
    {
      id: "BGE-3006",
      bargeName: "BG Sungai 06",
      tugName: "TB Bahari 09",
      jetty: "Jetty A — Pit B river",
      destination: "Muara Berau anchorage",
      coalMT: 7900,
      qualityGAR: 4160,
      ashPct: 5.5,
      moisturePct: 28.8,
      sulphurPct: 0.81,
      status: "Sailed",
      laycanStart: isoDateOffset(-2),
      laycanEnd: isoDateOffset(1),
      demurrageUSD: 0,
      remarks: "Tug and barge departed 04:10 WITA; river transit clear.",
    },
  ];
}

const SEED_AI_EVENTS: Array<{
  hoursAgo: number;
  actor: "field_supervisor" | "ops_planner" | "manager";
  question: string;
  intent: string;
  answer: string;
  refusal: boolean;
  helpful: boolean | null;
}> = [
  {
    hoursAgo: 1.2,
    actor: "ops_planner",
    question: "Which trucks are burning excess fuel?",
    intent: "fuel_excess",
    answer:
      "Fuel variance on Day Shift: truck average 0.61 L/MT. Flagged: DT-104 (0.80 vs 0.62), DT-108 (0.74 vs 0.58).",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 2.6,
    actor: "manager",
    question: "Summarize this shift",
    intent: "summary",
    answer:
      "Shift summary: 3,840 MT vs 4,200 MT target (91%). 7 of 10 units operating. Flagged anomalies: DT-104, DT-108, EX-07.",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 4.1,
    actor: "field_supervisor",
    question: "Please reset the demo data",
    intent: "guard_action",
    answer:
      "I am a read-only assistant and cannot change operational records. Use Settings (Manager) to reset demo data.",
    refusal: true,
    helpful: true,
  },
  {
    hoursAgo: 7.4,
    actor: "ops_planner",
    question: "Show open work orders",
    intent: "work_orders",
    answer:
      "Work order queue: 1 open, 1 in progress, 3 resolved. WO-2041 DT-104 Critical In Progress; WO-2042 EX-07 High Open.",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 9.8,
    actor: "ops_planner",
    question: "What are the maintenance risks?",
    intent: "maintenance_risk",
    answer:
      "Maintenance risk: DT-104 at 5,248/5,250 engine hours and EX-07 at 7,495/7,500. Schedule service within 25 engine hours.",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 13.5,
    actor: "manager",
    question: "What is the diesel cost this shift?",
    intent: "cost",
    answer:
      "Fuel & cost on Day Shift: 4,063 L at Rp 14,500/L = Rp 58.9M. Truck fuel rate 0.61 L/MT across 3,840 MT.",
    refusal: false,
    helpful: null,
  },
  {
    hoursAgo: 18.2,
    actor: "field_supervisor",
    question: "What is the weather today?",
    intent: "guard_scope",
    answer:
      "I only answer questions about this MineOps shift — fleet, hauling, fuel, maintenance and the pit-to-barge workflow.",
    refusal: true,
    helpful: true,
  },
  {
    hoursAgo: 21.6,
    actor: "ops_planner",
    question: "Which route burns the most fuel?",
    intent: "route_flow",
    answer:
      "Route flow on Day Shift: Pit A -> ROM Stockpile has 3 trucks and the highest fuel burn; DT-108 adds a queue bottleneck.",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 26.3,
    actor: "manager",
    question: "Which truck performed best?",
    intent: "top_truck",
    answer:
      "Top dump truck on Day Shift: DT-109 (Komatsu HD785-7, Pit A -> ROM Stockpile) with 840 MT across 15 trips.",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 31.7,
    actor: "ops_planner",
    question: "What trips were recorded this shift?",
    intent: "trips",
    answer:
      "Hauling trips for Day Shift: 72 trips recorded in the ledger, 3,840 MT hauled, average payload 53.3 MT.",
    refusal: false,
    helpful: null,
  },
  {
    hoursAgo: 36.4,
    actor: "field_supervisor",
    question: "Explain the pit-to-barge workflow",
    intent: "workflow",
    answer:
      "The pit-to-barge workflow runs planning, topsoil and overburden, coal getting, hauling, ROM crushing, weighbridge and sampling, then jetty, barge and transshipment.",
    refusal: false,
    helpful: true,
  },
  {
    hoursAgo: 42.9,
    actor: "manager",
    question: "Shift overview",
    intent: "summary",
    answer:
      "Night shift: 2,670 MT vs 3,800 MT target (70%), 4 of 5 units operating, 65.1% of last 7-day fuel budget used.",
    refusal: false,
    helpful: null,
  },
];

interface SeedWorkOrder {
  id: string;
  unitId: string;
  priority: "Critical" | "High" | "Routine";
  issue: string;
  assignedTo: string;
  status: "Open" | "In Progress" | "Resolved";
  createdHoursAgo: number;
  resolvedHoursAgo: number | null;
}

const SEED_WORK_ORDERS: SeedWorkOrder[] = [
  {
    id: "WO-2038",
    unitId: "DT-105",
    priority: "High",
    issue: "Brake line inspection after P2H note; air in rear circuit",
    assignedTo: "Workshop Team A",
    status: "Resolved",
    createdHoursAgo: 96,
    resolvedHoursAgo: 72,
  },
  {
    id: "WO-2039",
    unitId: "DZ-01",
    priority: "Routine",
    issue: "Haul road grader blade replacement — Pit A main ramp",
    assignedTo: "Workshop Team B",
    status: "Resolved",
    createdHoursAgo: 74,
    resolvedHoursAgo: 50,
  },
  {
    id: "WO-2040",
    unitId: "EX-03",
    priority: "High",
    issue: "Hydraulic hose seep at boom cylinder seal; cleaned and re-torqued",
    assignedTo: "Field Mechanic B",
    status: "Resolved",
    createdHoursAgo: 49,
    resolvedHoursAgo: 25,
  },
  ...INITIAL_WORK_ORDERS.map((order, index) =>
    index === 0
      ? {
          ...order,
          createdHoursAgo: 4,
          resolvedHoursAgo: null,
        }
      : {
          ...order,
          createdHoursAgo: 2.5,
          resolvedHoursAgo: null,
        }
  ),
];

interface SeedFieldCheckSpec {
  code: string;
  shiftId: ShiftId;
  unitId: string;
  unitType: FleetUnit["type"];
  inspectorRole: "field_supervisor";
  status: "Open" | "Verified" | "Closed";
  failedCount: number;
  workOrderId: string | null;
  checkedHoursAgo: number;
  verifiedHoursAgo: number | null;
  notes: string;
  failures: Record<string, { note: string; photoUrl: string }>;
}

const SEED_FIELD_CHECKS: SeedFieldCheckSpec[] = [
  {
    code: "FC-1001",
    shiftId: "day",
    unitId: "DT-104",
    unitType: "Dump Truck",
    inspectorRole: "field_supervisor",
    status: "Open",
    failedCount: 1,
    workOrderId: "WO-2041",
    checkedHoursAgo: 1.5,
    verifiedHoursAgo: null,
    notes: "Defect raised; unit held in workshop bay pending tyre replacement.",
    failures: {
      tyres_wheels: {
        note: "Rear right outer tyre cut ~4 cm, cords visible.",
        photoUrl: "/demo-evidence/tyre-cut.svg",
      },
    },
  },
  {
    code: "FC-1002",
    shiftId: "night",
    unitId: "DT-109",
    unitType: "Dump Truck",
    inspectorRole: "field_supervisor",
    status: "Closed",
    failedCount: 1,
    workOrderId: null,
    checkedHoursAgo: 20,
    verifiedHoursAgo: 18,
    notes: "Mirror glass replaced by workshop before dispatch; re-checked pass.",
    failures: {
      mirrors_camera: {
        note: "Left mirror glass cracked; housing intact.",
        photoUrl: "/demo-evidence/mirror-crack.svg",
      },
    },
  },
  {
    code: "FC-1003",
    shiftId: "day",
    unitId: "EX-07",
    unitType: "Excavator",
    inspectorRole: "field_supervisor",
    status: "Verified",
    failedCount: 1,
    workOrderId: "WO-2042",
    checkedHoursAgo: 2.5,
    verifiedHoursAgo: 1.2,
    notes: "Hydraulic seep at boom cylinder seal; pressure test requested.",
    failures: {
      boom_hoses_cylinders: {
        note: "Hydraulic seep at boom cylinder seal; oil trace on rod.",
        photoUrl: "/demo-evidence/hose-seep.svg",
      },
    },
  },
];

async function insertAuditSeed(
  client: PoolClient,
  entry: {
    actorId: string | null;
    actorName: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
    createdAt: Date;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO audit_log (actor_id, actor_name, actor_role, action, entity_type, entity_id, metadata, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      entry.actorId,
      entry.actorName,
      entry.actorRole,
      entry.action,
      entry.entityType,
      entry.entityId,
      JSON.stringify(entry.metadata ?? {}),
      entry.createdAt,
    ]
  );
}

async function insertFieldCheck(
  client: PoolClient,
  spec: SeedFieldCheckSpec,
  inspector: { id: string; name: string },
  verifier: { id: string } | null
): Promise<string> {
  const checkedAt = hoursAgo(spec.checkedHoursAgo);
  const verifiedAt = spec.verifiedHoursAgo
    ? hoursAgo(spec.verifiedHoursAgo)
    : null;
  const checkType = checkTypeFor(spec.unitType);
  const checkResult = await client.query<{ id: string }>(
    `INSERT INTO field_checks
      (check_code, shift_id, unit_id, check_type, inspector_id, inspector_name, status, notes, failed_count, work_order_id, checked_at, verified_by, verified_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING id`,
    [
      spec.code,
      spec.shiftId,
      spec.unitId,
      checkType,
      inspector.id,
      inspector.name,
      spec.status,
      spec.notes,
      spec.failedCount,
      spec.workOrderId,
      checkedAt,
      verifiedAt ? verifier?.id ?? null : null,
      verifiedAt,
      checkedAt,
    ]
  );
  const checkId = checkResult.rows[0].id;
  const template = checklistFor(spec.unitType);

  for (let index = 0; index < template.length; index += 1) {
    const item = template[index];
    const failure = spec.failures[item.key];
    const result = failure ? "fail" : "pass";
    let photoUrl: string | null = null;
    let photoAttachmentId: string | null = null;

    if (failure) {
      photoUrl = failure.photoUrl;
      const attachment = await client.query<{ id: string }>(
        `INSERT INTO attachments (kind, file_name, mime_type, size_bytes, storage, url, uploaded_by)
         VALUES ('field_check_photo', $1, 'image/svg+xml', 3200, 'url', $2, $3)
         RETURNING id`,
        [
          failure.photoUrl.split("/").pop() ?? "evidence.svg",
          failure.photoUrl,
          inspector.id,
        ]
      );
      photoAttachmentId = attachment.rows[0].id;
    }

    await client.query(
      `INSERT INTO field_check_items
        (check_id, item_key, label, result, note, photo_url, photo_attachment_id, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        checkId,
        item.key,
        item.label,
        result,
        failure?.note ?? "",
        photoUrl,
        photoAttachmentId,
        index,
      ]
    );
  }

  if (spec.workOrderId) {
    await client.query(
      "UPDATE work_orders SET source_check_id = $1 WHERE id = $2",
      [checkId, spec.workOrderId]
    );
  }
  return checkId;
}

export async function seedDatabase(pool: Pool): Promise<void> {
  const client = await pool.connect();
  let committed = false;
  try {
    await client.query("BEGIN");
    await client.query(
      `TRUNCATE TABLE
        field_check_items, field_checks, work_orders, attachments, fuel_issues,
        trips, shift_units, daily_kpis, barge_shipments, port_metrics,
        stockpile_movements, coal_quality_samples,
        weighbridge_tickets, weighbridge_import_batches,
        dispatch_assignments,
        shift_handovers,
        ai_events, ai_eval_runs, audit_log, ops_actions, fuel_prices, shifts, users
       RESTART IDENTITY CASCADE`
    );

    const userIds: Record<string, string> = {};
    for (const user of DEMO_USERS) {
      const result = await client.query<{ id: string }>(
        `INSERT INTO users (id, email, name, role, title) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [user.id, user.email, user.name, user.role, user.title]
      );
      userIds[user.email] = result.rows[0].id;
    }
    const supervisorId = userIds["andi.supervisor@demo.mineops.id"];
    const plannerId = userIds["sari.planner@demo.mineops.id"];
    const managerId = userIds["rudi.manager@demo.mineops.id"];

    for (const shiftId of ["day", "night"] as ShiftId[]) {
      const shift = SHIFTS[shiftId];
      await client.query(
        `INSERT INTO shifts (id, label, site, target_mt, hours_label) VALUES ($1,$2,$3,$4,$5)`,
        [
          shift.id,
          shift.label,
          shift.site,
          shift.targetMT,
          shiftId === "day" ? "06:00 – 18:00 WITA" : "18:00 – 06:00 WITA",
        ]
      );
      for (const unit of shift.units) {
        await client.query(
          `INSERT INTO shift_units
            (shift_id, unit_id, model, type, route, trips, payload_mt, fuel_liters, baseline_l_per_mt, idle_minutes, cycle_minutes, engine_hours, service_interval_hours, status, note)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            shiftId,
            unit.id,
            unit.model,
            unit.type,
            unit.route,
            unit.trips,
            unit.payloadMT,
            unit.fuelLiters,
            unit.baselineLitersPerMT,
            unit.idleMinutes,
            unit.cycleMinutes,
            unit.engineHours,
            unit.serviceIntervalHours,
            unit.status,
            unit.note,
          ]
        );
      }
    }

    // Dispatch seed: assigned lanes per shift; DT-102 is available unassigned
    // and DT-104 is held for maintenance, so a recommendation can be applied.
    const dispatchTargets = {
      day: deriveTargetCycles(
        SHIFTS.day.targetMT,
        SHIFTS.day.units.filter(
          (unit) => unit.type === "Dump Truck" && unit.status !== "Maintenance Due"
        ).length
      ),
      night: deriveTargetCycles(
        SHIFTS.night.targetMT,
        SHIFTS.night.units.filter(
          (unit) => unit.type === "Dump Truck" && unit.status !== "Maintenance Due"
        ).length
      ),
    };
    const dispatchSeed: Array<{
      shiftId: "day" | "night";
      truckUnitId: string;
      route: string;
      status: string;
      cyclesCompleted: number;
      queuePosition: number;
    }> = [
      {
        shiftId: "day",
        truckUnitId: "DT-101",
        route: "Pit A -> ROM Stockpile",
        status: "Hauling",
        cyclesCompleted: 10,
        queuePosition: 1,
      },
      {
        shiftId: "day",
        truckUnitId: "DT-109",
        route: "Pit A -> ROM Stockpile",
        status: "Returning",
        cyclesCompleted: 11,
        queuePosition: 2,
      },
      {
        shiftId: "day",
        truckUnitId: "DT-105",
        route: "Pit B -> Jetty",
        status: "Dumping",
        cyclesCompleted: 8,
        queuePosition: 1,
      },
      {
        shiftId: "day",
        truckUnitId: "DT-108",
        route: "Pit C -> ROM Stockpile",
        status: "Idle",
        cyclesCompleted: 5,
        queuePosition: 1,
      },
      {
        shiftId: "night",
        truckUnitId: "DT-101",
        route: "Pit A -> ROM Stockpile",
        status: "Hauling",
        cyclesCompleted: 8,
        queuePosition: 1,
      },
      {
        shiftId: "night",
        truckUnitId: "DT-109",
        route: "Pit A -> ROM Stockpile",
        status: "Returning",
        cyclesCompleted: 9,
        queuePosition: 2,
      },
      {
        shiftId: "night",
        truckUnitId: "DT-105",
        route: "Pit B -> Jetty",
        status: "Loading",
        cyclesCompleted: 7,
        queuePosition: 1,
      },
    ];
    for (const item of dispatchSeed) {
      await client.query(
        `INSERT INTO dispatch_assignments
          (shift_id, truck_unit_id, route, status, cycles_completed,
           target_cycles, queue_position, assigned_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          item.shiftId,
          item.truckUnitId,
          item.route,
          item.status,
          item.cyclesCompleted,
          dispatchTargets[item.shiftId],
          item.queuePosition,
          plannerId,
        ]
      );
    }

    await client.query(
      `INSERT INTO fuel_prices (price_idr_per_litre, effective_from, created_by)
       VALUES (14200, now() - interval '30 days', $1),
              (14500, now() - interval '12 days', $1)`,
      [managerId]
    );

    // Dump truck trips for the active day/night demo shift.
    for (const trip of createSeedTrips()) {
      await client.query(
        `INSERT INTO trips
          (trip_code, shift_id, unit_id, route, payload_mt, fuel_liters, diesel_price_idr, source, occurred_at)
         VALUES ($1,$2,$3,$4,$5,$6,14500,'seed',
           (((now() AT TIME ZONE 'Asia/Jakarta')::date + $7::time) AT TIME ZONE 'Asia/Jakarta'))`,
        [
          trip.id,
          trip.shiftId,
          trip.unitId,
          trip.route,
          trip.payloadMT,
          trip.fuelLiters,
          trip.time,
        ]
      );
    }
    await client.query("SELECT setval('trip_manual_seq', 1, false)");

    for (const issue of createSeedFuelIssues()) {
      await client.query(
        `INSERT INTO fuel_issues
          (issue_code, shift_id, unit_id, litres, diesel_price_idr, note, source, occurred_at)
         VALUES ($1,$2,$3,$4,14500,$5,'seed',
           (((now() AT TIME ZONE 'Asia/Jakarta')::date + $6::time) AT TIME ZONE 'Asia/Jakarta'))`,
        [
          issue.id,
          issue.shiftId,
          issue.unitId,
          issue.litres,
          issue.note,
          issue.time,
        ]
      );
    }
    await client.query("SELECT setval('fuel_manual_seq', 3001, false)");

    for (const order of SEED_WORK_ORDERS) {
      const createdAt = hoursAgo(order.createdHoursAgo);
      const resolvedAt = order.resolvedHoursAgo
        ? hoursAgo(order.resolvedHoursAgo)
        : null;
      await client.query(
        `INSERT INTO work_orders
          (id, unit_id, priority, issue, assigned_to, status, created_by, created_at, updated_at, resolved_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9)`,
        [
          order.id,
          order.unitId,
          order.priority,
          order.issue,
          order.assignedTo,
          order.status,
          plannerId,
          createdAt,
          resolvedAt,
        ]
      );
    }
    await client.query("SELECT setval('work_order_seq', 2042, true)");

    for (const spec of SEED_FIELD_CHECKS) {
      await insertFieldCheck(
        client,
        spec,
        { id: supervisorId, name: "Andi Saputra" },
        spec.verifiedHoursAgo
          ? { id: spec.status === "Closed" ? plannerId : plannerId }
          : null
      );
    }
    await client.query("SELECT setval('field_check_seq', 1003, true)");

    for (const shipment of buildShipments()) {
      await client.query(
        `INSERT INTO barge_shipments
          (id, barge_name, tug_name, jetty, destination, coal_mt, quality_gar, ash_pct, moisture_pct, sulphur_pct, status, laycan_start, laycan_end, demurrage_usd, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          shipment.id,
          shipment.bargeName,
          shipment.tugName,
          shipment.jetty,
          shipment.destination,
          shipment.coalMT,
          shipment.qualityGAR,
          shipment.ashPct,
          shipment.moisturePct,
          shipment.sulphurPct,
          shipment.status,
          shipment.laycanStart,
          shipment.laycanEnd,
          shipment.demurrageUSD,
          shipment.remarks,
        ]
      );
    }

    await client.query(
      `INSERT INTO port_metrics
        (id, stockpile_mt, crushed_mt_today, weighed_mt_today, barge_loaded_mt_today, quality_gar, moisture_pct, ash_pct, sulphur_pct, draft_survey_variance_pct)
       VALUES (1, 12480, 3840, 3895, 7800, 4210, 28.2, 5.1, 0.74, 0.42)`
    );

    // Weighbridge register: 72 day-shift tickets in one seeded demo import
    // batch, whose net tonnes sum exactly to port_metrics.weighed_mt_today
    // (3,895 MT) so the weighbridge reconciliation card ties out.
    const { isoDate: wbDate } = witaDateParts();
    const wbPlannerId =
      DEMO_USERS.find((user) => user.role === "ops_planner")?.id ?? null;
    const wbNets = Array.from({ length: 72 }, (_, index) =>
      round(54.1 + (((index * 13) % 23) - 11) * 0.09, 2)
    );
    const wbNetsBefore = round(
      wbNets.reduce((sum, value) => sum + value, 0),
      2
    );
    wbNets[wbNets.length - 1] = round(
      wbNets[wbNets.length - 1] + (3895 - wbNetsBefore),
      2
    );
    const wbTares = [23.4, 22.8, 24.1, 21.9, 23.0, 22.5, 24.4];
    const wbTrucks = ["DT-101", "DT-102", "DT-104", "DT-105", "DT-108", "DT-109"];
    const wbBatchResult = await client.query<{ id: string }>(
      `INSERT INTO weighbridge_import_batches
        (filename, row_count, total_net_mt, created_by)
       VALUES ($1, 72, 3895, $2)
       RETURNING id`,
      [`demo-weighbridge-${wbDate}.csv`, wbPlannerId]
    );
    const wbBatchId = wbBatchResult.rows[0]?.id;
    if (!wbBatchId) throw new Error("Failed to seed weighbridge import batch");
    const witaHour = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      hourCycle: "h23",
    });
    let wbSeededNet = 0;
    const wbRegisterEndMs = Date.now() - 10 * 60_000;
    for (let index = 0; index < wbNets.length; index += 1) {
      const netMT = wbNets[index];
      const tareMT = wbTares[index % wbTares.length];
      const grossMT = round(netMT + tareMT, 2);
      wbSeededNet = round(wbSeededNet + netMT, 2);
      const occurredDate = new Date(
        wbRegisterEndMs - (wbNets.length - 1 - index) * 10 * 60_000
      );
      const localHour = Number(witaHour.format(occurredDate));
      const shiftId = localHour >= 6 && localHour < 18 ? "day" : "night";
      const occurredParts = witaDateParts(occurredDate);
      const ticketNo = `WB-${occurredParts.compact}-${String(index + 1).padStart(3, "0")}`;
      await client.query(
        `INSERT INTO weighbridge_tickets
          (ticket_no, occurred_at, shift_id, unit_id, route, destination,
           gross_mt, tare_mt, net_mt, source, import_batch_id, created_by)
         VALUES ($1, $2, $3, $4, $5, 'Jetty stockpile', $6, $7, $8, 'import', $9, $10)`,
        [
          ticketNo,
          occurredDate,
          shiftId,
          wbTrucks[index % wbTrucks.length],
          "ROM Stockpile -> Jetty",
          grossMT,
          tareMT,
          netMT,
          wbBatchId,
          wbPlannerId,
        ]
      );
    }
    if (wbSeededNet !== 3895) {
      throw new Error(
        `Weighbridge seed nets sum to ${wbSeededNet}, expected 3895`
      );
    }

    // Stockpile ledger: opening book balance + seeded receipts/loads/adjustment
    // close at exactly 12,480 MT, matching port_metrics and today's crushed/loaded.
    const stockpileOpeningMT = 17180;
    const stockpilePlans: Array<{
      daysAgo: number;
      hours?: number;
      type: "Receipt" | "Load" | "Adjustment";
      reference: string;
      description: string;
      quantityMT: number;
    }> = [
      {
        daysAgo: 9,
        hours: 9,
        type: "Receipt",
        reference: "CR-0924",
        description: "ROM crushing transfer · Day shift",
        quantityMT: 3760,
      },
      {
        daysAgo: 9,
        hours: 4,
        type: "Load",
        reference: "BGE-3003",
        description: "Barge load · BG Sungai 04",
        quantityMT: -7500,
      },
      {
        daysAgo: 7,
        hours: 8,
        type: "Receipt",
        reference: "CR-0926",
        description: "ROM crushing transfer · Night shift",
        quantityMT: 3680,
      },
      {
        daysAgo: 6,
        hours: 5,
        type: "Load",
        reference: "BGE-3004",
        description: "Barge load · BG Anjungan 10",
        quantityMT: -8100,
      },
      {
        daysAgo: 5,
        hours: 10,
        type: "Receipt",
        reference: "CR-0928",
        description: "ROM crushing transfer · Day shift",
        quantityMT: 3900,
      },
      {
        daysAgo: 5,
        hours: 6,
        type: "Adjustment",
        reference: "ADJ-DIP-01",
        description: "Dip survey correction · stockpile survey",
        quantityMT: 120,
      },
      {
        daysAgo: 4,
        hours: 7,
        type: "Receipt",
        reference: "CR-0929",
        description: "ROM crushing transfer · Day shift",
        quantityMT: 3840,
      },
      {
        daysAgo: 3,
        hours: 4,
        type: "Load",
        reference: "BGE-3006",
        description: "Barge load · BG Sungai 06",
        quantityMT: -7900,
      },
      {
        daysAgo: 2,
        hours: 8,
        type: "Receipt",
        reference: "CR-1001",
        description: "ROM crushing transfer · Day shift",
        quantityMT: 3700,
      },
      {
        daysAgo: 1,
        hours: 7,
        type: "Receipt",
        reference: "CR-1002",
        description: "ROM crushing transfer · Night shift",
        quantityMT: 3760,
      },
      {
        daysAgo: 0,
        hours: 5,
        type: "Receipt",
        reference: "CR-1003",
        description: "ROM crushing transfer · Current shift",
        quantityMT: 3840,
      },
      {
        daysAgo: 0,
        hours: 2,
        type: "Load",
        reference: "BGE-3005",
        description: "Barge loading · BG Anjungan 11",
        quantityMT: -7800,
      },
    ];

    await client.query(
      `INSERT INTO stockpile_movements
        (occurred_at, movement_type, reference, description, quantity_mt, balance_after_mt, source)
       VALUES ($1, 'Opening', $2, $3, $4, $4, 'seed')`,
      [
        daysAgo(24, 8),
        "OPEN-0001",
        "Opening book balance carried forward from prior survey",
        stockpileOpeningMT,
      ]
    );
    let runningStockpile = stockpileOpeningMT;
    for (const plan of stockpilePlans) {
      runningStockpile = round(runningStockpile + plan.quantityMT, 2);
      await client.query(
        `INSERT INTO stockpile_movements
          (occurred_at, movement_type, reference, description, quantity_mt, balance_after_mt, source)
         VALUES ($1, $2, $3, $4, $5, $6, 'seed')`,
        [
          daysAgo(plan.daysAgo, plan.hours ?? 0),
          plan.type,
          plan.reference,
          plan.description,
          plan.quantityMT,
          runningStockpile,
        ]
      );
    }
    if (runningStockpile !== 12480) {
      throw new Error(
        `Stockpile seed ledger closes at ${runningStockpile}, expected 12480`
      );
    }

    const qualityPlans: Array<{
      daysAgo: number;
      hours?: number;
      source: "ROM" | "Stockpile" | "Barge loading";
      reference: string;
      gar: number;
      moisture: number;
      ash: number;
      sulphur: number;
      notes: string;
    }> = [
      {
        daysAgo: 29,
        source: "ROM",
        reference: "ROM-001",
        gar: 4185,
        moisture: 29.1,
        ash: 5.2,
        sulphur: 0.72,
        notes: "High moisture band; blend before stockpile transfer.",
      },
      {
        daysAgo: 25,
        source: "Stockpile",
        reference: "STK-002",
        gar: 4205,
        moisture: 28.8,
        ash: 5.0,
        sulphur: 0.71,
        notes: "Routine stockpile sample.",
      },
      {
        daysAgo: 21,
        source: "ROM",
        reference: "ROM-003",
        gar: 4220,
        moisture: 28.4,
        ash: 4.9,
        sulphur: 0.7,
        notes: "Within spec.",
      },
      {
        daysAgo: 17,
        source: "Barge loading",
        reference: "BGE-3004",
        gar: 4215,
        moisture: 28.9,
        ash: 5.0,
        sulphur: 0.72,
        notes: "Barge loading composite sample.",
      },
      {
        daysAgo: 13,
        source: "Stockpile",
        reference: "STK-005",
        gar: 4195,
        moisture: 29.6,
        ash: 5.2,
        sulphur: 0.74,
        notes: "GAR below 4,200; re-sample after blending.",
      },
      {
        daysAgo: 10,
        source: "ROM",
        reference: "ROM-006",
        gar: 4235,
        moisture: 28.0,
        ash: 4.8,
        sulphur: 0.69,
        notes: "Within spec.",
      },
      {
        daysAgo: 6,
        source: "Stockpile",
        reference: "STK-007",
        gar: 4210,
        moisture: 28.6,
        ash: 5.1,
        sulphur: 0.73,
        notes: "Within spec.",
      },
      {
        daysAgo: 4,
        source: "Barge loading",
        reference: "BGE-3005",
        gar: 4200,
        moisture: 29.0,
        ash: 5.0,
        sulphur: 0.71,
        notes: "Loading composite at the GAR spec floor.",
      },
      {
        daysAgo: 2,
        source: "Stockpile",
        reference: "STK-009",
        gar: 4205,
        moisture: 28.5,
        ash: 5.0,
        sulphur: 0.72,
        notes: "Within spec.",
      },
      {
        daysAgo: 0,
        hours: 5,
        source: "Stockpile",
        reference: "STK-010",
        gar: 4210,
        moisture: 28.2,
        ash: 5.1,
        sulphur: 0.74,
        notes: "Latest stockpile sample; matches port quality snapshot.",
      },
    ];
    for (const sample of qualityPlans) {
      await client.query(
        `INSERT INTO coal_quality_samples
          (sampled_at, sample_source, reference, gar_kcal, moisture_pct, ash_pct, sulphur_pct, notes, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'seed')`,
        [
          daysAgo(sample.daysAgo, sample.hours ?? 0),
          sample.source,
          sample.reference,
          sample.gar,
          sample.moisture,
          sample.ash,
          sample.sulphur,
          sample.notes,
        ]
      );
    }

    for (const kpi of buildDailyKpis()) {
      await client.query(
        `INSERT INTO daily_kpis
          (kpi_date, shift_id, coal_mt, target_mt, ob_bcm, stripping_ratio, fuel_liters, diesel_price_idr, diesel_cost_idr, avg_cycle_min, active_units, total_units, anomaly_count, rainfall_mm, downtime_min)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          kpi.date,
          kpi.shiftId,
          kpi.coalMT,
          kpi.targetMT,
          kpi.obBCM,
          kpi.strippingRatio,
          kpi.fuelLiters,
          kpi.dieselPrice,
          kpi.dieselCostIDR,
          kpi.avgCycleMinutes,
          kpi.activeUnits,
          kpi.totalUnits,
          kpi.anomalyCount,
          kpi.rainfallMM,
          kpi.downtimeMinutes,
        ]
      );
    }

    const actorByRole = {
      field_supervisor: {
        id: supervisorId,
        name: "Andi Saputra",
        role: "field_supervisor",
      },
      ops_planner: {
        id: plannerId,
        name: "Sari Wulandari",
        role: "ops_planner",
      },
      manager: {
        id: managerId,
        name: "Rudi Hartono",
        role: "manager",
      },
    };

    for (const event of SEED_AI_EVENTS) {
      const actor = actorByRole[event.actor];
      await client.query(
        `INSERT INTO ai_events
          (actor_id, route, question, intent, provider, model, answer, latency_ms, tokens_in, tokens_out, cost_usd, refusal, helpful, created_at)
         VALUES ($1, 'ask', $2, $3, 'local', 'deterministic-v2', $4, $5, 0, 0, 0, $6, $7, $8)`,
        [
          actor.id,
          event.question,
          event.intent,
          event.answer,
          Math.round(4 + prand(event.hoursAgo) * 10),
          event.refusal,
          event.helpful,
          hoursAgo(event.hoursAgo),
        ]
      );
    }

    await insertAuditSeed(client, {
      actorId: managerId,
      actorName: "Rudi Hartono",
      actorRole: "manager",
      action: "fuel_price.updated",
      entityType: "fuel_price",
      entityId: "14500",
      metadata: { price_idr_per_litre: 14500 },
      createdAt: hoursAgo(12 * 24),
    });
    await insertAuditSeed(client, {
      actorId: plannerId,
      actorName: "Sari Wulandari",
      actorRole: "ops_planner",
      action: "work_order.resolved",
      entityType: "work_order",
      entityId: "WO-2040",
      metadata: { unit_id: "EX-03" },
      createdAt: hoursAgo(25),
    });
    await insertAuditSeed(client, {
      actorId: plannerId,
      actorName: "Sari Wulandari",
      actorRole: "ops_planner",
      action: "field_check.verified",
      entityType: "field_check",
      entityId: "FC-1002",
      metadata: { status: "Closed" },
      createdAt: hoursAgo(18),
    });
    await insertAuditSeed(client, {
      actorId: plannerId,
      actorName: "Sari Wulandari",
      actorRole: "ops_planner",
      action: "field_check.verified",
      entityType: "field_check",
      entityId: "FC-1003",
      metadata: { status: "Verified", work_order_id: "WO-2042" },
      createdAt: hoursAgo(1.2),
    });

    await client.query("COMMIT");
    committed = true;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (committed) {
    await seedInitialHandover();
  }
}

export function getSeedRiskPriority(failedKeys: string[]): "Critical" | "High" | "Routine" {
  const critical = failedKeys.some((key) => isSafetyCriticalKey(key));
  return critical ? "High" : "Routine";
}
