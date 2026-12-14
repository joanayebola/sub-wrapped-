import type { JobRow } from "@/lib/db/repo";
import { parsePeriodId, periodFetchFloor } from "@/lib/config/period";

export interface JobView {
  id: string;
  publicationId: string;
  periodId: string;
  timezone: string;
  status: JobRow["status"];
  stage: JobRow["stage"];
  pagesFetched: number;
  postsSeen: number;
  postsInPeriod: number;
  oldestSeenAt: string | null;
  /** Share of the period's date range the archive walk has covered, 0..1. Derived from real progress, not a timer. */
  coverage: number;
  usedCache: boolean;
  archiveComplete: boolean;
  reportId: string | null;
  error: string | null;
  retrying: boolean;
}

export function publicJobView(job: JobRow, now = new Date()): JobView {
  const period = parsePeriodId(job.periodId);
  const floor = periodFetchFloor(period).getTime();
  const top = Math.min(now.getTime(), Date.UTC(period.year, period.startMonth - 1 + period.months, 1));
  let coverage = 0;
  if (job.stage !== "fetching_archive") coverage = 1;
  else if (job.oldestSeenAt) coverage = Math.max(0, Math.min(1, (top - Date.parse(job.oldestSeenAt)) / Math.max(1, top - floor)));
  return {
    id: job.id,
    publicationId: job.publicationId,
    periodId: job.periodId,
    timezone: job.timezone,
    status: job.status,
    stage: job.stage,
    pagesFetched: job.pagesFetched,
    postsSeen: job.postsSeen,
    postsInPeriod: job.postsInPeriod,
    oldestSeenAt: job.oldestSeenAt,
    coverage,
    usedCache: job.usedCache,
    archiveComplete: job.archiveComplete,
    reportId: job.reportId,
    error: job.status === "failed" ? (job.lastError ?? "Generation failed.") : null,
    retrying: job.lastErrorCode === "archive_retry" || job.lastErrorCode === "internal_retry",
  };
}
