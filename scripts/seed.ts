import { config } from "dotenv";
config({ path: ".env.local" });
import { Pool } from "pg";
import { seedDatabase } from "../lib/db/seed";

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ??
    process.env.DATABASE_URL ??
    "";
  if (!connectionString) {
    throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required");
  }
  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes("neon.tech")
      ? { rejectUnauthorized: false }
      : undefined,
    max: 1,
  });
  try {
    await seedDatabase(pool);
    const counts = await pool.query<{
      users: string;
      trips: string;
      field_checks: string;
      daily_kpis: string;
    }>(`SELECT
      (SELECT count(*) FROM users)::text AS users,
      (SELECT count(*) FROM trips)::text AS trips,
      (SELECT count(*) FROM field_checks)::text AS field_checks,
      (SELECT count(*) FROM daily_kpis)::text AS daily_kpis`);
    console.log("Seeded MineOps demo database:", counts.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
