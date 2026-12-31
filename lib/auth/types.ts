import type { UserRole } from "@/lib/rbac";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
}

export const SESSION_COOKIE = "mineops_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;
