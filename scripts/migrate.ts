import { config } from "dotenv";
config({ path: ".env.local" });
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";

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
  const dir = join(process.cwd(), "db", "migrations");
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  try {
    for (const file of files) {
      const sql = readFileSync(join(dir, file), "utf8");
      await pool.query(sql);
      console.log("Applied migration:", file);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
