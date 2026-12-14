import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parsePeriodId } from "@/lib/config/period";
import type { Sql } from "@/lib/db/client";
import * as repo from "@/lib/db/repo";
import { parseSubscriberCsv } from "@/lib/imports/subscriber-csv";
import { advanceJob } from "@/lib/jobs/engine";
import { buildPublicPayload, newShareSlug } from "@/lib/share/public-payload";
import { startTestDb } from "../helpers/db";
import { FixtureAdapter, SIMON_PUB } from "../helpers/fake-adapter";

let db: Awaited<ReturnType<typeof startTestDb>>;
let sql: Sql;
const now = () => new Date("2026-12-14T20:00:00Z");
const period = parsePeriodId("2026");

beforeAll(async () => {
  db = await startTestDb();
  sql = db.sql;
});
afterAll(async () => {
  await db?.stop();
});

async function makeReport(ownerKey: string) {
  const ownerId = await repo.ensureOwner(ownerKey, sql);
  const pub = await repo.upsertPublication(SIMON_PUB, sql);
  await repo.ensurePeriod(period, sql);
  const { job } = await repo.createOrGetActiveJob({ ownerId, publicationId: pub.id, periodId: period.id, timezone: "Europe/London", engineVersion: "test", referrerSlug: null }, sql);
  const adapter = new FixtureAdapter();
  let last;
  for (let i = 0; i < 10; i++) {
    last = await advanceJob(job.id, { adapter, sql, now, pageDelayMs: 0 });
    if (last.outcome === "finished") break;
  }
  const report = await repo.getFullReport(last!.job!.reportId!, sql);
  return { ownerId, report: report! };
}

const CSV = ["email,active_subscription,created_at", "a@x.io,true,2025-05-01", ...Array.from({ length: 15 }, (_, i) => `u${i}@x.io,false,2026-0${(i % 9) + 1}-02`)].join("\n");

describe("reports, imports and share links", () => {
  it("keeps owners apart", async () => {
    const { report } = await makeReport("1".repeat(64));
    const other = await repo.ensureOwner("2".repeat(64), sql);
    expect(await repo.deleteReport(report.id, other, sql)).toBe(false);
    expect(await repo.getReportRow(report.id, sql)).not.toBeNull();
  });

  it("stores only aggregates for an import, replaces on re-upload and deletes on request", async () => {
    const { report, ownerId } = await makeReport("3".repeat(64));
    const parsed = parseSubscriberCsv(CSV, { timeZone: "Europe/London", now: now() });
    await repo.saveImport({ reportId: report.id, ownerId, fileSha256: parsed.fileSha256, rowCount: parsed.rowCount, aggregates: parsed.aggregates }, sql);
    await repo.saveImport({ reportId: report.id, ownerId, fileSha256: parsed.fileSha256, rowCount: parsed.rowCount, aggregates: { ...parsed.aggregates, total: 99 } }, sql);
    const rows = await sql`select aggregates::text as a from analytics_imports where report_id = ${report.id}`;
    expect(rows).toHaveLength(1);
    expect(rows[0].a).not.toContain("@");
    expect((await repo.getImport(report.id, sql))!.total).toBe(99);
    await repo.deleteImport(report.id, ownerId, sql);
    expect(await repo.getImport(report.id, sql)).toBeNull();
  });

  it("serves a share link until it is revoked, then wipes its copy", async () => {
    const { report, ownerId } = await makeReport("4".repeat(64));
    const payload = buildPublicPayload(report, report.slides.map((s) => s.id), false);
    const link = await repo.createShareLink({ reportId: report.id, ownerId, slug: newShareSlug("Simon", "2026"), slideIds: payload.slides.map((s) => s.id), includePrivate: false, payload }, sql);
    expect((await repo.getActiveShareLink(link.slug, sql))?.publicPayload.slides.length).toBe(payload.slides.length);

    const stranger = await repo.ensureOwner("5".repeat(64), sql);
    expect(await repo.revokeShareLink(link.id, stranger, sql)).toBe(false);
    expect(await repo.revokeShareLink(link.id, ownerId, sql)).toBe(true);
    expect(await repo.getActiveShareLink(link.slug, sql)).toBeNull();
    const [row] = await sql`select public_payload::text as p from share_links where id = ${link.id}`;
    expect(row.p).toBe("{}");
  });

  it("deleting a report removes its imports and share links", async () => {
    const { report, ownerId } = await makeReport("6".repeat(64));
    const parsed = parseSubscriberCsv(CSV, { timeZone: "UTC", now: now() });
    await repo.saveImport({ reportId: report.id, ownerId, fileSha256: parsed.fileSha256, rowCount: parsed.rowCount, aggregates: parsed.aggregates }, sql);
    const payload = buildPublicPayload(report, [report.slides[0].id], false);
    const link = await repo.createShareLink({ reportId: report.id, ownerId, slug: newShareSlug("Simon", "2026"), slideIds: [report.slides[0].id], includePrivate: false, payload }, sql);
    expect(await repo.deleteReport(report.id, ownerId, sql)).toBe(true);
    expect(await repo.getActiveShareLink(link.slug, sql)).toBeNull();
    expect(await sql`select 1 from analytics_imports where report_id = ${report.id}`).toHaveLength(0);
  });

  it("counts requests per fixed window for rate limiting", async () => {
    const key = `test:${Math.random()}`;
    expect(await repo.hitRateLimit(key, 60, sql)).toBe(1);
    expect(await repo.hitRateLimit(key, 60, sql)).toBe(2);
    expect(await repo.hitRateLimit(key, 60, sql)).toBe(3);
  });

  it("rejects product events outside the allowed list at the database level", async () => {
    await expect(sql`insert into product_events (name, props) values ('made_up_event', '{}'::jsonb)`).rejects.toThrow();
  });
});
