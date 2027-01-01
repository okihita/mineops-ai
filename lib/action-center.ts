import {
  SHIFTS,
  type ShiftId,
} from "./fleet-data";
import {
  buildOpsIntelligence,
  type IntelligenceFieldCheckRef,
  type OpsIntelligence,
  type RiskBand,
} from "./ops-intelligence";
import type { OpsState } from "./ops-store";
import type { Permission, UserRole } from "./rbac";

export const ACTION_SEVERITIES = ["Critical", "High", "Watch"] as const;
export type ActionSeverity = (typeof ACTION_SEVERITIES)[number];

export const ACTION_CATEGORIES = [
  "Maintenance",
  "Hauling",
  "Production",
  "Fuel",
  "Field Safety",
  "Port",
] as const;
export type ActionCategory = (typeof ACTION_CATEGORIES)[number];

export const ACTION_STATUSES = ["open", "acknowledged", "resolved"] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export interface ActionUserRef {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
}

export interface AssignableUser extends ActionUserRef {
  title: string;
}

export interface ActionStateRecord {
  actionKey: string;
  status: ActionStatus;
  assigneeId: string | null;
  acknowledgedById: string | null;
  acknowledgedAt: string | null;
  resolvedById: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  updatedAt: string | null;
}

export type ActionStateMap = Record<string, ActionStateRecord>;

export interface ActionCenterItem {
  key: string;
  category: ActionCategory;
  severity: ActionSeverity;
  title: string;
  detail: string;
  impactLabel: string;
  recommendedAction: string;
  evidence: string[];
  ownerLabel: string;
  suggestedRole: UserRole;
  sourceHref: string;
  sourceLabel: string;
  model: string | null;
  status: ActionStatus;
  assignee: ActionUserRef | null;
  acknowledgedBy: ActionUserRef | null;
  acknowledgedAt: string | null;
  resolvedBy: ActionUserRef | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  updatedAt: string | null;
}

export interface ActionCenterExposure {
  gapMT: number;
  tripsToTarget: number;
  idleRecoveryMT: number;
  fuelExcessLiters: number;
  fuelExcessCostIDR: number;
  demurrageUSD: number;
}

export interface ActionCenterSummary {
  total: number;
  open: number;
  acknowledged: number;
  resolved: number;
  active: number;
  criticalActive: number;
  highActive: number;
  watchActive: number;
  assignedActive: number;
  unassignedActive: number;
}

export interface ActionCenterSnapshot {
  generatedAt: string;
  shiftId: ShiftId;
  shiftLabel: string;
  site: string;
  actions: ActionCenterItem[];
  summary: ActionCenterSummary;
  exposure: ActionCenterExposure;
  assignees: AssignableUser[];
}

export interface BuildActionCenterOptions {
  shiftId: ShiftId;
  actionStates?: ActionStateMap;
  users?: AssignableUser[];
  generatedAt?: string;
}

interface RawAction {
  key: string;
  category: ActionCategory;
  severity: ActionSeverity;
  title: string;
  detail: string;
  impactLabel: string;
  recommendedAction: string;
  evidence: string[];
  ownerLabel: string;
  suggestedRole: UserRole;
  sourceHref: string;
  sourceLabel: string;
  model: string | null;
}

const SEVERITY_RANK: Record<ActionSeverity, number> = {
  Critical: 0,
  High: 1,
  Watch: 2,
};

const STATUS_RANK: Record<ActionStatus, number> = {
  open: 0,
  acknowledged: 1,
  resolved: 2,
};

const CATEGORY_RANK: Record<ActionCategory, number> = {
  Maintenance: 0,
  "Field Safety": 1,
  Hauling: 2,
  Production: 3,
  Fuel: 4,
  Port: 5,
};

export function formatCompactRupiah(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "Rp 0";
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(2).replace(/\.?0+$/, "")}B`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)}K`;
  }
  return `Rp ${Math.round(amount)}`;
}

