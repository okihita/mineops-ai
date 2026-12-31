import { connection, NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/guard";
import { query } from "@/lib/db/client";
import { isUserRole } from "@/lib/rbac";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const tokenUser = await getRequestUser(request);
    if (!tokenUser) return NextResponse.json({ user: null });
    const rows = await query<{
      id: string;
      email: string;
      name: string;
      role: string;
      title: string;
    }>(`SELECT id, email, name, role, title FROM users WHERE id = $1`, [
      tokenUser.id,
    ]);
    const row = rows[0];
    if (!row || !isUserRole(row.role)) {
      return NextResponse.json({ user: null });
    }
    return NextResponse.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        title: row.title,
      },
    });
  } catch (error) {
    console.error("session lookup failed", error);
    return NextResponse.json({ user: null }, { status: 500 });
  }
}
