import { parsePeriodId } from "@/lib/config/period";
import { buildReport } from "@/lib/report/build";
import type { SlideSpec } from "@/lib/story/types";
import type { NormalizedPost } from "@/lib/substack/types";

/**
 * Illustration for the landing page only. A fictional publication with
 * generated posts, run through the real engine so the preview shows exactly
 * what the product draws. It is labelled as an illustration wherever shown
 * and is never used for a real report.
 */
export const SAMPLE_PUBLICATION = "The Allotment Letter";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const TITLES = [
  "What the frost taught me about patience",
  "A short history of the runner bean",
  "Compost, again",
  "The shed is a state of mind",
  "Notes from the seed swap",
  "Why I stopped fighting the slugs",
  "Rhubarb season, a field guide",
  "The plot next door",
  "Saving seed from tomatoes",
  "On the virtue of weeds",
];
const TAGS = [["growing"], ["growing", "history"], ["soil"], ["community"], ["community"], ["pests"], ["growing"], ["community"], ["seeds"], ["soil"]];

export function samplePosts(year: number): NormalizedPost[] {
  const r = rng(year);
  const posts: NormalizedPost[] = [];
  let id = 1;
  for (let week = 0; week < 52; week++) {
    if (r() < 0.12) continue;
    const day = new Date(Date.UTC(year, 0, 3 + week * 7, 7, 30));
    if (day.getUTCFullYear() !== year) continue;
    const t = id % TITLES.length;
    const words = Math.round(900 + r() * 1800 + (id % 9 === 0 ? 3500 : 0));
    posts.push({
      externalId: String(id),
      slug: `post-${id}`,
      url: `https://example.com/p/post-${id}`,
      title: TITLES[t],
      subtitle: null,
      publishedAt: day.toISOString(),
      type: "newsletter",
      audience: id % 4 === 0 ? "paid" : "everyone",
      wordcount: words,
      reactionCount: Math.round(20 + r() * 60 + (id % 9 === 0 ? 90 : 0)),
      commentCount: Math.round(r() * 14),
      restackCount: Math.round(r() * 6),
      podcastDurationSec: null,
      bylines: [{ id: "1", name: "Sam Example", handle: null }],
      tags: TAGS[t],
      section: null,
    });
    id++;
  }
  return posts;
}

export function sampleSlides(): SlideSpec[] {
  const year = 2025;
  const report = buildReport({
    posts: samplePosts(year),
    publication: { name: SAMPLE_PUBLICATION, createdAt: "2021-04-01T00:00:00Z", firstPostDate: "2021-04-01T00:00:00Z", authorName: "Sam Example", logoUrl: null, brandColor: null },
    period: parsePeriodId(String(year)),
    timeZone: "Europe/London",
    now: new Date(Date.UTC(year + 1, 0, 15)),
    archiveComplete: true,
    skippedItems: 0,
  });
  return report.slides;
}