/**
 * Existing RBAC permissions gate action follow-up by domain, so the Action
 * Center does not introduce a parallel authorization model.
 */
export function actionCategoryPermission(category: ActionCategory): Permission {
  switch (category) {
    case "Maintenance":
      return "work_order:update";
    case "Fuel":
      return "fuel_issue:create";
    case "Field Safety":
      return "field_check:verify";
    case "Port":
      return "port:update";
    case "Hauling":
    case "Production":
      return "trip:create";
  }
}

function severityFromUrgency(urgency: string): ActionSeverity {
  if (urgency === "Now") return "Critical";
  if (urgency === "This shift") return "High";
  return "Watch";
}

function severityFromRiskBand(
  band: RiskBand | undefined,
  urgency: string
): ActionSeverity {
  if (band === "Critical") return "Critical";
  if (band === "High") return "High";
  if (band === "Watch") return "Watch";
  return severityFromUrgency(urgency);
}

function buildDerivedActions(
  state: OpsState,
  intelligence: OpsIntelligence
): RawAction[] {
  const production = intelligence.production;
  const risksByUnit = new Map(
    intelligence.maintenance.map((risk) => [risk.unitId, risk])
  );
  const raw: RawAction[] = [];

  for (const rec of intelligence.recommendations) {
    if (rec.category === "Maintenance") {
      const risk = rec.unitId ? risksByUnit.get(rec.unitId) : undefined;
      const evidence = risk
        ? risk.drivers.map(
            (driver) =>
              `${driver.label} ${driver.points >= 0 ? "+" : ""}${driver.points} — ${driver.detail}`
          )
        : [];
      if (risk?.activeWorkOrderIds.length) {
        evidence.push(
          ...risk.activeWorkOrderIds.map((id) => `Open work order ${id}`)
        );
      }
      if (risk?.openFieldCheckCodes.length) {
        evidence.push(
          ...risk.openFieldCheckCodes.map((code) => `Open P2H ${code}`)
        );
      }
      raw.push({
        key: rec.id,
        category: "Maintenance",
        severity: severityFromRiskBand(risk?.band, rec.urgency),
        title: rec.title,
        detail: risk
          ? `${rec.unitId} · ${risk.route} · risk ${risk.score}/100 (${risk.band}) · ${risk.horizon}.`
          : rec.title,
        impactLabel: risk
          ? `${risk.serviceRemainingHours} h service remaining`
          : "Service window",
        recommendedAction: rec.detail,
        evidence,
        ownerLabel: "Planner / Workshop",
        suggestedRole: "ops_planner",
        sourceHref: rec.href,
        sourceLabel: rec.actionLabel,
        model: intelligence.model.version,
      });
      continue;
    }

    if (rec.category === "Fuel") {
      const exposure = rec.impactIDR ?? production.fuelExcessCostIDR;
      raw.push({
        key: rec.id,
        category: "Fuel",
        severity:
          exposure >= 1_000_000 ||
          rec.urgency === "Now" ||
          rec.urgency === "This shift"
            ? "High"
            : "Watch",
        title: rec.title,
        detail: `${production.fuelExcessLiters.toLocaleString("en-US")} L/shift above baseline across ${
          production.flaggedFuelUnits.length
        } truck${production.flaggedFuelUnits.length === 1 ? "" : "s"} (+15% flag threshold).`,
        impactLabel: `${formatCompactRupiah(exposure)}/shift`,
        recommendedAction: rec.detail,
        evidence: production.flaggedFuelUnits.map(
          (unit) =>
            `${unit.unitId} · ${unit.route} · +${unit.excessPct}% · ${unit.excessLiters} L · ${formatCompactRupiah(unit.excessCostIDR)}/shift`
        ),
        ownerLabel: "Fuel supervisor / Planner",
        suggestedRole: "ops_planner",
        sourceHref: rec.href,
        sourceLabel: rec.actionLabel,
        model: null,
      });
      continue;
    }

    if (rec.id === "production_target_gap") {
      raw.push({
        key: rec.id,
        category: "Production",
        severity: production.gapMT > 0 ? "High" : "Watch",
        title: rec.title,
        detail: `${production.actualMT.toLocaleString("en-US")} MT vs ${production.targetMT.toLocaleString("en-US")} MT target (${production.progressPct}%) · gap ${production.gapMT.toLocaleString("en-US")} MT ≈ ${production.tripsToTarget} extra trips at ${production.avgPayloadMT} MT average payload.`,
        impactLabel: `${production.gapMT.toLocaleString("en-US")} MT gap`,
        recommendedAction: rec.detail,
        evidence: [
          `Trips recorded ${production.tripsRecorded}`,
          `Average cycle ${production.avgCycleMinutes} min vs ${production.cycleTargetMinutes} min target`,
          `Idle recovery ≈ ${production.idleRecoveryMT} MT (${production.idleRecoveryTrips} trips)`,
          `Remaining gap after idle ≈ ${production.remainingGapAfterIdleMT} MT (${production.remainingTripsAfterIdle} trips)`,
        ],
        ownerLabel: "Dispatch / Ops Planner",
        suggestedRole: "ops_planner",
        sourceHref: rec.href,
        sourceLabel: rec.actionLabel,
        model: null,
      });
      continue;
    }

    if (rec.id === "hauling_idle_recovery") {
      const bottleneck = production.bottleneckUnit;
      raw.push({
        key: rec.id,
        category: "Hauling",
        severity: "High",
        title: rec.title,
        detail: bottleneck
          ? `${bottleneck.unitId} · ${bottleneck.route} · ${bottleneck.idleMinutes} min idle. ${bottleneck.note}`
          : rec.title,
        impactLabel: rec.impactMT
          ? `+${rec.impactMT} MT capacity`
          : "Idle recovery",
        recommendedAction: rec.detail,
        evidence: bottleneck
          ? [
              `Route ${bottleneck.route}`,
              `Idle ${bottleneck.idleMinutes} min`,
              `Recoverable ≈ ${bottleneck.recoverableMT} MT`,
            ]
          : [],
        ownerLabel: "Dispatch / Ops Planner",
        suggestedRole: "ops_planner",
        sourceHref: rec.href,
        sourceLabel: rec.actionLabel,
        model: null,
      });
      continue;
    }

    raw.push({
      key: rec.id,
      category: rec.category,
      severity: severityFromUrgency(rec.urgency),
      title: rec.title,
      detail: rec.detail,
      impactLabel: rec.impactMT
        ? `${rec.impactMT} MT`
        : rec.impactIDR
          ? formatCompactRupiah(rec.impactIDR)
          : "Operational follow-up",
      recommendedAction: rec.detail,
      evidence: [],
      ownerLabel: "Ops Planner",
      suggestedRole: "ops_planner",
      sourceHref: rec.href,
      sourceLabel: rec.actionLabel,
      model: null,
    });
  }

  const openChecks = state.fieldChecks
    .filter((check) => check.status !== "Closed")
    .slice()
    .sort((a, b) => a.code.localeCompare(b.code));
  for (const check of openChecks) {
    const failedItems = check.items.filter((item) => item.result === "fail");
    const failedLabels = failedItems.map((item) => item.label);
    const hasFail = check.failedCount > 0;
    const isOpenReview = check.status === "Open";
    const failedNoteEvidence = failedItems
      .map((item) => (item.note ? `${item.label}: ${item.note}` : ""))
      .filter(Boolean)
      .slice(0, 2);
    const title = isOpenReview
      ? hasFail
        ? `Verify ${check.code} — ${check.unitId} P2H failed ${check.failedCount} item${check.failedCount === 1 ? "" : "s"}`
        : `Verify ${check.code} — ${check.unitId} P2H awaiting review`
      : `Close out ${check.code} — ${check.unitId} P2H verified, awaiting close`;

    raw.push({
      key: `field_check_${check.code}`,
      category: "Field Safety",
      severity: isOpenReview && hasFail ? "High" : "Watch",
      title,
      detail: `${check.checkType} · inspector ${check.inspectorName}${
        check.notes ? ` · ${check.notes}` : ""
      }`,
      impactLabel: hasFail
        ? `${check.failedCount} failed item${check.failedCount === 1 ? "" : "s"}`
        : `${check.status} check`,
      recommendedAction: isOpenReview
        ? "Verify the failed evidence and record the decision. Only an Ops Planner or Manager can verify; supervisors cannot verify their own checks."
        : "Close the check once the corrective action or linked work order is verified.",
      evidence: [
        `Status ${check.status}`,
        `Failed items: ${
          failedLabels.length > 0
            ? failedLabels.join(", ")
            : `${check.failedCount} flagged`
        }`,
        ...(check.workOrderId ? [`Linked work order ${check.workOrderId}`] : []),
        ...failedNoteEvidence,
      ],
      ownerLabel: "Ops Planner / Manager",
      suggestedRole: "ops_planner",
      sourceHref: "/field-checks",
      sourceLabel: "Open field checks",
      model: null,
    });
  }

  const activeShipments = state.shipments
    .filter((shipment) => shipment.status !== "Transshipped")
    .slice()
    .sort(
      (a, b) =>
        b.demurrageUSD - a.demurrageUSD || a.id.localeCompare(b.id)
    );
  for (const shipment of activeShipments) {
    if (shipment.demurrageUSD <= 0) continue;
    raw.push({
      key: `port_demurrage_${shipment.id}`,
      category: "Port",
      severity: shipment.demurrageUSD >= 25_000 ? "Critical" : "High",
      title: `Demurrage exposure $${shipment.demurrageUSD.toLocaleString("en-US")} — ${shipment.bargeName}`,
      detail: `${shipment.id} · ${shipment.status} at ${shipment.jetty} → ${shipment.destination} · ${shipment.coalMT.toLocaleString("en-US")} MT · laycan ends ${shipment.laycanEnd}.`,
      impactLabel: `$${shipment.demurrageUSD.toLocaleString("en-US")} exposure`,
      recommendedAction:
        "Confirm the loading/transshipment sequence and supporting documents with chartering; advance the shipment status only after the physical milestone is complete.",
      evidence: [
        `Barge ${shipment.bargeName} (tug ${shipment.tugName})`,
        `Status ${shipment.status}`,
        `Laycan ${shipment.laycanStart} → ${shipment.laycanEnd}`,
        `Demurrage $${shipment.demurrageUSD.toLocaleString("en-US")}`,
        ...(shipment.remarks ? [shipment.remarks] : []),
      ],
      ownerLabel: "Ops Planner / Jetty",
      suggestedRole: "ops_planner",
      sourceHref: "/port",
      sourceLabel: "Open port & barge",
      model: null,
    });
  }

  if (
    state.portMetrics &&
    Math.abs(state.portMetrics.draftSurveyVariancePct) > 0.5
  ) {
    const port = state.portMetrics;
    raw.push({
      key: "port_draft_variance",
      category: "Port",
      severity: "High",
      title: `Reconcile draft-survey variance (${port.draftSurveyVariancePct}%)`,
      detail: `Stockpile ${port.stockpileMT.toLocaleString("en-US")} MT · weighed ${port.weighedMTToday.toLocaleString("en-US")} MT today · barge loaded ${port.bargeLoadedMTToday.toLocaleString("en-US")} MT today · tolerance ±0.5%.`,
      impactLabel: `${Math.abs(port.draftSurveyVariancePct)}% variance`,
      recommendedAction:
        "Reconcile survey, weighbridge and stockpile figures with the jetty before the next loading completion; update port metrics only from verified survey.",
      evidence: [
        `Crushed ${port.crushedMTToday.toLocaleString("en-US")} MT today`,
        `Quality GAR ${port.qualityGAR} kcal/kg · TM ${port.moisturePct}% · ash ${port.ashPct}% · TS ${port.sulphurPct}%`,
        "Warning threshold > 0.5%",
      ],
      ownerLabel: "Ops Planner / Jetty",
      suggestedRole: "ops_planner",
      sourceHref: "/port",
      sourceLabel: "Open port & barge",
      model: null,
    });
  }

  return raw;
}

