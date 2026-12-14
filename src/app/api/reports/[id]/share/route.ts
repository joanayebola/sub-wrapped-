import { z } from "zod";
import { createShareLink, listShareLinks } from "@/lib/db/repo";
import { track } from "@/lib/events/server";
import { jsonError, rateLimit, readJson, sameOrigin } from "@/lib/security/request";
import { buildPublicPayload, newShareSlug } from "@/lib/share/public-payload";
import { getOwnedReport } from "@/lib/services/reports";

const Body = z.object({
  slideIds: z.array(z.string().regex(/^[a-z-]{2,40}$/)).min(1).max(30),
  includePrivate: z.boolean().default(false),
});

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const owned = await getOwnedReport(id);
  if (!owned) return jsonError(404, "Not found.", "not_found");
  const links = await listShareLinks(id);
  return Response.json({ links: links.map((l) => ({ id: l.id, slug: l.slug, slideIds: l.slideIds, includePrivate: l.includePrivate, viewCount: l.viewCount, createdAt: l.createdAt, revokedAt: l.revokedAt })) });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "share");
  if (limited) return limited;
  const { id } = await ctx.params;
  const owned = await getOwnedReport(id);
  if (!owned) return jsonError(404, "Not found.", "not_found");
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await readJson(req));
  } catch {
    return jsonError(400, "Choose at least one slide to share.", "invalid_body");
  }
  const payload = buildPublicPayload(owned.report, body.slideIds, body.includePrivate);
  if (!payload.slides.length) return jsonError(400, "None of those slides can be shared.", "nothing_to_share");
  const link = await createShareLink({
    reportId: id,
    ownerId: owned.ownerId,
    slug: newShareSlug(owned.report.publication.name, owned.report.periodId),
    slideIds: payload.slides.map((s) => s.id),
    includePrivate: body.includePrivate,
    payload,
  });
  await track({ name: "share_link_created", reportId: id, props: { slides: payload.slides.length, private: body.includePrivate } });
  return Response.json({ link: { id: link.id, slug: link.slug } }, { status: 201 });
}
