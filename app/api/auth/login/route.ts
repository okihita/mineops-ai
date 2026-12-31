import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { signSession } from "@/lib/auth/session";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  type SessionUser,
} from "@/lib/auth/types";
import { query } from "@/lib/db/client";
import { writeAudit } from "@/lib/db/audit";
import { isUserRole } from "@/lib/rbac";

const loginSchema = z.object({ userId: z.string().uuid() });

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "A valid persona is required" }, { status: 400 });
    }
    const rows = await query<{
      id: string;
      email: string;
      name: string;
      role: string;
      title: string;
    }>(
      `SELECT id, email, name, role, title FROM users WHERE id = $1`,
      [parsed.data.userId]
    );
    const row = rows[0];
    if (!row || !isUserRole(row.role)) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const user: SessionUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      title: row.title,
    };
    const token = await signSession(user);
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    await writeAudit(null, user, "auth.login", "user", user.id, {
      role: user.role,
      demo: true,
    });
    return response;
  } catch (error) {
    console.error("login failed", error);
    return NextResponse.json({ error: "Could not sign in" }, { status: 500 });
  }
}
