import { track } from "@/lib/events/server";
import { advanceJob } from "@/lib/jobs/engine";
import { publicJobView } from "@/lib/jobs/view";
import { jsonError, rateLimit, sameOrigin } from "@/lib/security/request";
import { getAdapter, getOwnedJob } from "@/lib/services/reports";

export const maxDuration = 60;

/** Called by the progress page while it is open; each call does one bounded unit of work. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "advance");
  if (limited) return limited;
  const { id } = await ctx.params;
  const owned = await getOwnedJob(id);
  if (!owned) return jsonError(404, "We couldn't find that generation.", "not_found");
  if (owned.job.status !== "queued" && owned.job.status !== "running") {
    return Response.json({ job: publicJobView(owned.job) }, { headers: { "cache-control": "no-store" } });
  }
  const result = await advanceJob(id, { adapter: getAdapter() });
  const job = result.job ?? owned.job;
  if (result.outcome === "finished") {
    const name = job.status === "failed" ? "generation_failed" : "generation_completed";
    await track({ name, sessionId: null, reportId: job.reportId, referrerSlug: job.referrerSlug, props: { status: job.status, pages: job.pagesFetched, cached: job.usedCache } });
  }
  // "busy": another worker (after(), cron or another tab) holds the lease; the client should wait.
  return Response.json({ job: publicJobView(job), busy: result.outcome === "busy" }, { headers: { "cache-control": "no-store" } });
}
