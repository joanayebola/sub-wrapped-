import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { applyMigrations } from "./migrations";

/**
 * Real Postgres (PGlite, compiled to WASM) behind the Postgres wire protocol.
 * Used for local development without Docker and for integration tests, so the
 * same SQL migrations and repository code run everywhere.
 *
 * PGlite is single-connection: clients must use a pool of 1 (DATABASE_POOL_MAX=1)
 * so transactions never interleave.
 */
export async function startPglite(opts: { dataDir?: string; port: number; quiet?: boolean }) {
  const db = opts.dataDir ? await PGlite.create(opts.dataDir) : await PGlite.create();
  await applyMigrations(
    (sql) => db.exec(sql),
    async (sql) => (await db.query<{ name: string }>(sql)).rows,
    opts.quiet ? () => {} : console.log,
  );
  const server = new PGLiteSocketServer({ db, port: opts.port, host: "127.0.0.1", maxConnections: 4 });
  await server.start();
  return {
    db,
    url: `postgres://postgres:postgres@127.0.0.1:${opts.port}/postgres?sslmode=disable`,
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}
