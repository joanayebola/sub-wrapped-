import "server-only";
import { randomUUID } from "node:crypto";
import { parsePeriodId, periodFetchFloor } from "@/lib/config/period";
import type { Sql } from "@/lib/db/client";
import * as repo from "@/lib/db/repo";
import { buildReport, ENGINE_VERSION, REPORT_SCHEMA_VERSION } from "@/lib/report/build";
import type { SourceAdapter } from "@/lib/substack/adapter";
import { ArchiveError } from "@/lib/substack/types";
import { dayToDate } from "@/lib/format";

/** How long a cached archive may be reused before it is fetched again. */
export const ARCHIVE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Lease length; a worker that dies mid-tick is replaced after this. */
export const LEASE_SECONDS = 45;
/** Tick budget, well inside a 60 s serverless limit. */
export const DEFAULT_BUDGET_MS = 8_000;
export const MAX_PAGES_PER_TICK = 15;
/** Ticks with failures in a row before giving up on the rest of the archive. */
export const MAX_CONSECUTIVE_FAILURES = 5;
/** Hard cap on archive pages per job (25 posts each), a guard against runaway loops. */
export const MAX_PAGES_PER_JOB = 400;

export interface EngineDeps {
  adapter: SourceAdapter;
  sql?: Sql;
  now?: () => Date;
  budgetMs?: number;
  maxPagesPerTick?: number;
  leaseOwner?: string;
  /** Pause between archive pages, to stay polite to Substack. Default PAGE_DELAY_MS. */
  pageDelayMs?: number;
  /** Override the retry backoff (tests). */
  retryHoldSeconds?: number;
}

/** Pause between consecutive archive pages within a tick. */
export const PAGE_DELAY_MS = 200;

export type TickOutcome = "advanced" | "busy" | "finished" | "missing";

/**
 * Advances a generation job by one bounded unit of work. Safe to call
 * concurrently and repeatedly: a lease guarantees one worker at a time, every
 * write is fenced by that lease, posts are upserted by source id, and the
 * archive cursor is checkpointed after each page. If a worker dies, the lease
 * lapses and the next call resumes from the last checkpoint.
 */
