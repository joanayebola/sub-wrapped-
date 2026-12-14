import "server-only";
import { insertEvent } from "@/lib/db/repo";
import type { EventName } from "./names";

type PropValue = string | number | boolean | null;

/**
 * Records a product event. Props are restricted to short scalars; callers never
 * pass subscriber data, revenue, e-mail addresses or article text. Failures are
 * logged and swallowed: analytics must never break the product.
 */
export async function track(e: { name: EventName; sessionId?: string | null; reportId?: string | null; referrerSlug?: string | null; props?: Record<string, PropValue> }) {
  const props: Record<string, PropValue> = {};
  for (const [k, v] of Object.entries(e.props ?? {}).slice(0, 12)) {
    if (!/^[a-z_]{1,32}$/.test(k)) continue;
    props[k] = typeof v === "string" ? v.slice(0, 80) : v;
  }
  const sessionId = e.sessionId && /^[A-Za-z0-9_-]{8,64}$/.test(e.sessionId) ? e.sessionId : null;
  const referrerSlug = e.referrerSlug && /^[a-z0-9-]{6,80}$/.test(e.referrerSlug) ? e.referrerSlug : null;
  try {
    await insertEvent({ name: e.name, sessionId, reportId: e.reportId ?? null, referrerSlug, props });
  } catch (err) {
    console.error("[events] insert failed", e.name, err instanceof Error ? err.message : "unknown");
  }
}
