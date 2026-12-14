import { isCardFormat } from "@/components/slides/formats";
import { cardFilename, renderSlidePng } from "@/lib/cards/render";
import { jsonError, rateLimit } from "@/lib/security/request";
import { getOwnedReport } from "@/lib/services/reports";

/** Owner-only card export: any slide of the owner's report, including private ones. */
export async function GET(req: Request, ctx: { params: Promise<{ reportId: string; slideId: string }> }) {
  const limited = await rateLimit(req, "card");
  if (limited) return limited;
  const { reportId, slideId } = await ctx.params;
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "portrait";
  if (!isCardFormat(format)) return jsonError(400, "Unknown card format.", "bad_format");
  const owned = await getOwnedReport(reportId);
  if (!owned) return jsonError(404, "Not found.", "not_found");
  const { report } = owned;
  const slide = report.slides.find((s) => s.id === slideId);
  if (!slide) return jsonError(404, "Not found.", "not_found");
  const index = report.slides.indexOf(slide);
  return renderSlidePng({
    slide,
    slides: report.slides,
    format,
    publicationName: report.publication.name,
    brandColor: report.publication.brandColor,
    logoUrl: report.publication.logoUrl,
    cacheSeconds: 0,
    filename: cardFilename(report.publication.name, report.periodId, index, slide.id, format),
    download: url.searchParams.get("download") === "1",
  });
}
