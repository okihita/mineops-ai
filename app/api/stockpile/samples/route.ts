import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/auth/guard";
import { writeAudit } from "@/lib/db/audit";
import { withTransaction } from "@/lib/db/client";
import {
  QUALITY_SAMPLE_SOURCES,
  assessCoalQuality,
  validateQualitySampleInput,
  type NormalizedQualitySample,
  type QualitySample,
} from "@/lib/stockpile";
import { normalizeWeighbridgeTimestamp } from "@/lib/weighbridge";
import { can } from "@/lib/rbac";

const bodySchema = z.object({
  sampledAt: z.string().min(1).max(60),
  sampleSource: z.enum(QUALITY_SAMPLE_SOURCES),
  reference: z.string().min(1).max(100),
  garKcal: z.number().finite(),
  moisturePct: z.number().finite(),
  ashPct: z.number().finite(),
  sulphurPct: z.number().finite(),
  notes: z.string().max(1000).default(""),
});

export async function POST(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  if (!can(auth.user.role, "port:update")) {
    return NextResponse.json(
      { error: `Role ${auth.user.role} cannot perform port:update` },
      { status: 403 }
    );
  }
  try {
    const body = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        "Enter a source, reference, sampling time and valid GAR, moisture, ash and sulphur values."
      );
    }
    const data = parsed.data;
    const normalizedTimestamp =
      normalizeWeighbridgeTimestamp(data.sampledAt) ?? "";
    const validation = validateQualitySampleInput({
      sampledAt: normalizedTimestamp,
      sampleSource: data.sampleSource,
      reference: data.reference,
      garKcal: data.garKcal,
      moisturePct: data.moisturePct,
      ashPct: data.ashPct,
      sulphurPct: data.sulphurPct,
      notes: data.notes,
    });
    if (!validation.ok) throw new ApiError(400, validation.error);
    const sampleInput: NormalizedQualitySample = validation.sample;
    const previewSample: QualitySample = {
      id: "pending",
      ...sampleInput,
    };
    const assessment = assessCoalQuality(previewSample);
    const failedLabels = assessment.results
      .filter((result) => !result.pass)
      .map((result) => result.label);

    const outcome = await withTransaction(async (client) => {
      const inserted = await client.query<{
        id: string;
        sampled_at: Date | string;
      }>(
        `INSERT INTO coal_quality_samples
          (sampled_at, sample_source, reference, gar_kcal, moisture_pct,
           ash_pct, sulphur_pct, notes, source, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'manual', $9)
         RETURNING id, sampled_at`,
        [
          sampleInput.sampledAt,
          sampleInput.sampleSource,
          sampleInput.reference,
          sampleInput.garKcal,
          sampleInput.moisturePct,
          sampleInput.ashPct,
          sampleInput.sulphurPct,
          sampleInput.notes,
          auth.user.id,
        ]
      );
      const row = inserted.rows[0];
      if (!row) throw new ApiError(500, "Sample could not be recorded.");
      const sampleId = String(row.id);
      const sampledAtIso =
        row.sampled_at instanceof Date
          ? row.sampled_at.toISOString()
          : new Date(row.sampled_at).toISOString();
      await writeAudit(
        client,
        auth.user,
        "stockpile.sample_recorded",
        "coal_quality_sample",
        sampleId,
        {
          sampleId,
          reference: sampleInput.reference,
          sampleSource: sampleInput.sampleSource,
          garKcal: sampleInput.garKcal,
          moisturePct: sampleInput.moisturePct,
          ashPct: sampleInput.ashPct,
          sulphurPct: sampleInput.sulphurPct,
          specPass: assessment.allPass,
          failures: failedLabels,
        }
      );
      return {
        sample: {
          id: sampleId,
          sampledAt: sampledAtIso,
          sampleSource: sampleInput.sampleSource,
          reference: sampleInput.reference,
          garKcal: sampleInput.garKcal,
          moisturePct: sampleInput.moisturePct,
          ashPct: sampleInput.ashPct,
          sulphurPct: sampleInput.sulphurPct,
          notes: sampleInput.notes,
        },
        spec: {
          passed: assessment.passed,
          total: assessment.total,
          allPass: assessment.allPass,
          failures: failedLabels,
        },
      };
    });
    return NextResponse.json({ ok: true, ...outcome }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
