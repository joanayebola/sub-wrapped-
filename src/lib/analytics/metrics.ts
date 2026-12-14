import { monthIndexInPeriod, periodDayRange, periodProgress, type ReportingPeriod } from "@/lib/config/period";
import type { NormalizedPost, PostType } from "@/lib/substack/types";
import { dayNumber, localParts, MONTH_NAMES, WEEKDAY_NAMES, weekNumberFromDay, formatHour } from "@/lib/time/zone";
import { analyzeTopics, type HeadlineWord, type Topic } from "./topics";
import type { Exactness, Metric, MetricMap, MetricSource, PostRef } from "./types";

/** Average adult silent reading speed for non-fiction (Brysbaert, 2019). */
export const READING_WPM = 238;
/** Length assumed for "a typical novel" comparisons. */
export const NOVEL_WORDS = 90_000;
/** Length assumed for "a long magazine feature" comparisons. */
export const FEATURE_WORDS = 5_000;

/** Types that count as published content. Discussion threads are reported separately. */
export const CONTENT_TYPES: PostType[] = ["newsletter", "podcast", "video", "other"];
/** Types whose `wordcount` is written prose. Podcast and video word counts include transcripts. */
export const WRITTEN_TYPES: PostType[] = ["newsletter"];

export interface PublicationFacts {
  name: string;
  createdAt: string | null;
  firstPostDate: string | null;
}

export interface MetricInput {
  posts: NormalizedPost[];
  publication: PublicationFacts;
  period: ReportingPeriod;
  timeZone: string;
  now: Date;
  /** True when the archive walk reached the period start or the start of the archive. */
  archiveComplete: boolean;
  /** Archive items that couldn't be parsed. */
  skippedItems: number;
}

export interface LocalizedPost {
  post: NormalizedPost;
  monthIndex: number;
  month: number;
  weekday: number;
  hour: number;
  day: number;
}

export interface MetricResult {
  metrics: MetricMap;
  periodPosts: LocalizedPost[];
  contentPosts: LocalizedPost[];
  topicMethod: "tags" | "headlines" | "none";
  periodComplete: boolean;
  elapsedMonths: number;
  dataThroughDay: number;
}

function ref(p: NormalizedPost): PostRef {
  return {
    title: p.title,
    url: p.url,
    publishedAt: p.publishedAt,
    wordcount: p.wordcount,
    reactions: p.reactionCount,
    comments: p.commentCount,
  };
}

/** De-duplicates by source id, keeping the last occurrence (the freshest fetch). */
export function dedupePosts(posts: NormalizedPost[]): NormalizedPost[] {
  const map = new Map<string, NormalizedPost>();
  for (const p of posts) map.set(p.externalId, p);
  return [...map.values()].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt) || a.externalId.localeCompare(b.externalId));
}