export async function advanceJob(jobId: string, deps: EngineDeps): Promise<{ outcome: TickOutcome; job: repo.JobRow | null }> {
  const sql = deps.sql;
  const now = deps.now ?? (() => new Date());
  const leaseOwner = deps.leaseOwner ?? randomUUID();
  const budget = deps.budgetMs ?? DEFAULT_BUDGET_MS;
  const maxPages = deps.maxPagesPerTick ?? MAX_PAGES_PER_TICK;
  const started = Date.now();

  const claimed = await repo.claimJob(jobId, leaseOwner, LEASE_SECONDS, sql);
  if (!claimed) {
    const job = await repo.getJob(jobId, sql);
    if (!job) return { outcome: "missing", job: null };
    return { outcome: job.status === "queued" || job.status === "running" ? "busy" : "finished", job };
  }

  let job = claimed;
  const publication = await repo.getPublication(job.publicationId, sql);
  if (!publication) {
    await repo.updateJob(job.id, leaseOwner, { status: "failed", stage: "done", lastErrorCode: "missing_publication", lastError: "Publication record not found.", finished: true, releaseLease: true }, sql);
    return { outcome: "finished", job: await repo.getJob(jobId, sql) };
  }
  const period = parsePeriodId(job.periodId);
  const floor = periodFetchFloor(period);

  try {
    if (job.stage === "fetching_archive") {
      // Reuse a fresh cached archive that covers the period.
      if (job.pagesFetched === 0 && !job.usedCache && publication.archiveSyncedAt) {
        const age = now().getTime() - Date.parse(publication.archiveSyncedAt);
        const covers = publication.archiveReachedStart || (publication.archiveSyncedFloor !== null && Date.parse(publication.archiveSyncedFloor) <= floor.getTime());
        // A negative age only means clock skew between app and database; still fresh.
        if (age < ARCHIVE_CACHE_TTL_MS && covers) {
          await repo.updateJob(job.id, leaseOwner, { usedCache: true, archiveComplete: true, stage: "analyzing" }, sql);
          job = { ...job, usedCache: true, archiveComplete: true, stage: "analyzing" };
        }
      }
    }

    let pagesThisTick = 0;
    while (job.stage === "fetching_archive") {
      if (pagesThisTick >= maxPages || Date.now() - started > budget) {
        await repo.updateJob(job.id, leaseOwner, { releaseLease: true }, sql);
        return { outcome: "advanced", job: await repo.getJob(jobId, sql) };
      }
      if (pagesThisTick > 0) {
        const pause = deps.pageDelayMs ?? PAGE_DELAY_MS;
        if (pause > 0) await new Promise((r) => setTimeout(r, pause));
      }
      const t0 = Date.now();
      let page;
      try {
        page = await deps.adapter.fetchArchivePage(publication.baseUrl, job.archiveCursor);
      } catch (err) {
        const transient = err instanceof ArchiveError ? err.transient : true;
        const failures = job.consecutiveFailures + 1;
        await repo.recordSourceFetch(
          { jobId: job.id, publicationId: publication.id, source: deps.adapter.id, requestPath: "/api/v1/archive", ok: false, itemCount: 0, skippedCount: 0, durationMs: Date.now() - t0, errorCode: err instanceof ArchiveError ? err.reason : "unexpected" },
          sql,
        );
        if (transient && failures < MAX_CONSECUTIVE_FAILURES) {
          // Back off before anyone (client poll, after(), cron) may try again: 5s, 10s, 20s, 40s.
          const holdSeconds = deps.retryHoldSeconds ?? Math.min(60, 5 * 2 ** (failures - 1));
          await repo.updateJob(job.id, leaseOwner, { consecutiveFailures: failures, lastErrorCode: "archive_retry", lastError: "Retrying part of the archive.", releaseLease: true, holdSeconds }, sql);
          return { outcome: "advanced", job: await repo.getJob(jobId, sql) };
        }
        if (job.pagesFetched === 0) {
          await repo.updateJob(
            job.id,
            leaseOwner,
            { status: "failed", stage: "done", lastErrorCode: "archive_unavailable", lastError: err instanceof Error ? err.message : "The archive couldn't be read.", finished: true, releaseLease: true },
            sql,
          );
          return { outcome: "finished", job: await repo.getJob(jobId, sql) };
        }
        // Some pages were read: continue with what we have, clearly marked incomplete.
        await repo.updateJob(job.id, leaseOwner, { stage: "analyzing", archiveComplete: false, consecutiveFailures: failures, lastErrorCode: "archive_partial", lastError: "Part of the archive couldn't be read." }, sql);
        job = { ...job, stage: "analyzing", archiveComplete: false };
        break;
      }

      pagesThisTick++;
      await repo.upsertPosts(publication.id, page.posts, sql);
      await repo.recordSourceFetch(
        { jobId: job.id, publicationId: publication.id, source: deps.adapter.id, requestPath: `/api/v1/archive${job.archiveCursor ? "?cursor" : ""}`, ok: true, itemCount: page.rawCount, skippedCount: page.skipped, durationMs: Date.now() - t0 },
        sql,
      );

      const dates = page.posts.map((p) => p.publishedAt).sort();
      const oldest = dates[0] ?? null;
      const previousOldest = job.oldestSeenAt;
      const pagesFetched = job.pagesFetched + 1;
      // A skipped item that is older than the floor doesn't affect the period.
      const skippedInRange = oldest && Date.parse(oldest) < floor.getTime() ? 0 : page.skipped;

      let done = false;
      let complete = false;
      let reachedStart = false;
      let loop = false;
      if (page.rawCount === 0) {
        done = complete = reachedStart = true;
      } else if (previousOldest && oldest && Date.parse(oldest) >= Date.parse(previousOldest)) {
        // Cursor did not move backwards in time: stop rather than loop.
        done = true;
        loop = true;
      } else if (page.nextCursor && page.nextCursor === job.archiveCursor) {
        done = true;
        loop = true;
      } else if (oldest && Date.parse(oldest) < floor.getTime()) {
        done = complete = true;
      } else if (page.endOfArchive) {
        done = complete = reachedStart = true;
      } else if (!page.nextCursor) {
        done = true; // no cursor and not declared the end: incomplete
      } else if (pagesFetched >= MAX_PAGES_PER_JOB) {
        done = true;
      }

      const patch: repo.JobPatch = {
        pagesFetched,
        postsSeen: job.postsSeen + page.posts.length,
        skippedItems: job.skippedItems + skippedInRange,
        oldestSeenAt: oldest && (!previousOldest || oldest < previousOldest) ? oldest : previousOldest,
        archiveCursor: done ? job.archiveCursor : page.nextCursor,
        consecutiveFailures: 0,
        lastErrorCode: loop ? "archive_loop" : null,
        lastError: loop ? "The archive stopped going further back." : null,
      };
      if (done) {
        patch.stage = "analyzing";
        patch.archiveComplete = complete;
        if (complete) await repo.markArchiveSynced(publication.id, floor.toISOString(), reachedStart, sql);
      }
      const ok = await repo.updateJob(job.id, leaseOwner, patch, sql);
      if (!ok) return { outcome: "busy", job: await repo.getJob(jobId, sql) }; // lease lost
      job = { ...job, ...patch, stage: done ? "analyzing" : job.stage } as repo.JobRow;
    }

    if (job.stage === "analyzing") {
      const posts = await repo.loadPosts(publication.id, floor, sql);
      const built = buildReport({
        posts,
        publication,
        period,
        timeZone: job.timezone,
        now: now(),
        archiveComplete: job.archiveComplete,
        skippedItems: job.skippedItems,
      });
      await repo.ensurePeriod(period, sql);
      const reportId = await repo.createReport(
        {
          ownerId: job.ownerId,
          publicationId: publication.id,
          periodId: period.id,
          jobId: job.id,
          timezone: job.timezone,
          publication: {
            name: publication.name,
            baseUrl: publication.baseUrl,
            hostname: publication.hostname,
            logoUrl: publication.logoUrl,
            authorName: publication.authorName,
            brandColor: publication.brandColor,
            tagline: publication.tagline,
            createdAt: publication.createdAt,
            firstPostDate: publication.firstPostDate,
          },
          content: {
            status: built.status,
            archiveComplete: job.archiveComplete,
            periodComplete: built.periodComplete,
            dataThrough: dayToDate(built.dataThroughDay).toISOString().slice(0, 10),
            postsInPeriod: built.postsInPeriod,
            metrics: built.metrics,
            insights: built.insights,
            slides: built.slides,
            engineVersion: ENGINE_VERSION,
            schemaVersion: REPORT_SCHEMA_VERSION,
          },
        },
        sql,
      );
      const status: repo.JobStatus = built.status === "empty" ? "empty" : job.archiveComplete && job.skippedItems === 0 ? "complete" : "partial";
      await repo.updateJob(job.id, leaseOwner, { status, stage: "done", postsInPeriod: built.postsInPeriod, reportId, finished: true, releaseLease: true }, sql);
      return { outcome: "finished", job: await repo.getJob(jobId, sql) };
    }

    await repo.updateJob(job.id, leaseOwner, { releaseLease: true }, sql);
    return { outcome: "advanced", job: await repo.getJob(jobId, sql) };
  } catch (err) {
    // Unexpected error: record it, release the lease so a later tick can retry.
    const failures = job.consecutiveFailures + 1;
    const terminal = failures >= MAX_CONSECUTIVE_FAILURES;
    console.error("[jobs] tick failed", { jobId, stage: job.stage, error: err instanceof Error ? err.message : "unknown" });
    await repo
      .updateJob(
        job.id,
        leaseOwner,
        terminal
          ? { status: "failed", stage: "done", consecutiveFailures: failures, lastErrorCode: "internal", lastError: "Something went wrong while generating.", finished: true, releaseLease: true }
          : { consecutiveFailures: failures, lastErrorCode: "internal_retry", lastError: "Retrying after an error.", releaseLease: true },
        sql,
      )
      .catch(() => {});
    return { outcome: terminal ? "finished" : "advanced", job: await repo.getJob(jobId, sql).catch(() => null) };
  }
}

export { ENGINE_VERSION };
