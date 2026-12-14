import type { ReportingPeriod } from "@/lib/config/period";
import { formatCompact, formatInt, formatPct, formatWeekRange, pluralize } from "@/lib/format";
import { FEATURE_WORDS, NOVEL_WORDS } from "./metrics";
import { metricValue, type MetricMap, type PostRef } from "./types";

export interface Insight {
  id: string;
  text: string;
  metricIds: string[];
  /** Higher is more interesting. */
  priority: number;
  sensitive: boolean;
}

/**
 * Deterministic insight rules. Each rule states its threshold and only fires
 * when the metrics it reads are available. No rule invents a number: every
 * figure in the text comes from a metric listed in `metricIds`.
 */
export function generateInsights(metrics: MetricMap, period: ReportingPeriod, opts: { periodComplete: boolean; timeZone: string }): Insight[] {
  const out: Insight[] = [];
  const total = metricValue<number>(metrics, "posts.total") ?? 0;
  const soFar = opts.periodComplete ? "" : " so far";

  const topMonth = metricValue<{ label: string; share: number; count: number; tied: boolean }>(metrics, "posts.top_month");
  if (topMonth && total >= 6 && topMonth.share >= 0.15 && !topMonth.tied) {
    out.push({
      id: "top-month-share",
      text: `Your busiest month, ${topMonth.label}, accounted for ${formatPct(topMonth.share)} of your posts.`,
      metricIds: ["posts.top_month", "posts.total"],
      priority: 60 + Math.round(topMonth.share * 40),
      sensitive: false,
    });
  }

  const active = metricValue<{ active: number; elapsed: number }>(metrics, "posts.active_months");
  if (active && active.elapsed >= 3 && active.active === active.elapsed) {
    out.push({
      id: "every-month",
      text: opts.periodComplete ? `You published something in every month of ${period.label}.` : `You've published something in every month of ${period.label} so far.`,
      metricIds: ["posts.active_months"],
      priority: 85,
      sensitive: false,
    });
  }

  const longest = metricValue<PostRef>(metrics, "words.longest");
  const avg = metricValue<number>(metrics, "words.average");
  const writtenPosts = metricValue<number>(metrics, "words.written_posts") ?? 0;
  if (longest?.wordcount && avg && writtenPosts >= 4 && longest.wordcount >= 2 * avg) {
    const ratio = longest.wordcount / avg;
    out.push({
      id: "longest-vs-average",
      text: `Your longest post was ${ratio >= 3 ? `more than ${Math.floor(ratio)} times` : `${Math.round(ratio * 10) / 10} times`} your average length.`,
      metricIds: ["words.longest", "words.average"],
      priority: 55,
      sensitive: false,
    });
  }

  const weekday = metricValue<{ label: string; share: number; tied: boolean }>(metrics, "posts.top_weekday");
  if (weekday && total >= 8 && weekday.share >= 0.25 && !weekday.tied) {
    out.push({
      id: "favourite-weekday",
      text: `${weekday.label}s were your favourite publishing day: ${formatPct(weekday.share)} of your posts went out then.`,
      metricIds: ["posts.top_weekday"],
      priority: 50 + Math.round(weekday.share * 30),
      sensitive: false,
    });
  }

  const halves = metricValue<{ first: number; second: number }>(metrics, "posts.half_rates");
  if (halves && halves.first > 0 && halves.second > 0) {
    const ratio = halves.second / halves.first;
    if (ratio >= 1.25 || ratio <= 0.8) {
      const which = ratio >= 1.25 ? "second" : "first";
      out.push({
        id: "half-trend",
        text: `You published more often in the ${which} half of the ${period.noun}${soFar}.`,
        metricIds: ["posts.half_rates"],
        priority: 45,
        sensitive: false,
      });
    }
  }

  const words = metricValue<number>(metrics, "words.total");
  if (words && words >= NOVEL_WORDS / 2) {
    const novels = words / NOVEL_WORDS;
    out.push({
      id: "words-novels",
      text:
        novels < 1.5
          ? `You published ${formatCompact(words)} words: roughly the length of a novel (we count a novel as ${formatInt(NOVEL_WORDS)} words).`
          : `You published ${formatCompact(words)} words: roughly ${Math.round(novels)} novels' worth (we count a novel as ${formatInt(NOVEL_WORDS)} words).`,
      metricIds: ["words.total"],
      priority: 70,
      sensitive: false,
    });
  } else if (words && words >= FEATURE_WORDS * 2) {
    out.push({
      id: "words-features",
      text: `You published ${formatInt(words)} words, about ${Math.round(words / FEATURE_WORDS)} long magazine features (${formatInt(FEATURE_WORDS)} words each).`,
      metricIds: ["words.total"],
      priority: 50,
      sensitive: false,
    });
  }

  const streak = metricValue<{ length: number; startDay: number; endDay: number }>(metrics, "streak.weeks");
  if (streak && streak.length >= 4) {
    out.push({
      id: "week-streak",
      text: `Your longest streak ran ${streak.length} weeks in a row, ${formatWeekRange(streak.startDay, streak.endDay)}.`,
      metricIds: ["streak.weeks"],
      priority: 55 + Math.min(30, streak.length),
      sensitive: false,
    });
  }

  const audience = metricValue<{ paid: number; everyone: number; subscribers: number }>(metrics, "posts.by_audience");
  if (audience && total >= 5) {
    const paidShare = audience.paid / total;
    if (paidShare >= 0.2) {
      out.push({
        id: "paid-share",
        text: `${formatPct(paidShare)} of your posts were for paid subscribers.`,
        metricIds: ["posts.by_audience"],
        priority: 35,
        sensitive: false,
      });
    } else if (audience.everyone === total) {
      out.push({ id: "all-free", text: "Every post you published was free to read.", metricIds: ["posts.by_audience"], priority: 35, sensitive: false });
    }
  }

  const audioMin = metricValue<number>(metrics, "audio.minutes");
  if (audioMin && audioMin >= 60) {
    out.push({
      id: "audio-hours",
      text: `You also published ${formatInt(Math.round(audioMin / 60))} hours of audio and video.`,
      metricIds: ["audio.minutes"],
      priority: 50,
      sensitive: false,
    });
  }

  const comments = metricValue<number>(metrics, "engagement.comments");
  if (comments && comments >= 50) {
    out.push({
      id: "comments",
      text: `Readers left ${formatInt(comments)} public comments on your posts.`,
      metricIds: ["engagement.comments"],
      priority: 45,
      sensitive: false,
    });
  }

  const hour = metricValue<{ hour: number; label: string; share: number; tied: boolean }>(metrics, "posts.top_hour");
  if (hour && total >= 10 && hour.share >= 0.3 && !hour.tied) {
    out.push({
      id: "favourite-hour",
      text: `${formatPct(hour.share)} of your posts went out in the hour after ${hour.label}.`,
      metricIds: ["posts.top_hour"],
      priority: 30,
      sensitive: false,
    });
  }

  const anniversary = metricValue<{ launchedInPeriod: boolean; anniversaryInPeriod: boolean; years: number; month: string }>(metrics, "publication.anniversary");
  if (anniversary?.launchedInPeriod) {
    out.push({ id: "first-year", text: `This was your first ${period.noun} on Substack.`, metricIds: ["publication.anniversary"], priority: 75, sensitive: false });
  } else if (anniversary?.anniversaryInPeriod && anniversary.years >= 1) {
    out.push({
      id: "anniversary",
      text: `${anniversary.month} marked ${pluralize(anniversary.years, "year")} since your publication launched.`,
      metricIds: ["publication.anniversary"],
      priority: 40 + Math.min(20, anniversary.years * 3),
      sensitive: false,
    });
  }

  // Private analytics
  const joined = metricValue<number>(metrics, "subscribers.joined_in_period");
  if (joined && joined > 0) {
    out.push({
      id: "subscribers-joined",
      text: `${formatInt(joined)} of your current subscribers joined in ${period.label}${soFar}.`,
      metricIds: ["subscribers.joined_in_period"],
      priority: 65,
      sensitive: true,
    });
  }
  const bestSubMonth = metricValue<{ month: string; share: number }>(metrics, "subscribers.best_month");
  if (bestSubMonth && joined && joined >= 20) {
    out.push({
      id: "subscribers-best-month",
      text: `${bestSubMonth.month} brought in more of your current subscribers than any other month.`,
      metricIds: ["subscribers.best_month"],
      priority: 40,
      sensitive: true,
    });
  }

  return out.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}
