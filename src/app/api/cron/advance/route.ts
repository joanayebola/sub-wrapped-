import { getEnv } from "@/lib/config/env";
import { failStaleJobs, listResumableJobs, purgeExpired } from "@/lib/db/repo";
import { advanceJob } from "@/lib/jobs/engine";
import { safeEqual } from "@/lib/security/owner";
import { getAdapter } from "@/lib/services/reports";

export const maxDuration = 60;

/**
 * Scheduler entry point (Vercel Cron, every minute). Resumes jobs whose page
 * was closed or whose worker died, expires day-old jobs, and purges caches.
 */
export async function GET(req: Request) {
  const secret = getEnv().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  const started = Date.now();
  const ids = await listResumableJobs(10);
  let advanced = 0;
  for (const id of ids) {
    if (Date.now() - started > 45_000) break;
    await advanceJob(id, { adapter: getAdapter(), budgetMs: 6_000 }).catch(() => {});
    advanced++;
  }
  const expired = await failStaleJobs();
  if (new Date().getUTCMinutes() === 0) await purgeExpired();
  return Response.json({ advanced, expired });
}
