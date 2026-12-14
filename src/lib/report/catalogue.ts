import type { Metric, PostRef } from "@/lib/analytics/types";
import { formatDuration, formatInt, formatPct, formatWeekRange, pluralize } from "@/lib/format";

/**
 * How each metric is labelled and formatted on the summary page. Metrics not
 * listed here (per-month or per-hour arrays) are shown as charts instead.
 */
type Fmt = (v: never, m: Metric) => string;
interface Entry {
  label: string;
  group: "Publishing" | "Words" | "Readers" | "Topics and people" | "Subscribers" | "Audio";
  fmt: Fmt;
}

const n = (unit?: string): Fmt => ((v: number) => (unit ? `${formatInt(v)} ${unit}` : formatInt(v))) as Fmt;
const post: Fmt = ((v: PostRef) => `“${v.title}”`) as Fmt;

export const CATALOGUE: Record<string, Entry> = {
  "posts.total": { label: "Posts published", group: "Publishing", fmt: n() },
  "posts.per_week": { label: "Posts per week", group: "Publishing", fmt: ((v: number) => v.toFixed(1)) as Fmt },
  "posts.active_days": { label: "Days you published", group: "Publishing", fmt: n() },
  "posts.active_months": { label: "Months with a post", group: "Publishing", fmt: ((v: { active: number; elapsed: number }) => `${v.active} of ${v.elapsed}`) as Fmt },
  "posts.top_month": { label: "Busiest month", group: "Publishing", fmt: ((v: { label: string; count: number; tied: boolean }) => (v.tied ? "No single month" : `${v.label} (${v.count})`)) as Fmt },
  "posts.top_weekday": { label: "Favourite day", group: "Publishing", fmt: ((v: { label: string; share: number; tied: boolean }) => (v.tied ? "No single day" : `${v.label} (${formatPct(v.share)})`)) as Fmt },
  "posts.top_hour": { label: "Favourite hour", group: "Publishing", fmt: ((v: { label: string; share: number; tied: boolean }) => (v.tied ? "No single hour" : `${v.label} (${formatPct(v.share)})`)) as Fmt },
  "streak.weeks": { label: "Longest weekly streak", group: "Publishing", fmt: ((v: { length: number; startDay: number; endDay: number }) => `${pluralize(v.length, "week")} (${formatWeekRange(v.startDay, v.endDay)})`) as Fmt },
  "streak.days": { label: "Longest daily streak", group: "Publishing", fmt: ((v: { length: number }) => pluralize(v.length, "day")) as Fmt },
  "posts.first": { label: "First post of the period", group: "Publishing", fmt: post },
  "posts.latest": { label: "Latest post", group: "Publishing", fmt: post },
  "words.total": { label: "Words published", group: "Words", fmt: n() },
  "words.average": { label: "Average post", group: "Words", fmt: n("words") },
  "words.median": { label: "Typical (median) post", group: "Words", fmt: n("words") },
  "words.longest": { label: "Longest post", group: "Words", fmt: ((v: PostRef) => `“${v.title}”, ${formatInt(v.wordcount ?? 0)} words`) as Fmt },
  "words.shortest": { label: "Shortest post", group: "Words", fmt: ((v: PostRef) => `“${v.title}”, ${formatInt(v.wordcount ?? 0)} words`) as Fmt },
  "words.reading_minutes": { label: "Time to read everything", group: "Words", fmt: ((v: number) => formatDuration(v)) as Fmt },
  "words.gated_share": { label: "Words behind a paywall", group: "Words", fmt: ((v: number) => formatPct(v)) as Fmt },
  "audio.episodes": { label: "Audio and video episodes", group: "Audio", fmt: n() },
  "audio.minutes": { label: "Running time", group: "Audio", fmt: ((v: number) => formatDuration(v)) as Fmt },
  "engagement.likes": { label: "Likes", group: "Readers", fmt: n() },
  "engagement.comments": { label: "Comments", group: "Readers", fmt: n() },
  "engagement.restacks": { label: "Restacks", group: "Readers", fmt: n() },
  "engagement.most_liked": { label: "Most liked post", group: "Readers", fmt: ((v: PostRef) => `“${v.title}”, ${formatInt(v.reactions ?? 0)} likes`) as Fmt },
  "engagement.most_commented": { label: "Most discussed post", group: "Readers", fmt: ((v: PostRef) => `“${v.title}”, ${formatInt(v.comments ?? 0)} comments`) as Fmt },
  "topics.top": { label: "Top topics", group: "Topics and people", fmt: ((v: Array<{ label: string; posts: number }>) => v.slice(0, 5).map((t) => `${t.label} (${t.posts})`).join(", ")) as Fmt },
  "contributors.count": { label: "Writers with a byline", group: "Topics and people", fmt: n() },
  "contributors.top": { label: "Most bylines", group: "Topics and people", fmt: ((v: Array<{ name: string; posts: number }>) => v.slice(0, 3).map((c) => `${c.name} (${c.posts})`).join(", ")) as Fmt },
  "publication.anniversary": { label: "Years on Substack", group: "Topics and people", fmt: ((v: { years: number } | number) => (typeof v === "number" ? formatInt(v) : formatInt(v.years))) as Fmt },
  "subscribers.current": { label: "Subscribers in your export", group: "Subscribers", fmt: n() },
  "subscribers.paid_current": { label: "Paid subscribers", group: "Subscribers", fmt: n() },
  "subscribers.joined_in_period": { label: "Joined in the period", group: "Subscribers", fmt: n() },
  "subscribers.best_month": { label: "Best month for sign-ups", group: "Subscribers", fmt: ((v: { month: string; count: number }) => `${v.month} (${formatInt(v.count)})`) as Fmt },
  "subscribers.growth_pct": { label: "Growth over the period", group: "Subscribers", fmt: ((v: number) => `${v >= 0 ? "+" : ""}${formatPct(v)}`) as Fmt },
};

export const GROUP_ORDER: Entry["group"][] = ["Publishing", "Words", "Readers", "Audio", "Topics and people", "Subscribers"];

export function formatMetric(id: string, m: Metric): string | null {
  const entry = CATALOGUE[id];
  if (!entry || m.status === "unavailable" || m.value === null) return null;
  try {
    return entry.fmt(m.value as never, m);
  } catch {
    return null;
  }
}

export const SOURCE_LABEL: Record<string, string> = {
  substack_archive: "Public archive",
  substack_publication: "Publication page",
  subscriber_import: "Your subscriber export",
  derived: "Worked out from other numbers",
};
