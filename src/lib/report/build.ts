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
  const metrics: MetricMap = { ...base.metrics, ...(input.subscribers ? computePrivateMetrics(input.subscribers, input.period) : {}) };
  const insights = generateInsights(metrics, input.period, { periodComplete: base.periodComplete, timeZone: input.timeZone });
  const progress = periodProgress(input.period, input.now, input.timeZone);
  const archetype = classifyArchetype(metrics, { elapsedWeeks: progress.elapsedDays / 7 });
  const slides = buildSlides({
    metrics,
    insights,
    archetype,
    period: input.period,
    periodComplete: base.periodComplete,
    dataThroughDay: base.dataThroughDay,
    publication: input.publication,
    timeZone: input.timeZone,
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
