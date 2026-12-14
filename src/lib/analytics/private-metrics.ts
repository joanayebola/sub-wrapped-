import type { ReportingPeriod } from "@/lib/config/period";
import { MONTH_NAMES } from "@/lib/time/zone";
import type { MetricMap } from "./types";

/**
 * Aggregates kept from a subscriber export. Built in memory from the CSV;
 * e-mail addresses are used only to de-duplicate rows and are then discarded.
 */
export interface SubscriberAggregates {
  /** Current subscribers in the export (deletion requests excluded). */
  total: number;
  /** Rows with active_subscription = true, or null when the column is absent. */
  paidActive: number | null;
  /** Rows with email_disabled = true (subscribed but not receiving e-mail). */
  emailDisabled: number | null;
  /** Join counts keyed by local "YYYY-MM" in the report's timezone. */
  joinedByMonth: Record<string, number>;
  /** Rows without a usable created_at. */
  undatedRows: number;
  /** Plan mix when the export includes a plan type column. */
  planCounts: Record<string, number> | null;
  importedAt: string;
}

export function computePrivateMetrics(agg: SubscriberAggregates, period: ReportingPeriod): MetricMap {
  const metrics: MetricMap = {};
  const base = {
    source: "subscriber_import" as const,
    periodId: period.id,
    shareable: false,
    sensitive: true,
  };
  const put = (id: string, value: unknown, method: string, exactness: "exact" | "estimated" = "exact", note?: string, complete = true) => {
    metrics[id] = {
      id,
      status: value === null ? "unavailable" : complete ? "available" : "partial",
      value,
      provenance: { ...base, method, exactness, datasetComplete: complete, note },
    };
  };

  const snapshotNote = `From the subscriber export you uploaded on ${agg.importedAt.slice(0, 10)}.`;
  put("subscribers.current", agg.total, "Subscribers listed in your export, excluding pending deletion requests.", "exact", snapshotNote);
  put("subscribers.paid_current", agg.paidActive, "Subscribers with an active paid subscription in your export.", "exact", snapshotNote);

  const periodKeys: string[] = [];
  for (let i = 0; i < period.months; i++) {
    const m = period.startMonth + i;
    periodKeys.push(`${period.year}-${String(m).padStart(2, "0")}`);
  }
  const startKey = periodKeys[0];
  const byMonth = periodKeys.map((k) => agg.joinedByMonth[k] ?? 0);
  const joined = byMonth.reduce((a, b) => a + b, 0);
  const before = Object.entries(agg.joinedByMonth)
    .filter(([k]) => k < startKey)
    .reduce((a, [, v]) => a + v, 0);
  const undatedNote = agg.undatedRows ? `${agg.undatedRows} rows had no sign-up date and are excluded.` : undefined;
  const datedComplete = agg.undatedRows === 0;

  put(
    "subscribers.joined_in_period",
    joined,
    "Current subscribers whose sign-up date falls in the period. People who joined and later left are not in the export, so this is a lower bound on sign-ups.",
    "exact",
    undatedNote,
    datedComplete,
  );
  put("subscribers.by_month", byMonth, "Current subscribers by month they signed up.", "exact", undatedNote, datedComplete);

  if (joined > 0 && period.months > 1) {
    let best = 0;
    byMonth.forEach((v, i) => {
      if (v > byMonth[best]) best = i;
    });
    put("subscribers.best_month", { month: MONTH_NAMES[period.startMonth + best - 1], count: byMonth[best], share: byMonth[best] / joined }, "Month in which the most current subscribers signed up.", "exact", undatedNote, datedComplete);
  } else {
    put("subscribers.best_month", null, "Needs sign-ups in the period.");
  }

  if (before >= 10) {
    put(
      "subscribers.growth_pct",
      joined / before,
      "Current subscribers who joined during the period, divided by current subscribers who joined before it. Unsubscribes are not in the export, so this is growth among retained readers, not net growth.",
      "estimated",
      undatedNote,
      datedComplete,
    );
  } else {
    put("subscribers.growth_pct", null, "Needs at least 10 subscribers from before the period to compare against.", "estimated");
  }
  return metrics;
}
