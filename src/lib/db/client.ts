import "server-only";
import postgres from "postgres";
import { requireDatabaseUrl } from "@/lib/config/env";

export type Sql = postgres.Sql<Record<string, unknown>>;

const globalForDb = globalThis as unknown as { __subwrappedSql?: Sql };

/**
 * One pooled client per server instance. `prepare: false` keeps it compatible
 * with transaction-mode poolers such as Neon's pooled endpoint (PgBouncer).
 */
export function db(): Sql {
  if (!globalForDb.__subwrappedSql) {
    const url = requireDatabaseUrl();
    globalForDb.__subwrappedSql = postgres(url, {
      prepare: false,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      idle_timeout: 20,
      connect_timeout: 10,
      onnotice: () => {},
      transform: { undefined: null },
    }) as Sql;
  }
  return globalForDb.__subwrappedSql;
}

/** Tests: point the app at a specific connection. */
export function setDbForTests(sql: Sql | undefined) {
  globalForDb.__subwrappedSql = sql;
}
