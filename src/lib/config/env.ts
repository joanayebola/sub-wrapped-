import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once on first use. Reading is lazy so that
 * `next build` can prerender static pages without a database configured.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Postgres connection string. Neon: the pooled connection string (host contains -pooler). */
  DATABASE_URL: z.string().url().optional(),
  /** Public origin of the site, used in share links, cards and Open Graph tags. */
  APP_URL: z.string().url().default("http://localhost:3000"),
  /** Secret mixed into hashed IP addresses (rate limiting, abuse prevention). */
  IP_HASH_SALT: z.string().min(16).optional(),
  /** Bearer token Vercel Cron (or any scheduler) sends to /api/cron/advance. */
  CRON_SECRET: z.string().min(16).optional(),
  /**
   * Optional egress proxy for outbound fetches (for example a corporate or
   * sandbox proxy). When set, the proxy resolves DNS, so resolved-IP checks
   * are delegated to it; hostname and IP-literal checks still apply. Leave
   * unset in production. Production refuses it unless
   * OUTBOUND_PROXY_ENFORCES_EGRESS=true confirms the proxy itself blocks
   * private, loopback and metadata addresses.
   */
  OUTBOUND_PROXY_URL: z.string().url().optional(),
  OUTBOUND_PROXY_ENFORCES_EGRESS: z.enum(["true", "false"]).optional(),
  /** Default reporting period id, for example "2026". Defaults to the current year. */
  DEFAULT_REPORT_PERIOD: z
    .string()
    .regex(/^\d{4}(-Q[1-4]|-\d{2})?$/)
    .optional(),
  /** Earliest year that can be selected. */
  FIRST_REPORT_YEAR: z.coerce.number().int().min(2017).max(2100).default(2024),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${fields}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production") {
    const missing = (["DATABASE_URL", "IP_HASH_SALT", "CRON_SECRET"] as const).filter((k) => !env[k]);
    if (missing.length) throw new Error(`Missing required production environment variables: ${missing.join(", ")}`);
    if (env.OUTBOUND_PROXY_URL && env.OUTBOUND_PROXY_ENFORCES_EGRESS !== "true") {
      throw new Error("OUTBOUND_PROXY_URL bypasses resolved-IP checks. Unset it, or set OUTBOUND_PROXY_ENFORCES_EGRESS=true if the proxy blocks private addresses.");
    }
  }
  cached = env;
  return env;
}

export function requireDatabaseUrl(): string {
  const url = getEnv().DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured. See DEPLOYMENT.md.");
  return url;
}

/** For tests only. */
export function resetEnvCache() {
  cached = null;
}
