import { classifyArchetype, type Archetype } from "@/lib/analytics/archetype";
import { generateInsights, type Insight } from "@/lib/analytics/insights";
import { computeMetrics } from "@/lib/analytics/metrics";
import { computePrivateMetrics, type SubscriberAggregates } from "@/lib/analytics/private-metrics";
import type { MetricMap } from "@/lib/analytics/types";
import type { ReportingPeriod } from "@/lib/config/period";
import { periodProgress } from "@/lib/config/period";
import { buildSlides } from "@/lib/story/build-slides";
import type { SlideSpec } from "@/lib/story/types";
import type { NormalizedPost, PublicationInfo } from "@/lib/substack/types";

/** Bump when metric definitions or slide logic change; stored on every report. */
export const ENGINE_VERSION = "1.0.0";
/** Bump when the stored report shape changes. */
export const REPORT_SCHEMA_VERSION = 1;

export interface ReportInput {
  posts: NormalizedPost[];
  publication: Pick<PublicationInfo, "name" | "createdAt" | "firstPostDate" | "authorName" | "logoUrl" | "brandColor">;
  period: ReportingPeriod;
  timeZone: string;
  now: Date;
  archiveComplete: boolean;
  skippedItems: number;
  subscribers?: SubscriberAggregates | null;
}

export interface BuiltReport {
  status: "ready" | "empty";
  metrics: MetricMap;
  insights: Insight[];
  slides: SlideSpec[];
  archetype: Archetype | null;
  periodComplete: boolean;
  dataThroughDay: number;
  postsInPeriod: number;
}

export interface RebuildContext {
  period: ReportingPeriod;
  timeZone: string;
  periodComplete: boolean;
  dataThroughDay: number;
  elapsedDays: number;
  publication: ReportInput["publication"];
}

/** Metrics that came from private imports; dropped before re-adding fresh ones. */
export function publicOnly(metrics: MetricMap): MetricMap {
  return Object.fromEntries(Object.entries(metrics).filter(([, m]) => m.provenance.source !== "subscriber_import"));
}

/**
 * Regenerates insights, archetype and slides from stored public metrics plus
 * optional private analytics. Used when a writer adds or removes an import;
 * no archive refetch is needed.
 */
export function rebuildFromMetrics(publicMetrics: MetricMap, subscribers: SubscriberAggregates | null, ctx: RebuildContext) {
  const metrics: MetricMap = { ...publicOnly(publicMetrics), ...(subscribers ? computePrivateMetrics(subscribers, ctx.period) : {}) };
  const insights = generateInsights(metrics, ctx.period, { periodComplete: ctx.periodComplete, timeZone: ctx.timeZone });
  const archetype = classifyArchetype(metrics, { elapsedWeeks: ctx.elapsedDays / 7 });
  const slides = buildSlides({
    metrics,
    insights,
    archetype,
    period: ctx.period,
    periodComplete: ctx.periodComplete,
    dataThroughDay: ctx.dataThroughDay,
    publication: ctx.publication,
    timeZone: ctx.timeZone,
  });
  return { metrics, insights, archetype, slides };
}

export function buildReport(input: ReportInput): BuiltReport {
  const base = computeMetrics({
    posts: input.posts,
    publication: input.publication,
    period: input.period,
    timeZone: input.timeZone,
    now: input.now,
    archiveComplete: input.archiveComplete,
    skippedItems: input.skippedItems,
  });
  const progress = periodProgress(input.period, input.now, input.timeZone);
  const { metrics, insights, archetype, slides } = rebuildFromMetrics(base.metrics, input.subscribers ?? null, {
    period: input.period,
    timeZone: input.timeZone,
    periodComplete: base.periodComplete,
    dataThroughDay: base.dataThroughDay,
    elapsedDays: progress.elapsedDays,
    publication: input.publication,
  });
  const postsInPeriod = base.contentPosts.length;
  return {
    status: postsInPeriod === 0 ? "empty" : "ready",
    metrics,
    insights,
    slides,
    archetype,
    periodComplete: base.periodComplete,
    dataThroughDay: base.dataThroughDay,
    postsInPeriod,
  };
}
