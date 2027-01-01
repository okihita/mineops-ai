import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { saveImageAttachment } from "@/lib/attachments";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";
import {
  checkTypeFor,
  checklistFor,
  isSafetyCriticalKey,
} from "@/lib/field-check-templates";
import type { FleetUnit } from "@/lib/fleet-data";

const itemSchema = z.object({
  itemKey: z.string().min(2).max(64),
  result: z.enum(["pass", "fail", "na"]),
  note: z.string().trim().max(300).optional().default(""),
});

const payloadSchema = z.object({
  shiftId: z.enum(["day", "night"]),
  clientRequestId: z
    .string()
    .trim()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/)
    .optional(),
  unitId: z.string().min(2).max(24),
  notes: z.string().trim().max(500).optional().default(""),
  createWorkOrder: z.boolean(),
  items: z.array(itemSchema).min(1).max(20),
});

export async function POST(request: NextRequest) {
  const auth = await requirePermission(request, "field_check:create");
  if (auth.error) return auth.error;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      throw new ApiError(400, "Field checks must be submitted as multipart form data.");
    }
    const form = await request.formData();
    let parsedItems: unknown;
    try {
      parsedItems = JSON.parse(String(form.get("items") ?? "[]"));
    } catch {
      throw new ApiError(400, "Checklist payload is invalid.");
    }
    const rawClientRequestId = form.get("clientRequestId");
    const parsed = payloadSchema.safeParse({
      shiftId: form.get("shiftId"),
      clientRequestId:
        typeof rawClientRequestId === "string" && rawClientRequestId.trim()
          ? rawClientRequestId.trim()
          : undefined,
      unitId: form.get("unitId"),
      notes: form.get("notes") ?? "",
      createWorkOrder: String(form.get("createWorkOrder")) === "true",
      items: parsedItems,
    });
    if (!parsed.success) {
      throw new ApiError(400, "Select a unit and complete the checklist.");
    }
    const { shiftId, clientRequestId, unitId, notes, createWorkOrder, items } =
      parsed.data;

    const filesByKey = new Map<string, File>();
    for (const item of items) {
      if (item.result !== "fail") continue;
      const file = form.get(`photo_${item.itemKey}`);
      if (file instanceof File && file.size > 0) {
        filesByKey.set(item.itemKey, file);
      }
    }

    const result = await withTransaction(async (client) => {
      const unitResult = await client.query<{ type: FleetUnit["type"] }>(
        `SELECT type FROM shift_units WHERE shift_id = $1 AND unit_id = $2`,
        [shiftId, unitId]
      );
      const unitType = unitResult.rows[0]?.type;
      if (!unitType) {
        throw new ApiError(400, "Unit is not assigned to the selected shift.");
      }
      const template = checklistFor(unitType);
      const itemByKey = new Map(items.map((item) => [item.itemKey, item]));
      if (
        items.length !== template.length ||
        template.some((templateItem) => !itemByKey.has(templateItem.key))
      ) {
        throw new ApiError(400, "Checklist does not match the unit template.");
      }

      const failedItems = template.filter(
        (templateItem) => itemByKey.get(templateItem.key)?.result === "fail"
      );
      for (const failed of failedItems) {
        const item = itemByKey.get(failed.key)!;
        if (item.note.trim().length < 3) {
          throw new ApiError(
            400,
            `Add a note for failed item "${failed.label}".`
          );
        }
        const file = filesByKey.get(failed.key);
        if (!file) {
          throw new ApiError(
            400,
            `Attach a photo for failed item "${failed.label}".`
          );
        }
      }

      if (clientRequestId) {
        const existing = await client.query<{
          check_code: string;
          work_order_id: string | null;
        }>(
          `SELECT check_code, work_order_id FROM field_checks
           WHERE client_request_id = $1`,
          [clientRequestId]
        );
        if (existing.rows[0]) {
          return {
            code: existing.rows[0].check_code,
            workOrderId: existing.rows[0].work_order_id,
            duplicate: true,
          };
        }
      }

      const codeResult = await client.query<{ code: string }>(
        `SELECT 'FC-' || nextval('field_check_seq')::text AS code`
      );
      const code = codeResult.rows[0].code;
      const checkType = checkTypeFor(unitType);

      const checkResult = await client.query<{ id: string }>(
        `INSERT INTO field_checks
          (check_code, shift_id, unit_id, check_type, inspector_id, inspector_name, status, notes, failed_count, client_request_id)
         VALUES ($1,$2,$3,$4,$5,$6,'Open',$7,$8,$9)
         RETURNING id`,
        [
          code,
          shiftId,
          unitId,
          checkType,
          auth.user.id,
          auth.user.name,
          notes,
          failedItems.length,
          clientRequestId ?? null,
        ]
      );
      const checkId = checkResult.rows[0].id;

      for (let index = 0; index < template.length; index += 1) {
        const templateItem = template[index];
        const item = itemByKey.get(templateItem.key)!;
        let photoUrl: string | null = null;
        let photoAttachmentId: string | null = null;
        if (item.result === "fail") {
          const saved = await saveImageAttachment(
            client,
            filesByKey.get(templateItem.key)!,
            "field_check_photo",
            auth.user.id
          );
          photoUrl = saved.url;
          photoAttachmentId = saved.id;
        }
        await client.query(
          `INSERT INTO field_check_items
            (check_id, item_key, label, result, note, photo_url, photo_attachment_id, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            checkId,
            templateItem.key,
            templateItem.label,
            item.result,
            item.result === "fail" ? item.note.trim() : "",
            photoUrl,
            photoAttachmentId,
            index,
          ]
        );
      }

      let workOrderId: string | null = null;
      if (failedItems.length > 0 && createWorkOrder) {
        const orderResult = await client.query<{ id: string }>(
          `SELECT 'WO-' || nextval('work_order_seq')::text AS id`
        );
        workOrderId = orderResult.rows[0].id;
        const critical = failedItems.some((item) =>
          isSafetyCriticalKey(item.key)
        );
        const issue = `${code} P2H failed: ${failedItems
          .map((item) => item.label)
          .join("; ")}${notes ? ` — ${notes.slice(0, 140)}` : ""}`;
        await client.query(
          `INSERT INTO work_orders
            (id, unit_id, priority, issue, assigned_to, status, source_check_id, created_by)
           VALUES ($1,$2,$3,$4,'Workshop Queue','Open',$5,$6)`,
          [workOrderId, unitId, critical ? "High" : "Routine", issue, checkId, auth.user.id]
        );
        await client.query(
          "UPDATE field_checks SET work_order_id = $1 WHERE id = $2",
          [workOrderId, checkId]
        );
        await writeAudit(client, auth.user, "work_order.created", "work_order", workOrderId, {
          unitId,
          priority: critical ? "High" : "Routine",
          autoFromFieldCheck: code,
        });
      }

      await writeAudit(client, auth.user, "field_check.created", "field_check", code, {
        shiftId,
        unitId,
        failedCount: failedItems.length,
        workOrderId,
        photoCount: failedItems.length,
        clientRequestId: clientRequestId ?? null,
      });
      return { code, workOrderId, duplicate: false };
    });

    return NextResponse.json({
      state: await buildOpsState(),
      fieldCheckCode: result.code,
      workOrderId: result.workOrderId,
      deduplicated: result.duplicate,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
