import { isCardFormat } from "@/components/slides/formats";
import { cardFilename, renderSlidePng } from "@/lib/cards/render";
import { getActiveShareLink } from "@/lib/db/repo";
import { jsonError, rateLimit } from "@/lib/security/request";

/** Public card export, drawn only from the frozen public payload of an active share link. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string; slideId: string }> }) {
  const limited = await rateLimit(req, "card");
  if (limited) return limited;
  const { slug, slideId } = await ctx.params;
  if (!/^[a-z0-9-]{6,80}$/.test(slug)) return jsonError(404, "Not found.", "not_found");
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "portrait";
  if (!isCardFormat(format)) return jsonError(400, "Unknown card format.", "bad_format");
  const link = await getActiveShareLink(slug);
  if (!link) return jsonError(404, "This Wrapped is no longer shared.", "not_found");
  const payload = link.publicPayload;
  const slide = slideId === "og" ? (payload.slides.find((s) => s.kind === "summary") ?? payload.slides[0]) : payload.slides.find((s) => s.id === slideId);
  if (!slide) return jsonError(404, "Not found.", "not_found");
  const index = payload.slides.indexOf(slide);
  return renderSlidePng({
    slide,
    slides: payload.slides,
    format: slideId === "og" ? "landscape" : format,
    publicationName: payload.publication.name,
    brandColor: payload.publication.brandColor,
    logoUrl: payload.publication.logoUrl,
    // Short cache so revocation takes effect quickly at the CDN.
    cacheSeconds: 300,
    filename: cardFilename(payload.publication.name, payload.periodLabel, index, slide.id, format),
    download: url.searchParams.get("download") === "1",
  });
}
