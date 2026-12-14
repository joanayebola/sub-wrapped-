import { describe, expect, it } from "vitest";
import { computePrivateMetrics } from "@/lib/analytics/private-metrics";
import { metricValue } from "@/lib/analytics/types";
import { parsePeriodId } from "@/lib/config/period";
import type { FullReport } from "@/lib/db/repo";
import { ImportError, neutraliseCell, parseSubscriberCsv } from "@/lib/imports/subscriber-csv";
import { buildReport, publicOnly, rebuildFromMetrics } from "@/lib/report/build";
import { buildPublicPayload, defaultShareableSlides, newShareSlug } from "@/lib/share/public-payload";
import { simonPosts } from "../helpers/fixtures";

const NOW = new Date("2026-12-14T12:00:00Z");
const csv = (rows: string[][]) => rows.map((r) => r.join(",")).join("\n");
const HEADER = ["email", "active_subscription", "expiry", "plan", "email_disabled", "created_at"];

function sample() {
  const rows: string[][] = [HEADER];
  // 12 subscribers before 2026, 30 during 2026 (10 in March), 3 paid.
  for (let i = 0; i < 12; i++) rows.push([`old${i}@example.com`, "false", "", "free", "false", "2025-06-01T10:00:00.000Z"]);
  for (let i = 0; i < 30; i++) rows.push([`new${i}@example.com`, i < 3 ? "true" : "false", "", i < 3 ? "paid" : "free", "false", `2026-${i < 10 ? "03" : "07"}-15T10:00:00.000Z`]);
  rows.push(["NEW0@example.com", "false", "", "free", "false", "2026-03-15T10:00:00.000Z"]); // duplicate, different case
  rows.push(["gone@deletion-request.substack.com", "false", "", "free", "false", "2026-03-01T00:00:00Z"]);
  rows.push(["not-an-email", "false", "", "free", "false", "2026-03-01T00:00:00Z"]);
  return csv(rows);
}

