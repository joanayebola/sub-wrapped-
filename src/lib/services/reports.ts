import "server-only";
import { z } from "zod";
import { parsePeriodId } from "@/lib/config/period";
import * as repo from "@/lib/db/repo";
import { ENGINE_VERSION, REPORT_SCHEMA_VERSION, rebuildFromMetrics } from "@/lib/report/build";
import { currentOwnerId } from "@/lib/security/owner";
import { SubstackPublicAdapter, type SourceAdapter } from "@/lib/substack/adapter";
import type { SubscriberAggregates } from "@/lib/analytics/private-metrics";

export const UuidSchema = z.string().uuid();

let adapter: SourceAdapter | null = null;
export function getAdapter(): SourceAdapter {
  adapter ??= new SubstackPublicAdapter();
  return adapter;
}

/**
 * Loads a report only if the visitor owns it. Returns null for "not found"
 * and "not yours" alike, so report ids can't be probed.
 */
export async function getOwnedReport(reportId: string): Promise<{ report: repo.FullReport; ownerId: string } | null> {
  if (!UuidSchema.safeParse(reportId).success) return null;
  const ownerId = await currentOwnerId();
  if (!ownerId) return null;
  const report = await repo.getFullReport(reportId);
  if (!report || report.ownerId !== ownerId) return null;
  return { report, ownerId };
}

export async function getOwnedJob(jobId: string): Promise<{ job: repo.JobRow; ownerId: string } | null> {
  if (!UuidSchema.safeParse(jobId).success) return null;
  const ownerId = await currentOwnerId();
  if (!ownerId) return null;
  const job = await repo.getJob(jobId);
  if (!job || job.ownerId !== ownerId) return null;
  return { job, ownerId };
}

/** Re-derives slides after private analytics are added or removed. */
export async function regenerateWithPrivate(report: repo.FullReport, subscribers: SubscriberAggregates | null) {
  const coverage = report.metrics["data.coverage"]?.value as { elapsedDays: number; throughDay: number } | undefined;
  const period = parsePeriodId(report.periodId);
  const rebuilt = rebuildFromMetrics(report.metrics, subscribers, {
    period,
    timeZone: report.timezone,
    periodComplete: report.periodComplete,
    dataThroughDay: coverage?.throughDay ?? Math.floor(Date.parse(report.dataThrough) / 86_400_000),
    elapsedDays: coverage?.elapsedDays ?? 365,
    publication: report.publication,
  });
  await repo.replaceReportContent(report.id, report.periodId, {
    status: report.status,
    archiveComplete: report.archiveComplete,
    periodComplete: report.periodComplete,
    dataThrough: report.dataThrough,
    postsInPeriod: report.postsInPeriod,
    metrics: rebuilt.metrics,
    insights: rebuilt.insights,
    slides: rebuilt.slides,
    engineVersion: ENGINE_VERSION,
    schemaVersion: REPORT_SCHEMA_VERSION,
  });
}
