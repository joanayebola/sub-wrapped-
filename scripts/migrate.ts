/**
 * Applies supabase/migrations to the database in DATABASE_URL (any Postgres,
 * including Supabase). Idempotent: tracks applied files in schema_migrations.
 * Prefer the direct (non-pooled, port 5432) connection string for migrations.
 */
import postgres from "postgres";
import { applyMigrations } from "./lib/migrations";

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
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