describe("subscriber CSV import", () => {
  const result = parseSubscriberCsv(sample(), { timeZone: "UTC", now: NOW });

  it("aggregates and de-duplicates", () => {
    expect(result.aggregates.total).toBe(42);
    expect(result.aggregates.paidActive).toBe(3);
    expect(result.duplicateRows).toBe(1);
    expect(result.skippedRows).toBe(2);
    expect(result.aggregates.joinedByMonth).toEqual({ "2025-06": 12, "2026-03": 10, "2026-07": 20 });
  });

  it("keeps no e-mail address anywhere in the result", () => {
    const serialised = JSON.stringify(result);
    expect(serialised).not.toMatch(/@/);
    expect(serialised).not.toMatch(/example\.com/);
  });

  it("buckets sign-up months in the report's timezone", () => {
    const r = parseSubscriberCsv(csv([HEADER, ["a@x.io", "false", "", "free", "false", "2026-04-01T03:00:00Z"]]), { timeZone: "America/New_York", now: NOW });
    expect(r.aggregates.joinedByMonth).toEqual({ "2026-03": 1 });
  });

  it.each([
    ["", "empty"],
    ["post_id,post_date,title\n1,2026-01-01,Hi", "wrong_file"],
    ["name,joined\nAda,2026-01-01", "missing_columns"],
    ["PK\u0003\u0004binary", "not_csv"],
    ["email,created_at\n,\n", "no_rows"],
  ])("rejects bad input %#", (content, code) => {
    expect(() => parseSubscriberCsv(content, { timeZone: "UTC", now: NOW })).toThrowError(expect.objectContaining({ code }) as unknown as ImportError);
  });

  it("neutralises spreadsheet formulas in anything echoed back", () => {
    expect(neutraliseCell("=HYPERLINK(\"http://x\")")).toBe("'=HYPERLINK(\"http://x\")");
    expect(neutraliseCell("+1")).toBe("'+1");
    expect(neutraliseCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(neutraliseCell("email")).toBe("email");
    const r = parseSubscriberCsv(csv([[...HEADER, "=cmd|' /C calc'!A0"], ["a@x.io", "false", "", "free", "false", "2026-01-02", "x"]]), { timeZone: "UTC", now: NOW });
    expect(r.columns.some((c) => c.startsWith("="))).toBe(false);
  });
});

describe("private metrics", () => {
  const agg = parseSubscriberCsv(sample(), { timeZone: "UTC", now: NOW }).aggregates;
  const m = computePrivateMetrics(agg, parsePeriodId("2026"));
  it("computes growth from real sign-up dates", () => {
    expect(metricValue(m, "subscribers.joined_in_period")).toBe(30);
    expect(metricValue<{ month: string; count: number }>(m, "subscribers.best_month")).toMatchObject({ month: "July", count: 20 });
    expect(metricValue(m, "subscribers.growth_pct")).toBeCloseTo(30 / 12, 5);
    expect(m["subscribers.growth_pct"].provenance.exactness).toBe("estimated");
  });
  it("marks every subscriber metric private and not shareable", () => {
    for (const metric of Object.values(m)) {
      expect(metric.provenance.sensitive).toBe(true);
      expect(metric.provenance.shareable).toBe(false);
      expect(metric.provenance.source).toBe("subscriber_import");
    }
  });
  it("won't compute growth from a tiny base", () => {
    const small = computePrivateMetrics({ ...agg, joinedByMonth: { "2025-01": 3, "2026-05": 9 } }, parsePeriodId("2026"));
    expect(small["subscribers.growth_pct"].status).toBe("unavailable");
  });
});

describe("public sharing never leaks private analytics", () => {
  const pubInfo = { name: "Simon Willison's Newsletter", createdAt: null, firstPostDate: null, authorName: "Simon Willison", logoUrl: null, brandColor: null };
  const base = buildReport({ posts: simonPosts(), publication: pubInfo, period: parsePeriodId("2026"), timeZone: "Europe/London", now: NOW, archiveComplete: true, skippedItems: 0 });
  const agg = parseSubscriberCsv(sample(), { timeZone: "Europe/London", now: NOW }).aggregates;
  const rebuilt = rebuildFromMetrics(publicOnly(base.metrics), agg, {
    period: parsePeriodId("2026"),
    timeZone: "Europe/London",
    publication: pubInfo,
    periodComplete: base.periodComplete,
    dataThroughDay: base.dataThroughDay,
    elapsedDays: 348,
  });
  const report = { ...base, ...rebuilt, publication: { ...pubInfo, baseUrl: "https://simonw.substack.com", hostname: "simonw.substack.com", tagline: null }, periodId: "2026", generatedAt: NOW.toISOString() } as unknown as FullReport;

  it("adds a private audience slide after an import", () => {
    const audience = report.slides.find((s) => s.kind === "audience");
    expect(audience?.sensitive).toBe(true);
    expect(report.slides.find((s) => s.kind === "summary")!.data).toMatchObject({ rows: expect.arrayContaining([expect.objectContaining({ sensitive: true })]) });
  });

  it("excludes private slides and summary rows by default, even if selected", () => {
    const payload = buildPublicPayload(report, report.slides.map((s) => s.id), false);
    expect(payload.slides.some((s) => s.sensitive)).toBe(false);
    const summary = payload.slides.find((s) => s.kind === "summary");
    expect(summary && summary.kind === "summary" && summary.data.rows.some((r) => r.sensitive)).toBe(false);
    const json = JSON.stringify(payload);
    expect(json).not.toMatch(/subscriber/i);
    expect(json).not.toContain('"metrics"');
    expect(json).not.toContain("joinedByMonth");
    expect(defaultShareableSlides(report.slides).every((s) => !s.sensitive)).toBe(true);
  });

  it("includes private slides only when the owner opts in", () => {
    const payload = buildPublicPayload(report, report.slides.map((s) => s.id), true);
    expect(payload.slides.some((s) => s.kind === "audience")).toBe(true);
  });

  it("makes unguessable, well-formed slugs", () => {
    const a = newShareSlug("Simon Willison's Newsletter", "2026");
    expect(a).toMatch(/^simon-willison-s-newsletter-2026-[a-z0-9]{8}$/);
    expect(newShareSlug("Ünïcödé ✨", "2026-Q1")).toMatch(/^[a-z0-9-]{6,80}$/);
    expect(a).not.toBe(newShareSlug("Simon Willison's Newsletter", "2026"));
  });
});
