/**
 * Applies db/migrations to any Postgres (Neon in production, PGlite locally).
 * Idempotent: tracks applied files in schema_migrations. Uses the first of
 * MIGRATION_DATABASE_URL, DATABASE_URL_UNPOOLED (set by Vercel's Neon
 * integration) and DATABASE_URL. Prefer a direct (non-pooled) connection.
 */
import { existsSync } from "node:fs";
import postgres from "postgres";
import { applyMigrations } from "./lib/migrations";

async function main() {
  // Local convenience: read .env.local when the variables aren't already set.
  if (!process.env.MIGRATION_DATABASE_URL && !process.env.DATABASE_URL_UNPOOLED && !process.env.DATABASE_URL && existsSync(".env.local")) {
    process.loadEnvFile(".env.local");
  }
  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) {
    console.error("Set DATABASE_URL (or MIGRATION_DATABASE_URL) first.");
    process.exit(1);
  }
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await applyMigrations(
      (text) => sql.unsafe(text).simple(),
      async (text) => (await sql.unsafe(text)) as unknown as Array<{ name: string }>,
    );
    console.log("Migrations up to date.");
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
