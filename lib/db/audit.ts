import type { Pool, PoolClient } from "pg";
import { getPool } from "./client";
import type { SessionUser } from "@/lib/auth/types";

type Queryable = Pool | PoolClient;

export async function writeAudit(
  db: Queryable | null | undefined,
  actor: SessionUser | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    const runner = db ?? getPool();
    await runner.query(
      `INSERT INTO audit_log (actor_id, actor_name, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        actor?.id ?? null,
        actor?.name ?? "system",
        actor?.role ?? "system",
        action,
        entityType,
        entityId,
        JSON.stringify(metadata),
      ]
    );
  } catch (error) {
    console.error("audit log failed", error);
  }
}
