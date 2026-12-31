import { connection, NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/guard";
import { buildOpsState } from "@/lib/db/ops-state";

export async function GET(request: NextRequest) {
  await connection();
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  try {
    return NextResponse.json({ state: await buildOpsState() });
  } catch (error) {
    console.error("ops state failed", error);
    return NextResponse.json(
      { error: "Could not load operations state" },
      { status: 500 }
    );
  }
}
