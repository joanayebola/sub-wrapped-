import { describe, expect, it } from "vitest";
import { clampText, fitFontSize } from "@/components/slides/formats";
import { parsePeriodId, periodProgress, PeriodIdSchema, selectableYears } from "@/lib/config/period";
import { contrastRatio } from "@/lib/design/contrast";
import { brandTheme, textContrast, THEMES } from "@/lib/design/themes";
import { buildReport } from "@/lib/report/build";
import { makePost, simonPosts } from "../helpers/fixtures";

describe("slide themes", () => {
  it.each(Object.entries(THEMES))("%s passes WCAG AA for text and cards", (_, t) => {
    expect(textContrast(t)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.cardFg, t.card)).toBeGreaterThanOrEqual(4.5);
  });
  it("uses a publication's brand colour only when text on it stays readable", () => {
    expect(brandTheme("#45d800")).not.toBeNull();
    for (const hex of ["#45d800", "#ff6719", "#1a1a1a", "#ffffff"]) {
      const t = brandTheme(hex);
      if (t) expect(textContrast(t)).toBeGreaterThanOrEqual(4.5);
    }
    expect(brandTheme("not-a-colour")).toBeNull();
  });
});

describe("reporting periods", () => {
  it("parses years, quarters and months", () => {
    expect(parsePeriodId("2027")).toMatchObject({ kind: "year", months: 12, startMonth: 1 });
    expect(parsePeriodId("2027-Q3")).toMatchObject({ kind: "quarter", months: 3, startMonth: 7 });
    expect(parsePeriodId("2031-02")).toMatchObject({ kind: "month", months: 1, startMonth: 2 });
  });
  it("rejects malformed ids", () => {
    for (const bad of ["26", "2026-Q5", "2026-13", "2026-1", "2026 "]) expect(PeriodIdSchema.safeParse(bad).success).toBe(false);
  });
  it("is not tied to a particular year", () => {
    expect(selectableYears(new Date("2029-03-01T00:00:00Z"), 2024)).toEqual(["2029", "2028", "2027", "2026", "2025", "2024"]);
    const p = periodProgress(parsePeriodId("2029"), new Date("2029-07-02T12:00:00Z"), "UTC");
    expect(p.complete).toBe(false);
    expect(periodProgress(parsePeriodId("2028"), new Date("2029-07-02T12:00:00Z"), "UTC").complete).toBe(true);
  });
});

describe("text fitting for exports", () => {
  it("shrinks long text to fit and never below the minimum", () => {
    const short = fitFontSize("Hi", { base: 100, min: 40, width: 900, maxLines: 2 });
    const long = fitFontSize("A very long publication name that goes on and on and on and on", { base: 100, min: 40, width: 900, maxLines: 2 });
    expect(short).toBe(100);
    expect(long).toBeLessThan(100);
    expect(long).toBeGreaterThanOrEqual(40);
  });
  it("clamps at a word boundary with an ellipsis", () => {
    const c = clampText("one two three four five six", 14);
    expect(c.length).toBeLessThanOrEqual(15);
    expect(c.endsWith("…")).toBe(true);
  });
});

describe("slide eligibility", () => {
  const base = { publication: { name: "T", createdAt: null, firstPostDate: null, authorName: null, logoUrl: null, brandColor: null }, timeZone: "UTC", now: new Date("2027-01-05T00:00:00Z"), archiveComplete: true, skippedItems: 0 };
  it("builds the full story from a real archive, ending on the summary", () => {
    const r = buildReport({ ...base, posts: simonPosts(), period: parsePeriodId("2026"), timeZone: "Europe/London", now: new Date("2026-12-14T12:00:00Z") });
    const kinds = r.slides.map((s) => s.kind);
    expect(kinds[0]).toBe("intro");
    expect(kinds.at(-1)).toBe("summary");
    expect(new Set(kinds).size).toBe(kinds.length);
    for (let i = 1; i < r.slides.length; i++) expect(r.slides[i].theme).not.toBe(r.slides[i - 1].theme);
    for (const s of r.slides) expect(s.alt.length).toBeGreaterThan(10);
  });
  it("skips slides the data can't support", () => {
    const posts = [makePost({ reactionCount: null, commentCount: null, wordcount: null, publishedAt: "2026-05-05T10:00:00Z" })];
    const kinds = buildReport({ ...base, posts, period: parsePeriodId("2026") }).slides.map((s) => s.kind);
    expect(kinds).not.toContain("standout");
    expect(kinds).not.toContain("words");
    expect(kinds).not.toContain("longest");
    expect(kinds).not.toContain("personality");
    expect(kinds).not.toContain("audio");
    expect(kinds).toContain("intro");
  });
  it("never marks public-data slides as private", () => {
    const r = buildReport({ ...base, posts: simonPosts(), period: parsePeriodId("2026") });
    expect(r.slides.filter((s) => s.sensitive)).toEqual([]);
  });
});
