import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parsePeriodId } from "@/lib/config/period";
import * as repo from "@/lib/db/repo";
import { advanceJob } from "@/lib/jobs/engine";
import { ArchiveError } from "@/lib/substack/types";
import { startTestDb } from "../helpers/db";
import { FixtureAdapter, SIMON_PUB } from "../helpers/fake-adapter";
import type { Sql } from "@/lib/db/client";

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

async function newJob(ownerKey = "a".repeat(64), timezone = "Europe/London") {
  const ownerId = await repo.ensureOwner(ownerKey, sql);
  const pub = await repo.upsertPublication(SIMON_PUB, sql);
  await repo.ensurePeriod(period, sql);
  const { job, created } = await repo.createOrGetActiveJob({ ownerId, publicationId: pub.id, periodId: period.id, timezone, engineVersion: "test", referrerSlug: null }, sql);
  return { job, created, ownerId, pub };
}

async function runToEnd(jobId: string, adapter: FixtureAdapter, maxTicks = 20) {
  let last;
  for (let i = 0; i < maxTicks; i++) {
    last = await advanceJob(jobId, { adapter, sql, now, maxPagesPerTick: 1, retryHoldSeconds: 0, pageDelayMs: 0 });
    if (last.outcome === "finished") return last;
  }
  return last!;
}

beforeEach(async () => {
  await sql`delete from generation_jobs`;
  await sql`delete from wrapped_reports`;
  await sql`update publications set archive_synced_at = null, archive_synced_floor = null, archive_reached_start = false`;
});

