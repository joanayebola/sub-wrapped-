import { z } from "zod";
import { CLIENT_EVENTS } from "@/lib/events/names";
import { track } from "@/lib/events/server";
import { rateLimit, readJson, sameOrigin } from "@/lib/security/request";
import { UuidSchema } from "@/lib/services/reports";
import { getReportRow } from "@/lib/db/repo";

const Body = z.object({
  name: z.enum(CLIENT_EVENTS as [string, ...string[]]),
  sessionId: z.string().max(64).nullable().optional(),
  referrerSlug: z.string().max(80).nullable().optional(),
  reportId: UuidSchema.optional(),
  props: z.record(z.string().max(32), z.union([z.string().max(80), z.number(), z.boolean()])).optional(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 204 });
  const limited = await rateLimit(req, "event");
  if (limited) return new Response(null, { status: 204 });
  try {
    const body = Body.parse(await readJson(req, 4096));
    // Only link to reports that exist; the id itself reveals nothing.
    const reportId = body.reportId && (await getReportRow(body.reportId)) ? body.reportId : null;
    await track({ name: body.name as never, sessionId: body.sessionId ?? null, referrerSlug: body.referrerSlug ?? null, reportId, props: body.props });
  } catch {
    // Invalid events are dropped silently.
  }
  return new Response(null, { status: 204 });
}
