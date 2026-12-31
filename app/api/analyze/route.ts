import { NextRequest, NextResponse } from "next/server";
import {
  DIESEL_PRICE_IDR,
  FleetUnit,
  FUEL_VARIANCE_THRESHOLD,
  SHIFTS,
  ShiftId,
  computeShiftKPIs,
} from "@/lib/fleet-data";

function buildLocalAnalysis(
  units: FleetUnit[],
  shiftLabel: string,
  targetMT: number,
  question?: string
): string {
  const kpis = computeShiftKPIs(units);
  const fuelAnomalies = units.filter(
    (u) =>
      u.payloadMT > 0 &&
      u.fuelLiters / u.payloadMT > u.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD
  );
  const idleUnits = units.filter((u) => u.idleMinutes >= 60);
  const maintUnits = units.filter((u) => u.status === "Maintenance Due");

  if (question) {
    const q = question.toLowerCase();
    if (q.includes("fuel") || q.includes("burn") || q.includes("cost")) {
      const details = fuelAnomalies
        .map((u) => {
          const actual = (u.fuelLiters / u.payloadMT).toFixed(2);
          const pct = Math.round(
            ((u.fuelLiters / u.payloadMT - u.baselineLitersPerMT) /
              u.baselineLitersPerMT) *
              100
          );
          return `- ${u.id} (${u.route}): ${actual} L/MT vs ${u.baselineLitersPerMT} L/MT baseline (+${pct}%). ${u.note}.`;
        })
        .join("\n");
      const costM = (kpis.fuelCostIDR / 1_000_000).toFixed(1);
      return `Fuel & Cost Analysis (${shiftLabel}):\n\nTotal fleet fuel: ${kpis.totalFuelL.toLocaleString()} L (~Rp ${costM}M @ Rp ${DIESEL_PRICE_IDR.toLocaleString()}/L).\nTruck average: ${kpis.avgFuelPerMT.toFixed(2)} L/MT across ${kpis.totalCoalMT.toLocaleString()} MT hauled.\n\nFlagged excess burn:\n${details || "- None above +15% threshold."}`;
    }

    if (q.includes("maint") || q.includes("risk") || q.includes("repair")) {
      const details = maintUnits
        .map(
          (u) =>
            `- ${u.id} (${u.model}, ${u.engineHours}/${u.serviceIntervalHours} hrs): ${u.note}`
        )
        .join("\n");
      return `Maintenance Risks (${shiftLabel}):\n\n${details || "- No units currently flagged Maintenance Due."}\n\nRecommendation: Prioritize units within 25 engine hours of service interval during shift handover.`;
    }

    if (q.includes("idle") || q.includes("bottleneck") || q.includes("route")) {
      const details = idleUnits
        .map((u) => `- ${u.id} (${u.route}): ${u.idleMinutes} min idle — ${u.note}`)
        .join("\n");
      return `Route & Idle Bottlenecks (${shiftLabel}):\n\n${details || "- No units >= 60m idle."}\n\nPit A -> ROM is running fastest (36–42 min cycle).`;
    }
  }

  const pctTarget = Math.round((kpis.totalCoalMT / targetMT) * 100);
  const topAnomalies = [
    ...fuelAnomalies.map(
      (u) =>
        `- ${u.id} (${u.route}): Fuel burn ${(u.fuelLiters / u.payloadMT).toFixed(2)} L/MT vs ${u.baselineLitersPerMT} baseline. ${u.note}.`
    ),
    ...maintUnits
      .filter((m) => !fuelAnomalies.some((f) => f.id === m.id))
      .map((u) => `- ${u.id} (${u.route}): ${u.note}.`),
    ...idleUnits
      .filter(
        (i) =>
          !fuelAnomalies.some((f) => f.id === i.id) &&
          !maintUnits.some((m) => m.id === i.id)
      )
      .map((u) => `- ${u.id} (${u.route}): ${u.idleMinutes}m idle — ${u.note}.`),
  ];

  return [
    `Shift Summary (${shiftLabel}):`,
    `- Production: ${kpis.totalCoalMT.toLocaleString()} MT hauled vs ${targetMT.toLocaleString()} MT target (${pctTarget}%).`,
    `- Fuel Burn: ${kpis.avgFuelPerMT.toFixed(2)} L/MT avg | Total Diesel Cost: Rp ${(kpis.fuelCostIDR / 1_000_000).toFixed(1)}M.`,
    ``,
    `Top Actionable Anomalies:`,
    ...(topAnomalies.length > 0
      ? topAnomalies
      : ["- All units operating within normal thresholds."]),
  ].join("\n");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const shiftId: ShiftId = body.shiftId === "night" ? "night" : "day";
    const shift = SHIFTS[shiftId];
    const units: FleetUnit[] = Array.isArray(body.units)
      ? body.units
      : shift.units;
    const question =
      typeof body.question === "string" ? body.question.trim() : "";

    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      const prompt = `You are a senior mining operations AI analyst. Analyze this shift data concisely in plain text (no markdown):
Site: ${shift.site}
Shift: ${shift.label}
Target: ${shift.targetMT} MT
Fleet Data: ${JSON.stringify(units)}
${question ? `User Question: ${question}` : "Provide a concise shift summary, top fuel/idle/maintenance anomalies, and immediate actions."}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          buildLocalAnalysis(units, shift.label, shift.targetMT, question);
        return NextResponse.json({ analysis: text, source: "gemini" });
      }
    }

    return NextResponse.json({
      analysis: buildLocalAnalysis(units, shift.label, shift.targetMT, question),
      source: "local-engine",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to analyze shift data" },
      { status: 500 }
    );
  }
}