export function computeMetrics(input: MetricInput): MetricResult {
  const { period, timeZone } = input;
  const progress = periodProgress(period, input.now, timeZone);
  const { first: firstDay } = periodDayRange(period);

  const periodPosts: LocalizedPost[] = [];
  for (const post of dedupePosts(input.posts)) {
    const lp = localParts(post.publishedAt, timeZone);
    const monthIndex = monthIndexInPeriod(period, lp);
    if (monthIndex < 0) continue;
    periodPosts.push({ post, monthIndex, month: lp.month, weekday: lp.weekday, hour: lp.hour, day: dayNumber(lp.year, lp.month, lp.day) });
  }
  const content = periodPosts.filter((p) => CONTENT_TYPES.includes(p.post.type));
  const written = content.filter((p) => WRITTEN_TYPES.includes(p.post.type));
  const complete = input.archiveComplete && input.skippedItems === 0;
  const metrics: MetricMap = {};

  // Months of the period that have started (whole period once it's over).
  const elapsedMonths = progress.complete
    ? period.months
    : Math.max(0, Math.min(period.months, monthsBetween(period, progress.throughDay)));

  const put = <T>(
    id: string,
    value: T | null,
    opts: {
      source?: MetricSource;
      method: string;
      unit?: string;
      exactness?: Exactness;
      partial?: boolean;
      datasetComplete?: boolean;
      shareable?: boolean;
      note?: string;
    },
  ) => {
    const datasetComplete = opts.datasetComplete ?? complete;
    const status: Metric["status"] = value === null ? "unavailable" : opts.partial || !datasetComplete ? "partial" : "available";
    metrics[id] = {
      id,
      status,
      value,
      unit: opts.unit,
      provenance: {
        source: opts.source ?? "substack_archive",
        method: opts.method,
        periodId: period.id,
        exactness: opts.exactness ?? "exact",
        datasetComplete,
        shareable: opts.shareable ?? true,
        sensitive: false,
        note: opts.note,
      },
    };
  };

  // ---- Volume
  const total = content.length;
  put("posts.total", total, { method: "Count of newsletter, podcast and video posts published in the period, in your timezone. Discussion threads are excluded.", unit: "posts" });

  const byType: Record<PostType, number> = { newsletter: 0, podcast: 0, video: 0, thread: 0, other: 0 };
  periodPosts.forEach((p) => byType[p.post.type]++);
  put("posts.by_type", byType, { method: "Posts grouped by Substack post type.", unit: "posts" });

  const byAudience = { everyone: 0, subscribers: 0, paid: 0, unknown: 0 };
  content.forEach((p) => {
    const a = p.post.audience;
    if (a === "paid" || a === "founding") byAudience.paid++;
    else if (a === "subscribers") byAudience.subscribers++;
    else if (a === "everyone") byAudience.everyone++;
    else byAudience.unknown++;
  });
  put("posts.by_audience", total ? byAudience : null, {
    method: "Posts grouped by audience: public, free subscribers only, and paid subscribers only (founding included).",
    unit: "posts",
  });

  // ---- Calendar
  const byMonth = new Array<number>(period.months).fill(0);
  const byWeekday = new Array<number>(7).fill(0);
  const byHour = new Array<number>(24).fill(0);
  content.forEach((p) => {
    byMonth[p.monthIndex]++;
    byWeekday[p.weekday]++;
    byHour[p.hour]++;
  });
  put("posts.by_month", total ? byMonth : null, { method: "Posts per calendar month in your timezone.", unit: "posts" });
  put("posts.by_weekday", total ? byWeekday : null, { method: "Posts per weekday (Monday first) in your timezone.", unit: "posts" });
  put("posts.by_hour", total ? byHour : null, {
    method: "Posts per hour of publication in your timezone. Scheduled posts count at their scheduled time.",
    unit: "posts",
  });

  const top = (arr: number[]) => {
    let best = -1;
    let idx = -1;
    let ties = 0;
    arr.forEach((v, i) => {
      if (v > best) {
        best = v;
        idx = i;
        ties = 1;
      } else if (v === best) ties++;
    });
    return { idx, count: best, ties };
  };

  if (period.months > 1 && total > 0) {
    const t = top(byMonth);
    put(
      "posts.top_month",
      { index: t.idx, month: period.startMonth + t.idx, label: MONTH_NAMES[period.startMonth + t.idx - 1], count: t.count, share: t.count / total, tied: t.ties > 1 },
      { method: "The month with the most posts. Ties go to the earliest month.", unit: "posts" },
    );
    const active = byMonth.slice(0, elapsedMonths || period.months).filter((v) => v > 0).length;
    put("posts.active_months", { active, elapsed: elapsedMonths, total: period.months }, { method: "Months with at least one post, out of the months elapsed.", unit: "months" });
  } else {
    put("posts.top_month", null, { method: "Needs a period longer than one month and at least one post." });
    put("posts.active_months", null, { method: "Needs a period longer than one month and at least one post." });
  }

  if (total > 0) {
    const w = top(byWeekday);
    put("posts.top_weekday", { weekday: w.idx, label: WEEKDAY_NAMES[w.idx], count: w.count, share: w.count / total, tied: w.ties > 1 }, { method: "The weekday with the most posts, in your timezone.", unit: "posts" });
    const h = top(byHour);
    put(
      "posts.top_hour",
      { hour: h.idx, label: formatHour(h.idx), count: h.count, share: h.count / total, tied: h.ties > 1 },
      { method: "The hour of day with the most posts, in the timezone you confirmed.", unit: "posts", note: `Timezone: ${timeZone}` },
    );
  } else {
    put("posts.top_weekday", null, { method: "Needs at least one post." });
    put("posts.top_hour", null, { method: "Needs at least one post." });
  }

  const weeksElapsed = Math.max(1, progress.elapsedDays / 7);
  put("posts.per_week", total ? round(total / weeksElapsed, 2) : null, {
    method: `Posts divided by weeks elapsed in the period (${Math.round(weeksElapsed * 10) / 10}).`,
    unit: "posts/week",
  });

  const chronological = [...content].sort((a, b) => a.post.publishedAt.localeCompare(b.post.publishedAt));
  put("posts.first", chronological[0] ? ref(chronological[0].post) : null, { method: "Earliest post in the period." });
  put("posts.latest", chronological.at(-1) ? ref(chronological.at(-1)!.post) : null, { method: "Most recent post in the period." });

  // ---- Streaks
  const days = [...new Set(content.map((p) => p.day))].sort((a, b) => a - b);
  const weeks = [...new Set(days.map(weekNumberFromDay))].sort((a, b) => a - b);
  const weekStreak = longestRun(weeks);
  const dayStreak = longestRun(days);
  put(
    "streak.weeks",
    total ? { length: weekStreak.length, startDay: weekStreak.start === null ? null : firstDayOfWeek(weekStreak.start), endDay: weekStreak.end === null ? null : firstDayOfWeek(weekStreak.end) + 6 } : null,
    { method: "Longest run of consecutive Monday-to-Sunday weeks with at least one post.", unit: "weeks" },
  );
  put("streak.days", total ? { length: dayStreak.length, startDay: dayStreak.start, endDay: dayStreak.end } : null, { method: "Longest run of consecutive days with at least one post.", unit: "days" });
  put("posts.active_days", total ? days.length : null, { method: "Distinct days with at least one post.", unit: "days" });

  // ---- Words (written posts only)
  const counted = written.filter((p) => p.post.wordcount !== null);
  const missingCounts = written.length - counted.length;
  const wordsPartial = missingCounts > 0;
  const wordsNote = wordsPartial ? `${missingCounts} written post${missingCounts === 1 ? "" : "s"} had no word count and ${missingCounts === 1 ? "is" : "are"} excluded.` : undefined;
  const words = counted.map((p) => p.post.wordcount!);
  const wordTotal = words.reduce((a, b) => a + b, 0);
  const wordMethod = "Sum of Substack's reported word count for each written (newsletter) post, which covers the full post including paywalled sections. Podcast and video posts are excluded because their counts include transcripts.";
  put("words.total", counted.length ? wordTotal : null, { method: wordMethod, unit: "words", partial: wordsPartial, note: wordsNote });
  put("words.written_posts", written.length || null, { method: "Number of written (newsletter) posts.", unit: "posts" });
  put("words.average", counted.length ? Math.round(wordTotal / counted.length) : null, { method: "Mean reported word count per written post.", unit: "words", partial: wordsPartial, note: wordsNote });
  put("words.median", counted.length ? Math.round(median(words)) : null, { method: "Median reported word count per written post.", unit: "words", partial: wordsPartial, note: wordsNote });
  const byLength = [...counted].filter((p) => p.post.wordcount! > 0).sort((a, b) => b.post.wordcount! - a.post.wordcount! || a.post.publishedAt.localeCompare(b.post.publishedAt));
  put("words.longest", byLength[0] ? ref(byLength[0].post) : null, { method: "Written post with the highest reported word count.", unit: "words", partial: wordsPartial, note: wordsNote });
  put("words.shortest", byLength.length > 1 ? ref(byLength.at(-1)!.post) : null, { method: "Written post with the lowest non-zero reported word count.", unit: "words", partial: wordsPartial, note: wordsNote });
  put("words.reading_minutes", counted.length ? Math.round(wordTotal / READING_WPM) : null, {
    method: `Words published divided by ${READING_WPM} words per minute, an average adult reading speed. This is how long it would take one person to read everything, not time readers actually spent.`,
    unit: "minutes",
    exactness: "estimated",
    partial: wordsPartial,
    note: wordsNote,
  });
  const paywalledWords = counted.filter((p) => p.post.audience === "paid" || p.post.audience === "founding" || p.post.audience === "subscribers").reduce((a, p) => a + p.post.wordcount!, 0);
  put("words.gated_share", counted.length && wordTotal > 0 ? paywalledWords / wordTotal : null, {
    method: "Share of words in posts limited to subscribers or paid subscribers.",
    unit: "ratio",
    partial: wordsPartial,
  });

  // ---- Audio
  const audio = content.filter((p) => (p.post.type === "podcast" || p.post.type === "video") && p.post.podcastDurationSec);
  const audioMissing = content.filter((p) => p.post.type === "podcast" || p.post.type === "video").length - audio.length;
  const audioSec = audio.reduce((a, p) => a + (p.post.podcastDurationSec ?? 0), 0);
  put("audio.minutes", audio.length ? Math.round(audioSec / 60) : null, {
    method: "Sum of reported episode durations for podcast and video posts.",
    unit: "minutes",
    partial: audioMissing > 0,
    note: audioMissing > 0 ? `${audioMissing} episode${audioMissing === 1 ? "" : "s"} had no duration.` : undefined,
  });
  put("audio.episodes", audio.length || null, { method: "Podcast and video posts with a reported duration.", unit: "episodes" });

  // ---- Engagement (public counts)
  const engagement = (field: "reactionCount" | "commentCount" | "restackCount", id: string, label: string) => {
    const withCount = content.filter((p) => p.post[field] !== null);
    const missing = content.length - withCount.length;
    const sum = withCount.reduce((a, p) => a + (p.post[field] ?? 0), 0);
    put(id, withCount.length ? sum : null, {
      method: `Sum of public ${label} counts shown on each post when the report was generated. Counts can change later and do not measure readership.`,
      unit: label,
      partial: missing > 0,
      note: missing > 0 ? `${missing} post${missing === 1 ? "" : "s"} had no public ${label} count.` : undefined,
    });
    return withCount;
  };
  const liked = engagement("reactionCount", "engagement.likes", "likes");
  const commented = engagement("commentCount", "engagement.comments", "comments");
  engagement("restackCount", "engagement.restacks", "restacks");
  const mostLiked = [...liked].sort((a, b) => b.post.reactionCount! - a.post.reactionCount! || a.post.publishedAt.localeCompare(b.post.publishedAt))[0];
  put("engagement.most_liked", mostLiked && mostLiked.post.reactionCount! > 0 ? ref(mostLiked.post) : null, {
    method: "Post with the most public likes at generation time.",
    partial: liked.length < content.length,
  });
  const mostCommented = [...commented].sort((a, b) => b.post.commentCount! - a.post.commentCount! || a.post.publishedAt.localeCompare(b.post.publishedAt))[0];
  put("engagement.most_commented", mostCommented && mostCommented.post.commentCount! > 0 ? ref(mostCommented.post) : null, {
    method: "Post with the most public comments at generation time.",
    partial: commented.length < content.length,
  });

  // ---- Topics
  const topicResult = analyzeTopics(
    content.map((c) => c.post),
    input.publication.name,
  );
  put<Topic[]>("topics.top", topicResult.topics.length ? topicResult.topics : null, {
    method:
      topicResult.method === "tags"
        ? "Your own post tags, counted by the number of posts that carry each one. Format tags such as Podcast are ignored."
        : "Recurring words and two-word phrases in your titles and subtitles, counted by the number of posts that use them. Common words are ignored.",
    exactness: topicResult.method === "tags" ? "exact" : "estimated",
  });
  put<HeadlineWord[]>("topics.headline_words", topicResult.headlineWords.length ? topicResult.headlineWords : null, {
    method: "Meaningful words used in two or more titles or subtitles, counted by the number of posts that use them.",
  });

  // ---- Contributors
  const authorPosts = new Map<string, { name: string; posts: number }>();
  content.forEach((p) =>
    p.post.bylines.forEach((b) => {
      const cur = authorPosts.get(b.id) ?? { name: b.name, posts: 0 };
      cur.posts++;
      authorPosts.set(b.id, cur);
    }),
  );
  const contributors = [...authorPosts.values()].sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name));
  put("contributors.top", contributors.length ? contributors.slice(0, 8) : null, { method: "Bylines on posts in the period, by number of posts.", unit: "posts" });
  put("contributors.count", contributors.length || null, { method: "Distinct people with a byline in the period.", unit: "people" });

  // ---- Halves (for insights): posts per day in each half of the elapsed period
  if (total >= 10 && progress.elapsedDays >= 120) {
    const mid = firstDay + Math.floor(progress.elapsedDays / 2);
    const firstHalf = content.filter((p) => p.day < mid).length;
    const secondHalf = total - firstHalf;
    const len1 = mid - firstDay;
    const len2 = progress.elapsedDays - len1;
    put("posts.half_rates", { first: firstHalf / len1, second: secondHalf / len2, firstCount: firstHalf, secondCount: secondHalf }, {
      method: "Posts per day in the first and second half of the elapsed period.",
      source: "derived",
    });
  } else {
    put("posts.half_rates", null, { method: "Needs at least 10 posts over 4 months.", source: "derived" });
  }

  // ---- Publication anniversary (publication metadata, not archive)
  const created = input.publication.createdAt ?? input.publication.firstPostDate;
  if (created) {
    const c = localParts(created, timeZone);
    const yearsAtPeriodEnd = period.year + (period.startMonth - 1 + period.months) / 12 - (c.year + (c.month - 1) / 12);
    const launchedInPeriod = monthIndexInPeriod(period, c) >= 0;
    const anniversaryInPeriod = !launchedInPeriod && c.year < period.year && monthIndexInPeriod(period, { year: period.year, month: c.month }) >= 0;
    put(
      "publication.anniversary",
      { createdAt: created, launchedInPeriod, anniversaryInPeriod, years: anniversaryInPeriod ? period.year - c.year : Math.floor(Math.max(0, yearsAtPeriodEnd)), month: MONTH_NAMES[c.month - 1] },
      { source: "substack_publication", method: "Publication creation date from Substack's public publication data.", datasetComplete: true },
    );
  } else {
    put("publication.anniversary", null, { source: "substack_publication", method: "Publication creation date was not available.", datasetComplete: true });
  }

  // ---- Data coverage, always present
  put(
    "data.coverage",
    { archiveComplete: input.archiveComplete, skippedItems: input.skippedItems, periodComplete: progress.complete, throughDay: progress.throughDay, elapsedDays: progress.elapsedDays, threads: byType.thread },
    { source: "derived", method: "Whether the whole period's archive was read, and how much of the period has passed.", datasetComplete: true, shareable: true },
  );

  return {
    metrics,
    periodPosts,
    contentPosts: content,
    topicMethod: topicResult.method,
    periodComplete: progress.complete,
    elapsedMonths,
    dataThroughDay: progress.throughDay,
  };
}

function monthsBetween(period: ReportingPeriod, throughDay: number): number {
  const d = new Date(throughDay * 86_400_000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return (y - period.year) * 12 + (m - period.startMonth) + 1;
}

function firstDayOfWeek(week: number): number {
  return week * 7 - 3;
}

export function longestRun(sorted: number[]): { length: number; start: number | null; end: number | null } {
  let best = { length: 0, start: null as number | null, end: null as number | null };
  let runStart = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0 || sorted[i] !== sorted[i - 1] + 1) runStart = i;
    const len = i - runStart + 1;
    if (len > best.length) best = { length: len, start: sorted[runStart], end: sorted[i] };
  }
  return best;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function round(n: number, places: number) {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}
