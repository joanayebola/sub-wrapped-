import { describe, expect, it } from "vitest";
import { classifyArchetype } from "@/lib/analytics/archetype";
import { generateInsights } from "@/lib/analytics/insights";
import { computeMetrics, dedupePosts, longestRun } from "@/lib/analytics/metrics";
import { metricValue, type PostRef } from "@/lib/analytics/types";
import { parsePeriodId } from "@/lib/config/period";
import { buildReport } from "@/lib/report/build";
import type { NormalizedPost } from "@/lib/substack/types";
import { makePost, simonPosts } from "../helpers/fixtures";

const pub = { name: "Test Letter", createdAt: "2020-03-10T00:00:00Z", firstPostDate: "2020-03-10T00:00:00Z" };
const run = (posts: NormalizedPost[], o: { period?: string; tz?: string; now?: string; complete?: boolean; skipped?: number } = {}) =>
  computeMetrics({
    posts,
    publication: pub,
    period: parsePeriodId(o.period ?? "2026"),
    timeZone: o.tz ?? "UTC",
    now: new Date(o.now ?? "2027-01-10T00:00:00Z"),
    archiveComplete: o.complete ?? true,
    skippedItems: o.skipped ?? 0,
  });

describe("dedupe and period filtering", () => {
  it("keeps one copy of a post seen on two pages", () => {
    const a = makePost({ externalId: "1", reactionCount: 1 });
    const b = { ...a, reactionCount: 9 };
    const out = dedupePosts([a, makePost({ externalId: "2" }), b]);
    expect(out).toHaveLength(2);
    expect(out.find((p) => p.externalId === "1")!.reactionCount).toBe(9);
  });

  it("assigns posts to the period by the chosen timezone, not UTC", () => {
    // 05:00 UTC on 1 Jan 2027 is still 31 Dec 2026 in Los Angeles.
    const edge = makePost({ publishedAt: "2027-01-01T05:00:00.000Z" });
    // Zero is a real count here (the archive was read and nothing fell in the period).
    expect(metricValue(run([edge], { tz: "UTC" }).metrics, "posts.total")).toBe(0);
    expect(metricValue(run([edge], { tz: "America/Los_Angeles" }).metrics, "posts.total")).toBe(1);
  });

  it("supports quarters and months", () => {
    const posts = [makePost({ publishedAt: "2026-02-10T12:00:00Z" }), makePost({ publishedAt: "2026-04-10T12:00:00Z" }), makePost({ publishedAt: "2026-04-20T12:00:00Z" })];
    expect(metricValue(run(posts, { period: "2026-Q2" }).metrics, "posts.total")).toBe(2);
    expect(metricValue(run(posts, { period: "2026-02" }).metrics, "posts.total")).toBe(1);
    expect(metricValue<number[]>(run(posts, { period: "2026-Q2" }).metrics, "posts.by_month")).toEqual([2, 0, 0]);
  });

  it("excludes discussion threads from post counts", () => {
    const m = run([makePost(), makePost({ type: "thread" })]).metrics;
    expect(metricValue(m, "posts.total")).toBe(1);
  });
});

describe("streaks", () => {
  it("finds the longest run", () => {
    expect(longestRun([1, 2, 3, 7, 8, 10, 11, 12, 13])).toEqual({ length: 4, start: 10, end: 13 });
    expect(longestRun([])).toEqual({ length: 0, start: null, end: null });
  });
  it("counts consecutive Monday-to-Sunday weeks", () => {
    // Mondays of 5 consecutive weeks, then a gap, then 2 more.
    const dates = ["2026-03-02", "2026-03-11", "2026-03-20", "2026-03-22", "2026-03-23", "2026-04-02", "2026-04-20", "2026-04-27"];
    const m = run(dates.map((d) => makePost({ publishedAt: `${d}T12:00:00Z` }))).metrics;
    expect(metricValue<{ length: number }>(m, "streak.weeks")!.length).toBe(5);
  });
});

describe("word counting", () => {
  it("sums Substack's counts for written posts only", () => {
    const m = run([makePost({ wordcount: 1000 }), makePost({ wordcount: 3000, audience: "paid" }), makePost({ type: "podcast", wordcount: 9000, podcastDurationSec: 1800 })]).metrics;
    expect(metricValue(m, "words.total")).toBe(4000);
    expect(metricValue(m, "words.gated_share")).toBe(0.75);
    expect(metricValue(m, "audio.minutes")).toBe(30);
    expect(m["words.reading_minutes"].provenance.exactness).toBe("estimated");
  });

  it("marks word totals partial when some posts lack a count, and never fills zeros", () => {
    const m = run([makePost({ wordcount: 1000 }), makePost({ wordcount: null })]).metrics;
    expect(m["words.total"]).toMatchObject({ status: "partial", value: 1000 });
    expect(m["words.total"].provenance.note).toMatch(/1 written post had no word count/);
  });

  it("reports unavailable, not zero, when nothing has a count", () => {
    const m = run([makePost({ wordcount: null, reactionCount: null, commentCount: null, restackCount: null })]).metrics;
    for (const id of ["words.total", "engagement.likes", "engagement.comments", "audio.minutes"]) {
      expect(m[id].status).toBe("unavailable");
      expect(m[id].value).toBeNull();
    }
  });
});

