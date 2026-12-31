import { connection, NextResponse } from "next/server";
import { query } from "@/lib/db/client";
import { ROLE_DESCRIPTIONS, isUserRole } from "@/lib/rbac";

export async function GET() {
  await connection();
  try {
    const rows = await query<{
      id: string;
      email: string;
      name: string;
      role: string;
      title: string;
    }>(
      `SELECT id, email, name, role, title
         FROM users
        ORDER BY CASE role
          WHEN 'field_supervisor' THEN 1
          WHEN 'ops_planner' THEN 2
          WHEN 'manager' THEN 3
          ELSE 4
        END`
    );
    return NextResponse.json({
      personas: rows
        .filter((row) => isUserRole(row.role))
        .map((row) => ({
          id: row.id,
          email: row.email,
          name: row.name,
          title: row.title,
          role: row.role,
          roleDescription: isUserRole(row.role)
            ? ROLE_DESCRIPTIONS[row.role]
            : "",
        })),
    });
  } catch (error) {
    console.error("personas failed", error);
    return NextResponse.json(
      { error: "Could not load demo personas" },
      { status: 500 }
    );
  }
}
