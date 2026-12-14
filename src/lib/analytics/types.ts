export type MetricStatus = "available" | "partial" | "unavailable";
export type MetricSource = "substack_archive" | "substack_publication" | "subscriber_import" | "derived";
export type Exactness = "exact" | "estimated";

export interface Provenance {
  source: MetricSource;
  /** Plain-language description of how the value is calculated. */
  method: string;
  periodId: string;
  exactness: Exactness;
  /** False when the underlying dataset is known to be missing items. */
  datasetComplete: boolean;
  /** May appear on public share pages by default. */
  shareable: boolean;
  /** Private analytics (subscribers, revenue): excluded from sharing unless the owner opts in. */
  sensitive: boolean;
  note?: string;
}

export interface Metric<T = unknown> {
  id: string;
  status: MetricStatus;
  /** null whenever status is "unavailable". Never zero-filled. */
  value: T | null;
  unit?: string;
  provenance: Provenance;
}

export interface PostRef {
  title: string;
  url: string;
  publishedAt: string;
  wordcount: number | null;
  reactions: number | null;
  comments: number | null;
}

export type MetricMap = Record<string, Metric>;

export function metricValue<T>(metrics: MetricMap, id: string): T | null {
  const m = metrics[id];
  return m && m.status !== "unavailable" ? (m.value as T) : null;
}
