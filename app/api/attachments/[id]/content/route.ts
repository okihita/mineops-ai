import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestUser } from "@/lib/auth/guard";
import { getPool } from "@/lib/db/client";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await params;
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const result = await getPool().query<{
    mime_type: string;
    url: string | null;
    data: Buffer | null;
  }>(`SELECT mime_type, url, data FROM attachments WHERE id = $1`, [id]);
  const row = result.rows[0];
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (row.data) {
    return new NextResponse(new Uint8Array(row.data), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type,
        "Cache-Control": "private, max-age=3600",
      },
    });
  }
  if (row.url) {
    const target = row.url.startsWith("/")
      ? new URL(row.url, request.nextUrl.origin)
      : row.url;
    return NextResponse.redirect(target);
  }
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}
