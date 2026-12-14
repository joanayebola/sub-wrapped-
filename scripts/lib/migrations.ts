import fs from "node:fs";
import path from "node:path";

export const MIGRATIONS_DIR = path.resolve(__dirname, "../../supabase/migrations");

export function listMigrations(): Array<{ name: string; sql: string }> {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: fs.readFileSync(path.join(MIGRATIONS_DIR, name), "utf8") }));
}

/** Runs pending migrations through any executor that can run a multi-statement script. */
export async function applyMigrations(exec: (sql: string) => Promise<unknown>, query: (sql: string) => Promise<Array<{ name: string }>>, log = console.log) {
  await exec(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now());
    alter table schema_migrations enable row level security;`);
  const done = new Set((await query("select name from schema_migrations")).map((r) => r.name));
  for (const m of listMigrations()) {
    if (done.has(m.name)) continue;
    await exec(`begin;\n${m.sql}\ninsert into schema_migrations (name) values ('${m.name.replace(/'/g, "''")}');\ncommit;`);
    log(`applied ${m.name}`);
  }
}
