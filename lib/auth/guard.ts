import { NextResponse, type NextRequest } from "next/server";
import { can, type Permission } from "@/lib/rbac";
import { verifySessionToken } from "./session";
import { SESSION_COOKIE, type SessionUser } from "./types";

export async function getRequestUser(
  request: NextRequest
): Promise<SessionUser | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export type AuthResult =
  | { user: SessionUser; error?: undefined }
  | { user?: undefined; error: NextResponse };

export async function requireUser(request: NextRequest): Promise<AuthResult> {
  const user = await getRequestUser(request);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requirePermission(
  request: NextRequest,
  permission: Permission
): Promise<AuthResult> {
  const result = await requireUser(request);
  if (result.error) return result;
  if (!can(result.user.role, permission)) {
    return {
      error: NextResponse.json(
        {
          error: `Role ${result.user.role} cannot perform ${permission}`,
        },
        { status: 403 }
      ),
    };
  }
  return result;
}
