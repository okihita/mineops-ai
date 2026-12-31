import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/guard";
import { saveImageAttachment } from "@/lib/attachments";
import { writeAudit } from "@/lib/db/audit";
import { getActiveDieselPrice, withTransaction } from "@/lib/db/client";
import { buildOpsState } from "@/lib/db/ops-state";

const fuelIssueSchema = z.object({
  shiftId: z.enum(["day", "night"]),
  unitId: z.string().min(2).max(24),
  litres: z.coerce.number().positive().max(5000),
  note: z.string().trim().max(240).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requirePermission(request, "fuel_issue:create");
  if (auth.error) return auth.error;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let raw: unknown;
    let receipt: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("receipt");
      if (file instanceof File && file.size > 0) {
        receipt = file;
      }
      raw = {
        shiftId: form.get("shiftId"),
        unitId: form.get("unitId"),
        litres: form.get("litres"),
        note: form.get("note") ?? "",
      };
    } else {
      raw = await request.json().catch(() => null);
    }

    const parsed = fuelIssueSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(400, "Enter a valid unit, litres above 0 and up to 5,000 L.");
    }
    const { shiftId, unitId, litres, note } = parsed.data;

    const issueCode = await withTransaction(async (client) => {
      const unit = await client.query(
        `SELECT 1 FROM shift_units WHERE shift_id = $1 AND unit_id = $2`,
        [shiftId, unitId]
      );
      if (unit.rows.length === 0) {
        throw new ApiError(400, "Unit is not assigned to the selected shift.");
      }
      const dieselPrice = await getActiveDieselPrice(client);
      const codeResult = await client.query<{ code: string }>(
        `SELECT 'FUL-M-' || lpad(nextval('fuel_manual_seq')::text, 3, '0') AS code`
      );
      const code = codeResult.rows[0].code;

      let receiptUrl: string | null = null;
      let receiptAttachmentId: string | null = null;
      if (receipt) {
        const saved = await saveImageAttachment(
          client,
          receipt,
          "fuel_receipt",
          auth.user.id
        );
        receiptUrl = saved.url;
        receiptAttachmentId = saved.id;
      }

      await client.query(
        `INSERT INTO fuel_issues
          (issue_code, shift_id, unit_id, litres, diesel_price_idr, note, source, receipt_url, receipt_attachment_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,'manual',$7,$8,$9)`,
        [
          code,
          shiftId,
          unitId,
          litres,
          dieselPrice,
          note || "Manual fuel issue",
          receiptUrl,
          receiptAttachmentId,
          auth.user.id,
        ]
      );
      await writeAudit(client, auth.user, "fuel_issue.created", "fuel_issue", code, {
        shiftId,
        unitId,
        litres,
        dieselPrice,
        hasReceipt: Boolean(receipt),
      });
      return code;
    });

    return NextResponse.json({
      state: await buildOpsState(),
      issueId: issueCode,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
