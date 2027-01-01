import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  actionCategoryPermission,
  buildActionCenter,
  type ActionStatus,
  type AssignableUser,
} from "@/lib/action-center";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import {
  getAssignableUser,
  listActionStates,
  listAssignableUsers,
} from "@/lib/db/actions";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";
import { can } from "@/lib/rbac";

const shiftSchema = z.enum(["day", "night"]);

const patchSchema = z.object({
  actionKey: z.string().trim().min(1).max(160),
  action: z.enum(["acknowledge", "assign", "resolve", "reopen"]),
  shift: shiftSchema.optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(600).optional(),
});

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const shiftParam = request.nextUrl.searchParams.get("shift");
    let requestedShift: "day" | "night" | null = null;
    if (shiftParam !== null) {
      const parsedShift = shiftSchema.safeParse(shiftParam);
      if (!parsedShift.success) {
        throw new ApiError(400, "Choose a valid shift.");
      }
      requestedShift = parsedShift.data;
    }
    const [state, actionStates, users] = await Promise.all([
      buildOpsState(),
      listActionStates(),
      listAssignableUsers(),
    ]);
    const shiftId = requestedShift ?? state.shiftId;
    const snapshot = buildActionCenter(state, {
      shiftId,
      actionStates,
      users,
      generatedAt: new Date().toISOString(),
    });
    return NextResponse.json(snapshot);
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Choose a valid action update.");
    }
    const { actionKey, action } = parsed.data;
    const note = parsed.data.note?.trim() ?? "";

    if (action === "resolve" && (note.length < 4 || note.length > 500)) {
      throw new ApiError(
        400,
        "Add a resolution note of at least 4 characters (max 500)."
      );
    }
    if (action === "assign" && parsed.data.assigneeId === undefined) {
      throw new ApiError(400, "Choose an assignee.");
    }

    const state = await buildOpsState();
    const shiftId = parsed.data.shift ?? state.shiftId;
    const users = await listAssignableUsers();
    const snapshot = buildActionCenter(state, { shiftId, users });
    const target = snapshot.actions.find((item) => item.key === actionKey);
    if (!target) {
      throw new ApiError(
        404,
        "This action is no longer derived for the selected shift."
      );
    }

    const permission = actionCategoryPermission(target.category);
    if (!can(auth.user.role, permission)) {
      throw new ApiError(
        403,
        `Role ${auth.user.role} cannot perform ${permission} for ${target.category.toLowerCase()} actions.`
      );
    }

    let assignee: AssignableUser | null = null;
    if (action === "assign" && parsed.data.assigneeId) {
      assignee = await getAssignableUser(parsed.data.assigneeId);
      if (!assignee) {
        throw new ApiError(400, "Assignee not found.");
      }
    }

    let nextStatus: ActionStatus = "open";
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO ops_actions (action_key) VALUES ($1) ON CONFLICT (action_key) DO NOTHING`,
        [actionKey]
      );
      const existing = await client.query<{
        status: ActionStatus;
        assignee_id: string | null;
        resolution_note: string | null;
      }>(
        `SELECT status, assignee_id, resolution_note
           FROM ops_actions
          WHERE action_key = $1
          FOR UPDATE`,
        [actionKey]
      );
      const current = existing.rows[0];
      if (!current) {
        throw new ApiError(500, "Action state could not be initialised.");
      }

      let auditAction = "";
      let metadata: Record<string, unknown> = {};

      if (action === "acknowledge") {
        if (current.status === "resolved") {
          throw new ApiError(
            400,
            "Reopen the action before acknowledging it."
          );
        }
        if (current.status === "acknowledged") {
          throw new ApiError(400, "Action is already acknowledged.");
        }
        await client.query(
          `UPDATE ops_actions
              SET status = 'acknowledged',
                  acknowledged_by = $2,
                  acknowledged_at = now(),
                  assignee_id = COALESCE(assignee_id, $2),
                  updated_at = now()
            WHERE action_key = $1`,
          [actionKey, auth.user.id]
        );
        nextStatus = "acknowledged";
        auditAction = "action.acknowledged";
        metadata = {
          previousStatus: current.status,
          previousAssigneeId: current.assignee_id,
          autoAssignedTo: current.assignee_id ?? auth.user.id,
        };
      } else if (action === "assign") {
        if (current.status === "resolved") {
          throw new ApiError(
            400,
            "Reopen the action before changing its assignee."
          );
        }
        await client.query(
          `UPDATE ops_actions
              SET assignee_id = $2,
                  updated_at = now()
            WHERE action_key = $1`,
          [actionKey, assignee?.id ?? null]
        );
        nextStatus = current.status;
        auditAction = "action.assigned";
        metadata = {
          previousStatus: current.status,
          previousAssigneeId: current.assignee_id,
          assigneeId: assignee?.id ?? null,
          assigneeName: assignee?.name ?? null,
        };
      } else if (action === "resolve") {
        if (current.status === "resolved") {
          throw new ApiError(400, "Action is already resolved.");
        }
        await client.query(
          `UPDATE ops_actions
              SET status = 'resolved',
                  resolution_note = $2,
                  resolved_by = $3,
                  resolved_at = now(),
                  acknowledged_by = COALESCE(acknowledged_by, $3),
                  acknowledged_at = COALESCE(acknowledged_at, now()),
                  assignee_id = COALESCE(assignee_id, $3),
                  updated_at = now()
            WHERE action_key = $1`,
          [actionKey, note, auth.user.id]
        );
        nextStatus = "resolved";
        auditAction = "action.resolved";
        metadata = {
          previousStatus: current.status,
          resolutionNote: note,
          assigneeId: current.assignee_id ?? auth.user.id,
        };
      } else {
        if (current.status !== "resolved") {
          throw new ApiError(400, "Only resolved actions can be reopened.");
        }
        await client.query(
          `UPDATE ops_actions
              SET status = 'open',
                  resolved_by = NULL,
                  resolved_at = NULL,
                  resolution_note = NULL,
                  updated_at = now()
            WHERE action_key = $1`,
          [actionKey]
        );
        nextStatus = "open";
        auditAction = "action.reopened";
        metadata = {
          previousStatus: current.status,
          previousResolutionNote: current.resolution_note,
        };
      }

      await writeAudit(
        client,
        auth.user,
        auditAction,
        "ops_action",
        actionKey,
        {
          shiftId,
          category: target.category,
          severity: target.severity,
          title: target.title,
          nextStatus,
          ...metadata,
        }
      );
    });

    return NextResponse.json({
      ok: true,
      actionKey,
      status: nextStatus,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