export function buildActionCenter(
  state: OpsState,
  options: BuildActionCenterOptions
): ActionCenterSnapshot {
  const shiftId = options.shiftId;
  const shift = SHIFTS[shiftId];
  const units = state.unitsByShift[shiftId] ?? [];
  const fieldChecks: IntelligenceFieldCheckRef[] = state.fieldChecks.map(
    (check) => ({
      code: check.code,
      unitId: check.unitId,
      status: check.status,
      failedCount: check.failedCount,
    })
  );
  const intelligence = buildOpsIntelligence({
    shiftId,
    units,
    workOrders: state.workOrders,
    fieldChecks,
    dieselPrice: state.dieselPrice,
  });
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const users = options.users ?? [];
  const userMap = new Map(users.map((user) => [user.id, user]));
  const actionStates = options.actionStates ?? {};

  const toUserRef = (id: string | null | undefined): ActionUserRef | null => {
    if (!id) return null;
    const user = userMap.get(id);
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      role: user.role,
      roleLabel: user.roleLabel,
    };
  };

  const actions: ActionCenterItem[] = buildDerivedActions(state, intelligence).map(
    (raw) => {
      const persisted = actionStates[raw.key];
      const status: ActionStatus =
        persisted &&
        (ACTION_STATUSES as readonly string[]).includes(persisted.status)
          ? persisted.status
          : "open";
      return {
        ...raw,
        status,
        assignee: toUserRef(persisted?.assigneeId),
        acknowledgedBy: toUserRef(persisted?.acknowledgedById),
        acknowledgedAt: persisted?.acknowledgedAt ?? null,
        resolvedBy: toUserRef(persisted?.resolvedById),
        resolvedAt: persisted?.resolvedAt ?? null,
        resolutionNote: persisted?.resolutionNote ?? null,
        updatedAt: persisted?.updatedAt ?? null,
      };
    }
  );

  actions.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category] ||
      a.key.localeCompare(b.key)
  );

  const active = actions.filter((action) => action.status !== "resolved");
  const summary: ActionCenterSummary = {
    total: actions.length,
    open: actions.filter((action) => action.status === "open").length,
    acknowledged: actions.filter(
      (action) => action.status === "acknowledged"
    ).length,
    resolved: actions.filter((action) => action.status === "resolved").length,
    active: active.length,
    criticalActive: active.filter((action) => action.severity === "Critical")
      .length,
    highActive: active.filter((action) => action.severity === "High").length,
    watchActive: active.filter((action) => action.severity === "Watch").length,
    assignedActive: active.filter((action) => action.assignee !== null).length,
    unassignedActive: active.filter((action) => action.assignee === null)
      .length,
  };

  const production = intelligence.production;
  const demurrageUSD = state.shipments
    .filter((shipment) => shipment.status !== "Transshipped")
    .reduce((acc, shipment) => acc + shipment.demurrageUSD, 0);

  return {
    generatedAt,
    shiftId,
    shiftLabel: shift.label,
    site: shift.site,
    actions,
    summary,
    exposure: {
      gapMT: production.gapMT,
      tripsToTarget: production.tripsToTarget,
      idleRecoveryMT: production.idleRecoveryMT,
      fuelExcessLiters: production.fuelExcessLiters,
      fuelExcessCostIDR: production.fuelExcessCostIDR,
      demurrageUSD,
    },
    assignees: users,
  };
}
