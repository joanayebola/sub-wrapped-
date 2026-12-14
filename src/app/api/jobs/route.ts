import { after } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/config/env";
import { parsePeriodId, PeriodIdSchema } from "@/lib/config/period";
import * as repo from "@/lib/db/repo";
import { track } from "@/lib/events/server";
import { advanceJob, ENGINE_VERSION } from "@/lib/jobs/engine";
import { getOrCreateOwnerId } from "@/lib/security/owner";
import { jsonError, rateLimit, readJson, sameOrigin } from "@/lib/security/request";
import { getAdapter, UuidSchema } from "@/lib/services/reports";
import { isValidTimeZone } from "@/lib/time/zone";

export const maxDuration = 60;

const Body = z.object({
  publicationId: UuidSchema,
  periodId: PeriodIdSchema,
  timezone: z.string().min(1).max(64).refine(isValidTimeZone, "Unknown timezone"),
  ref: z.string().regex(/^[a-z0-9-]{6,80}$/).optional(),
  sessionId: z.string().max(64).optional(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "createJob");
  if (limited) return limited;
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await readJson(req));
  } catch {
    return jsonError(400, "Some details were missing. Go back and try again.", "invalid_body");
  }
  const period = parsePeriodId(body.periodId);
  const firstYear = getEnv().FIRST_REPORT_YEAR;
  if (period.year < firstYear || period.year > new Date().getUTCFullYear()) {
    return jsonError(400, "That reporting period isn't available.", "invalid_period");
  }
  const publication = await repo.getPublication(body.publicationId);
  if (!publication) return jsonError(404, "We couldn't find that publication. Start again from the home page.", "not_found");

  const ownerId = await getOrCreateOwnerId();
  await repo.ensurePeriod(period);
  const { job, created } = await repo.createOrGetActiveJob({
    ownerId,
    publicationId: publication.id,
    periodId: period.id,
    timezone: body.timezone,
    engineVersion: ENGINE_VERSION,
    referrerSlug: body.ref ?? null,
  });
  if (created) {
    await track({ name: "generation_started", sessionId: body.sessionId ?? null, referrerSlug: body.ref ?? null, props: { period: period.id } });
    // Start work immediately; polling and the cron sweeper continue it if this is cut short.
    after(async () => {
      await advanceJob(job.id, { adapter: getAdapter() }).catch(() => {});
    });
  }
  return Response.json({ jobId: job.id }, { status: created ? 201 : 200 });
}
