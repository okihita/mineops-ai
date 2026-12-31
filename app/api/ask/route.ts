import { NextRequest, NextResponse } from "next/server";
import { answerOpsQuestion, parseAskRequest } from "@/lib/ops-assistant";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const input = parseAskRequest(body);
    return NextResponse.json(answerOpsQuestion(input));
  } catch {
    return NextResponse.json(
      { error: "Failed to answer the question" },
      { status: 500 }
    );
  }
}