describe("partial archives", () => {
  it("marks every archive metric partial when the archive was not fully read", () => {
    const m = run([makePost()], { complete: false }).metrics;
    expect(m["posts.total"].status).toBe("partial");
    expect(m["posts.total"].provenance.datasetComplete).toBe(false);
  });
  it("marks metrics partial when archive items were skipped", () => {
    expect(run([makePost()], { skipped: 2 }).metrics["posts.total"].status).toBe("partial");
  });
});

describe("multiple authors and engagement", () => {
  it("counts bylines per contributor", () => {
    const ada = { id: "1", name: "Ada", handle: "ada" };
    const bo = { id: "2", name: "Bo", handle: null };
    const m = run([makePost({ bylines: [ada] }), makePost({ bylines: [ada, bo] }), makePost({ bylines: [bo] }), makePost({ bylines: [ada] })]).metrics;
    expect(metricValue(m, "contributors.count")).toBe(2);
    expect(metricValue<Array<{ name: string; posts: number }>>(m, "contributors.top")![0]).toEqual({ name: "Ada", posts: 3 });
  });
  it("picks the most liked post deterministically", () => {
    const m = run([makePost({ title: "A", reactionCount: 5 }), makePost({ title: "B", reactionCount: 50 }), makePost({ title: "C", reactionCount: 50, publishedAt: "2026-09-01T00:00:00Z" })]).metrics;
    expect(metricValue<PostRef>(m, "engagement.most_liked")!.title).toBe("B");
  });
});

describe("mid-period reports", () => {
  it("knows the period is not over and keeps 'so far' framing", () => {
    const r = run([makePost({ publishedAt: "2026-03-01T10:00:00Z" })], { now: "2026-06-15T00:00:00Z" });
    expect(r.periodComplete).toBe(false);
    const insights = generateInsights(r.metrics, parsePeriodId("2026"), { periodComplete: false, timeZone: "UTC" });
    expect(insights.every((i) => !/in 2026\b(?! so far)/.test(i.text) || /so far/.test(i.text))).toBe(true);
  });
});

describe("real archive (Simon Willison, captured December 2026)", () => {
  const r = buildReport({
    posts: simonPosts(),
    publication: { name: "Simon Willison's Newsletter", createdAt: null, firstPostDate: null, authorName: "Simon Willison", logoUrl: null, brandColor: null },
    period: parsePeriodId("2026"),
    timeZone: "Europe/London",
    now: new Date("2026-12-14T12:00:00Z"),
    archiveComplete: true,
    skippedItems: 0,
  });
  it("computes the headline numbers", () => {
    expect(r.postsInPeriod).toBe(50);
    expect(metricValue(r.metrics, "words.total")).toBe(269128);
    expect(metricValue<{ label: string }>(r.metrics, "posts.top_weekday")!.label).toBe("Friday");
  });
  it("never reports a statistic it has no data for", () => {
    for (const m of Object.values(r.metrics)) if (m.status === "unavailable") expect(m.value).toBeNull();
    expect(r.metrics["publication.anniversary"].status).toBe("unavailable");
  });
  it("gives every metric provenance", () => {
    for (const m of Object.values(r.metrics)) {
      expect(m.provenance.method.length).toBeGreaterThan(10);
      expect(m.provenance.periodId).toBe("2026");
    }
  });
  it("classifies with transparent reasons", () => {
    expect(r.archetype?.id).toBe("deep-diver");
    expect(r.archetype?.because.length).toBeGreaterThan(0);
  });
});

describe("archetypes", () => {
  it("needs at least five posts", () => {
    const m = run([makePost(), makePost()]).metrics;
    expect(classifyArchetype(m, { elapsedWeeks: 52 })).toBeNull();
  });
  it("calls a three-a-week writer prolific", () => {
    const posts = Array.from({ length: 160 }, (_, i) => makePost({ publishedAt: new Date(Date.UTC(2026, 0, 1) + i * 2.2 * 86400000).toISOString(), wordcount: 600 }));
    expect(classifyArchetype(run(posts).metrics, { elapsedWeeks: 52 })?.id).toBe("prolific-publisher");
  });
  it("calls an audio-first publication a broadcaster", () => {
    const posts = Array.from({ length: 10 }, (_, i) => makePost({ type: "podcast", podcastDurationSec: 3000, publishedAt: `2026-0${(i % 9) + 1}-10T12:00:00Z` }));
    expect(classifyArchetype(run(posts).metrics, { elapsedWeeks: 52 })?.id).toBe("broadcaster");
  });
});

describe("empty publications", () => {
  it("builds an empty report without slides", () => {
    const r = buildReport({ posts: [], publication: { ...pub, authorName: null, logoUrl: null, brandColor: null }, period: parsePeriodId("2026"), timeZone: "UTC", now: new Date("2026-12-01T00:00:00Z"), archiveComplete: true, skippedItems: 0 });
    expect(r.status).toBe("empty");
    expect(r.slides).toEqual([]);
  });
});
