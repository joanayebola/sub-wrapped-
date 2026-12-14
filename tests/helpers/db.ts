import postgres from "postgres";
import { startPglite } from "../../scripts/lib/pglite-server";
import type { Sql } from "@/lib/db/client";

/** Starts a fresh migrated database for one test file. */
export async function startTestDb() {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const server = await startPglite({ port, quiet: true });
  const sql = postgres(server.url, { max: 1, prepare: false, onnotice: () => {}, transform: { undefined: null } }) as unknown as Sql;
  return {
    sql,
    url: server.url,
    async stop() {
      await sql.end({ timeout: 1 });
      await server.stop();
    },
  };
}
