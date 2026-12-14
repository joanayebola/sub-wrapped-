/**
 * Local Postgres for development: PGlite persisted in .data/pglite, served on
 * 127.0.0.1:54329 with all migrations applied. Pair with:
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable
 *   DATABASE_POOL_MAX=1
 */
import fs from "node:fs";
import path from "node:path";
import { startPglite } from "./lib/pglite-server";

const port = Number(process.env.PGLITE_PORT ?? 54329);
const dataDir = path.resolve(__dirname, "../.data/pglite");
fs.mkdirSync(dataDir, { recursive: true });

startPglite({ dataDir, port }).then((s) => {
  console.log(`PGlite ready at ${s.url}`);
  const stop = async () => {
    await s.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
});
