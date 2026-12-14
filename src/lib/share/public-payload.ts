import { randomBytes } from "node:crypto";
import type { FullReport, PublicSharePayload } from "@/lib/db/repo";
import type { SlideSpec } from "@/lib/story/types";

/** Slides a public page may show by default (no private analytics). */
export function defaultShareableSlides(slides: SlideSpec[]): SlideSpec[] {
  return slides.filter((s) => s.shareable && !s.sensitive);
}

/**
 * Builds the frozen public copy of a report. Only slide specs are copied:
 * never metrics, insights, provenance internals or import aggregates.
 * Sensitive slides and summary rows are removed unless the owner opted in.
 */
export function buildPublicPayload(report: FullReport, selectedIds: string[], includePrivate: boolean): PublicSharePayload {
  const selected = new Set(selectedIds);
  const slides = report.slides
    .filter((s) => selected.has(s.id))
    .filter((s) => (s.sensitive ? includePrivate : s.shareable))
    .map((s) => {
      if (s.kind === "summary" && !includePrivate) {
        return { ...s, data: { ...s.data, rows: s.data.rows.filter((r) => !r.sensitive) } } as SlideSpec;
      }
      return s;
    });
  // The summary alt text is rebuilt from the rows that remain.
  const cleaned = slides.map((s) =>
    s.kind === "summary" ? ({ ...s, alt: s.data.rows.filter((r) => includePrivate || !r.sensitive).map((r) => `${r.label}: ${r.value}`).join(". ") } as SlideSpec) : s,
  );
  return {
    version: 1,
    publication: {
      name: report.publication.name,
      baseUrl: report.publication.baseUrl,
      logoUrl: report.publication.logoUrl,
      authorName: report.publication.authorName,
      brandColor: report.publication.brandColor,
    },
    periodLabel: periodLabelOf(report),
    generatedAt: report.generatedAt,
    slides: cleaned,
  };
}

export function periodLabelOf(report: Pick<FullReport, "slides" | "periodId">): string {
  const intro = report.slides.find((s) => s.kind === "intro");
  if (intro && intro.kind === "intro") return intro.data.soFar ? `${intro.data.periodLabel} so far` : intro.data.periodLabel;
  return report.periodId;
}

export function newShareSlug(publicationName: string, periodId: string): string {
  const base = publicationName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  const rand = randomBytes(8).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8).padEnd(8, "0");
  return `${base || "wrapped"}-${periodId.toLowerCase()}-${rand}`;
}