describe("generation jobs", () => {
  it("walks the archive page by page across ticks and produces a complete report", async () => {
    const { job } = await newJob();
    const adapter = new FixtureAdapter();
    const first = await advanceJob(job.id, { adapter, sql, now, maxPagesPerTick: 1 });
    expect(first.outcome).toBe("advanced");
    expect(first.job?.pagesFetched).toBe(1);
    expect(first.job?.archiveCursor).toBeTruthy();
    expect(first.job?.leaseOwner).toBeNull();

    const end = await runToEnd(job.id, adapter);
    expect(end.job?.status).toBe("complete");
    expect(end.job?.archiveComplete).toBe(true);
    // Page 3 starts in 2025, so the walk stops there.
    expect(end.job?.pagesFetched).toBe(3);
    expect(end.job?.postsInPeriod).toBe(50);

    const report = await repo.getFullReport(end.job!.reportId!, sql);
    expect(report?.status).toBe("ready");
    expect(report?.metrics["posts.total"].value).toBe(50);
    expect(report?.metrics["posts.total"].provenance.datasetComplete).toBe(true);
    expect(report?.slides[0].kind).toBe("intro");
    expect(report?.slides.at(-1)?.kind).toBe("summary");

    const records = await sql`select count(*)::int as n from data_source_records where job_id = ${job.id} and status = 'ok'`;
    expect(records[0].n).toBe(3);
  });

  it("is idempotent: the same request returns the active job", async () => {
    const a = await newJob();
    const b = await newJob();
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.job.id).toBe(a.job.id);
  });

  it("lets only one worker hold the lease and fences stale writers", async () => {
    const { job } = await newJob();
    const claimed = await repo.claimJob(job.id, "worker-a", 45, sql);
    expect(claimed).not.toBeNull();
    const second = await advanceJob(job.id, { adapter: new FixtureAdapter(), sql, now, leaseOwner: "worker-b" });
    expect(second.outcome).toBe("busy");
    expect(await repo.updateJob(job.id, "worker-b", { pagesFetched: 99 }, sql)).toBe(false);
    expect((await repo.getJob(job.id, sql))?.pagesFetched).toBe(0);
  });

  it("recovers after a worker dies mid-job (expired lease)", async () => {
    const { job } = await newJob();
    await repo.claimJob(job.id, "dead-worker", 45, sql);
    await sql`update generation_jobs set lease_expires_at = now() - interval '1 second' where id = ${job.id}`;
    expect(await repo.listResumableJobs(10, sql)).toContain(job.id);
    const end = await runToEnd(job.id, new FixtureAdapter());
    expect(end.job?.status).toBe("complete");
  });

  it("retries transient archive failures and still completes", async () => {
    const { job } = await newJob();
    const adapter = new FixtureAdapter({ failOn: (call) => (call === 2 ? new ArchiveError("timeout", true) : null) });
    const end = await runToEnd(job.id, adapter);
    expect(end.job?.status).toBe("complete");
    expect(adapter.calls).toBe(4);
    const errors = await sql`select count(*)::int as n from data_source_records where job_id = ${job.id} and status = 'error'`;
    expect(errors[0].n).toBe(1);
  });

  it("backs off after a transient failure instead of retrying at once", async () => {
    const { job } = await newJob();
    const adapter = new FixtureAdapter({ failOn: (call) => (call === 1 ? new ArchiveError("busy", true, "http_429") : null) });
    const first = await advanceJob(job.id, { adapter, sql, now });
    expect(first.job?.lastErrorCode).toBe("archive_retry");
    expect(first.job?.leaseOwner).toBeNull();
    // Held: nobody can claim it during the backoff window.
    expect((await advanceJob(job.id, { adapter, sql, now })).outcome).toBe("busy");
    expect(adapter.calls).toBe(1);
    const [rec] = await sql`select error_code from data_source_records where job_id = ${job.id}`;
    expect(rec.error_code).toBe("http_429");
  });

  it("marks the report partial, never complete, when later pages keep failing", async () => {
    const { job } = await newJob();
    const adapter = new FixtureAdapter({ failOn: (call) => (call >= 2 ? new ArchiveError("down", true) : null) });
    const end = await runToEnd(job.id, adapter);
    expect(end.job?.status).toBe("partial");
    expect(end.job?.archiveComplete).toBe(false);
    const report = await repo.getFullReport(end.job!.reportId!, sql);
    expect(report?.archiveComplete).toBe(false);
    expect(report?.metrics["posts.total"].status).toBe("partial");
    expect(report?.metrics["posts.total"].provenance.datasetComplete).toBe(false);
    expect(report?.slides.find((s) => s.kind === "posts")?.footnote).toMatch(/Part of your archive was unavailable/);
  });

  it("fails clearly when the first page can't be read", async () => {
    const { job } = await newJob();
    const end = await runToEnd(job.id, new FixtureAdapter({ failOn: () => new ArchiveError("forbidden", false) }));
    expect(end.job?.status).toBe("failed");
    expect(end.job?.reportId).toBeNull();
  });

  it("reuses a fresh cached archive instead of re-fetching", async () => {
    const first = await newJob("b".repeat(64));
    await runToEnd(first.job.id, new FixtureAdapter());
    const second = await newJob("c".repeat(64));
    const adapter = new FixtureAdapter();
    const end = await runToEnd(second.job.id, adapter);
    expect(adapter.calls).toBe(0);
    expect(end.job?.usedCache).toBe(true);
    expect(end.job?.status).toBe("complete");
  });

  it("produces an empty report for a period with no posts", async () => {
    const ownerId = await repo.ensureOwner("d".repeat(64), sql);
    const pub = await repo.upsertPublication(SIMON_PUB, sql);
    const p2030 = parsePeriodId("2030");
    await repo.ensurePeriod(p2030, sql);
    const { job } = await repo.createOrGetActiveJob({ ownerId, publicationId: pub.id, periodId: "2030", timezone: "UTC", engineVersion: "t", referrerSlug: null }, sql);
    const end = await runToEnd(job.id, new FixtureAdapter());
    expect(end.job?.status).toBe("empty");
    const report = await repo.getFullReport(end.job!.reportId!, sql);
    expect(report?.slides).toHaveLength(0);
  });

  it("deletes a report with everything derived from it", async () => {
    const { job, ownerId } = await newJob("e".repeat(64));
    const end = await runToEnd(job.id, new FixtureAdapter());
    const reportId = end.job!.reportId!;
    expect(await repo.deleteReport(reportId, "00000000-0000-0000-0000-000000000000", sql)).toBe(false);
    expect(await repo.deleteReport(reportId, ownerId, sql)).toBe(true);
    const left = await sql`select (select count(*) from report_metrics where report_id = ${reportId})::int as m, (select count(*) from report_slides where report_id = ${reportId})::int as s`;
    expect(left[0]).toEqual({ m: 0, s: 0 });
  });
});
