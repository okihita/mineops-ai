import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/guard";
import { SESSION_COOKIE } from "@/lib/auth/types";
import { writeAudit } from "@/lib/db/audit";

export async function POST(request: NextRequest) {
  const user = await getRequestUser(request);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  if (user) {
    await writeAudit(null, user, "auth.logout", "user", user.id);
  }
  return response;
}
