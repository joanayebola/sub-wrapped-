import type { Archetype } from "@/lib/analytics/archetype";
import type { Insight } from "@/lib/analytics/insights";
import { FEATURE_WORDS, NOVEL_WORDS, READING_WPM } from "@/lib/analytics/metrics";
import type { Topic } from "@/lib/analytics/topics";
import { metricValue, type MetricMap, type PostRef } from "@/lib/analytics/types";
import type { ReportingPeriod } from "@/lib/config/period";
import type { ThemeId } from "@/lib/design/themes";
import { formatCompact, formatDay, formatDuration, formatInt, formatIsoDate, formatPct, pluralize } from "@/lib/format";
import { MONTH_NAMES, WEEKDAY_NAMES } from "@/lib/time/zone";
import type { SlideKind, SlideSpec, SlideSpecBase, SlideDataMap } from "./types";

export interface StoryInput {
  metrics: MetricMap;
  insights: Insight[];
  archetype: Archetype | null;
  period: ReportingPeriod;
  periodComplete: boolean;
  dataThroughDay: number;
  publication: { name: string; authorName: string | null; logoUrl: string | null; brandColor: string | null };
  timeZone: string;
}

/** Default ground per slide kind, in story order. Adjacent duplicates are resolved afterwards. */
const THEME_BY_KIND: Record<SlideKind, ThemeId> = {
  intro: "brand",
  posts: "lemon",
  words: "signal",
  reading: "night",
  top_month: "tangerine",
  rhythm: "sky",
  longest: "mint",
  topics: "violet",
  standout: "pink",
  audio: "lime",
  audience: "cobalt",
  insights: "lemon",
  personality: "signal",
  summary: "paper",
};

const ROTATION: ThemeId[] = ["cobalt", "lemon", "signal", "night", "tangerine", "sky", "mint", "violet", "pink", "lime"];

function slide<K extends SlideKind>(kind: K, fields: Omit<SlideSpecBase<K>, "id" | "kind" | "theme" | "shareable" | "sensitive"> & { sensitive?: boolean }): SlideSpecBase<K> {
  const sensitive = fields.sensitive ?? false;
  return { id: kind.replace(/_/g, "-"), kind, theme: THEME_BY_KIND[kind], shareable: !sensitive, sensitive, ...fields } as SlideSpecBase<K>;
}

/**
 * Builds the slide sequence. Every slide has an eligibility rule; a slide
 * whose data is unavailable is dropped (or falls back to a variant) rather
 * than shown empty or with zeros.
 */
export function buildSlides(input: StoryInput): SlideSpec[] {
  const { metrics: m, period } = input;
  const soFar = !input.periodComplete;
  const total = metricValue<number>(m, "posts.total") ?? 0;
  const coverage = metricValue<{ archiveComplete: boolean; skippedItems: number }>(m, "data.coverage");
  const partialNote = coverage && (!coverage.archiveComplete || coverage.skippedItems > 0) ? "Based on the posts we could read. Part of your archive was unavailable." : null;
  const usedInsights = new Set<string>();
  const insight = (id: string) => {
    const i = input.insights.find((x) => x.id === id);
    if (i) usedInsights.add(id);
    return i?.text ?? null;
  };
  const slides: SlideSpec[] = [];
  const add = (s: SlideSpec | null) => {
    if (s) slides.push(s);
  };

  if (total === 0) return [];

  // 1. Intro (always)
  const throughLabel = soFar ? formatDay(input.dataThroughDay) : null;
  add(
    slide("intro", {
      headline: soFar ? `Your ${period.label} so far, wrapped.` : `Your ${period.label}, wrapped.`,
      stat: null,
      support: soFar ? `Everything ${input.publication.name} published from the start of the ${period.noun} to ${throughLabel}.` : `A look back at everything ${input.publication.name} published.`,
      footnote: null,
      metricIds: ["posts.total"],
      alt: `${input.publication.name}: your ${period.label}${soFar ? " so far" : ""}, wrapped.`,
      data: { publicationName: input.publication.name, authorName: input.publication.authorName, logoUrl: input.publication.logoUrl, periodLabel: period.label, soFar, throughLabel },
    }),
  );

  // 2. Posts
  const byType = metricValue<Record<string, number>>(m, "posts.by_type") ?? {};
  const perWeek = metricValue<number>(m, "posts.per_week");
  const typeParts = [
    byType.newsletter ? pluralize(byType.newsletter, "written post") : null,
    byType.podcast ? pluralize(byType.podcast, "podcast episode") : null,
    byType.video ? pluralize(byType.video, "video") : null,
  ].filter(Boolean) as string[];
  const perDot = total > 360 ? Math.ceil(total / 360) : 1;
  add(
    slide("posts", {
      headline: total === 1 ? "You hit publish once." : `You hit publish ${formatInt(total)} times.`,
      stat: { value: formatInt(total), label: total === 1 ? "post" : "posts" },
      support: [
        perWeek && total >= 4 ? `About ${perWeek >= 10 ? Math.round(perWeek) : Math.round(perWeek * 10) / 10} a week.` : null,
        typeParts.length > 1 ? `${joinList(typeParts)}.` : null,
      ]
        .filter(Boolean)
        .join(" ") || (soFar ? `And the ${period.noun} isn't over.` : "Every one of them counted."),
      footnote: partialNote,
      metricIds: ["posts.total", "posts.per_week", "posts.by_type"],
      alt: `You published ${pluralize(total, "post")} in ${period.label}.`,
      data: { total, perWeek, byType, dots: Math.ceil(total / perDot), perDot },
    }),
  );

  // 3. Words
  const words = metricValue<number>(m, "words.total");
  const wordsPartial = m["words.total"]?.status === "partial";
  if (words && words > 0) {
    const novels = words / NOVEL_WORDS;
    const comparison =
      novels >= 0.5
        ? { unit: "novel" as const, count: Math.max(1, Math.round(novels)), assumptionWords: NOVEL_WORDS }
        : words >= FEATURE_WORDS
          ? { unit: "feature" as const, count: Math.round(words / FEATURE_WORDS), assumptionWords: FEATURE_WORDS }
          : null;
    const compText = comparison
      ? comparison.unit === "novel"
        ? comparison.count === 1
          ? "Roughly the length of a novel."
          : `Roughly ${comparison.count} novels' worth.`
        : `About ${pluralize(comparison.count, "long magazine feature")}.`
      : "Every one of them chosen on purpose.";
    add(
      slide("words", {
        headline: "A whole lot of words.",
        stat: { value: formatCompact(words), label: "words published" },
        support: compText,
        footnote: [
          "Word counts as reported by Substack, written posts only.",
          comparison ? `We count a ${comparison.unit === "novel" ? "novel" : "feature"} as ${formatInt(comparison.assumptionWords)} words.` : null,
          wordsPartial ? m["words.total"]?.provenance.note : null,
        ]
          .filter(Boolean)
          .join(" "),
        metricIds: ["words.total"],
        alt: `You published ${formatInt(words)} words. ${compText}`,
        data: { total: words, comparison },
      }),
    );
  }

  // 4. Reading time
  const readingMin = metricValue<number>(m, "words.reading_minutes");
  if (words && readingMin && readingMin >= 5) {
    const durationText = formatDuration(readingMin);
    add(
      slide("reading", {
        headline: "Your readers had plenty to read.",
        stat: { value: durationText, label: "to read it all" },
        support: "That's how long one person would need to read everything you published, start to finish.",
        footnote: `Estimate at ${READING_WPM} words a minute. Not a measure of time readers actually spent.`,
        metricIds: ["words.reading_minutes", "words.total"],
        alt: `Reading everything you published would take about ${durationText}.`,
        data: { words, wpm: READING_WPM, minutes: readingMin, durationText },
      }),
    );
  }

  // 5. Most productive month
  const topMonth = metricValue<{ index: number; label: string; count: number; share: number; tied: boolean }>(m, "posts.top_month");
  const byMonth = metricValue<number[]>(m, "posts.by_month");
  if (topMonth && byMonth && total >= 3 && period.months > 1) {
    const shareText = insight("top-month-share");
    add(
      slide("top_month", {
        headline: topMonth.tied ? `${topMonth.label} led a close race.` : `${topMonth.label} was your busiest month.`,
        stat: { value: formatInt(topMonth.count), label: `posts in ${topMonth.label}` },
        support: shareText ?? `${formatPct(topMonth.share)} of everything you published went out that month.`,
        footnote: topMonth.tied ? "Tied with another month; we picked the earlier one." : null,
        metricIds: ["posts.top_month", "posts.by_month"],
        alt: `${topMonth.label} was your busiest month with ${pluralize(topMonth.count, "post")}.`,
        data: {
          months: byMonth.map((count, i) => ({ label: MONTH_NAMES[period.startMonth + i - 1].slice(0, 3), count })),
          topIndex: topMonth.index,
          count: topMonth.count,
        },
      }),
    );
  }

  // 6. Rhythm
  const weekday = metricValue<{ weekday: number; label: string; share: number; tied: boolean }>(m, "posts.top_weekday");
  const weekdays = metricValue<number[]>(m, "posts.by_weekday");
  const weekStreak = metricValue<{ length: number }>(m, "streak.weeks")?.length ?? 0;
  const dayStreak = metricValue<{ length: number }>(m, "streak.days")?.length ?? 0;
  const activeDays = metricValue<number>(m, "posts.active_days") ?? 0;
  if (weekday && weekdays && total >= 4) {
    insight("favourite-weekday");
    insight("week-streak");
    const streakText =
      weekStreak >= 3
        ? `Your longest streak: ${weekStreak} weeks in a row with something new.`
        : dayStreak >= 3
          ? `Your longest streak: ${dayStreak} days in a row.`
          : `You published on ${pluralize(activeDays, "different day")}.`;
    add(
      slide("rhythm", {
        headline: weekday.tied ? "You kept your own schedule." : `${weekday.label} was your day.`,
        stat: weekday.tied
          ? weekStreak >= 3
            ? { value: formatInt(weekStreak), label: "weeks in a row" }
            : null
          : { value: formatPct(weekday.share), label: `of your posts went out on a ${weekday.label}` },
        support: weekday.tied ? `No single day won out. ${streakText}` : streakText,
        footnote: "Days and weeks in your timezone. Weeks run Monday to Sunday.",
        metricIds: ["posts.top_weekday", "posts.by_weekday", "streak.weeks", "streak.days"],
        alt: `${weekday.label} was your most common publishing day. ${streakText}`,
        data: { weekdays, topWeekday: weekday.weekday, weekStreak, dayStreak, activeDays },
      }),
    );
  }

  // 7. Longest read
  const longest = metricValue<PostRef>(m, "words.longest");
  const written = metricValue<number>(m, "words.written_posts") ?? 0;
  if (longest?.wordcount && written >= 2) {
    const minutes = Math.max(1, Math.round(longest.wordcount / READING_WPM));
    add(
      slide("longest", {
        headline: "Your longest read.",
        stat: { value: formatInt(longest.wordcount), label: "words" },
        support: `About ${pluralize(minutes, "minute")} to read, start to finish.`,
        footnote: "Word count as reported by Substack.",
        metricIds: ["words.longest"],
        alt: `Your longest post was "${longest.title}", at ${formatInt(longest.wordcount)} words.`,
        data: { post: longest, minutes },
      }),
    );
  }

  // 8. Topics
  const topics = metricValue<Topic[]>(m, "topics.top");
  if (topics && topics.length >= 3) {
    const method = topics[0].source === "tag" ? "tags" : "headlines";
    add(
      slide("topics", {
        headline: "What you kept coming back to.",
        stat: null,
        support: `${capFirst(topics[0].label)} came up in ${pluralize(topics[0].posts, "post")}.`,
        footnote: method === "tags" ? "From the tags on your posts." : "From words and phrases that recur in your titles and subtitles.",
        metricIds: ["topics.top"],
        alt: `Your recurring topics: ${topics.map((t) => t.label).join(", ")}.`,
        data: { topics: topics.slice(0, 5), method },
      }),
    );
  }

  // 9. Standout (falls back from likes to comments; skipped when neither exists)
  const mostLiked = metricValue<PostRef>(m, "engagement.most_liked");
  const mostCommented = metricValue<PostRef>(m, "engagement.most_commented");
  if (total >= 3 && mostLiked?.reactions) {
    add(
      slide("standout", {
        headline: "The post readers liked most.",
        stat: { value: formatInt(mostLiked.reactions), label: mostLiked.reactions === 1 ? "like" : "likes" },
        support: mostLiked.comments ? `It also drew ${pluralize(mostLiked.comments, "comment")}.` : `Published ${formatIsoDate(mostLiked.publishedAt, input.timeZone)}.`,
        footnote: "Public likes when this report was made. Likes are not a measure of readership.",
        metricIds: ["engagement.most_liked"],
        alt: `Your most-liked post was "${mostLiked.title}" with ${pluralize(mostLiked.reactions, "like")}.`,
        data: { post: mostLiked, metric: "likes", count: mostLiked.reactions },
      }),
    );
  } else if (total >= 3 && mostCommented?.comments) {
    add(
      slide("standout", {
        headline: "The post that got people talking.",
        stat: { value: formatInt(mostCommented.comments), label: mostCommented.comments === 1 ? "comment" : "comments" },
        support: "More public comments than anything else you published.",
        footnote: "Public comments when this report was made.",
        metricIds: ["engagement.most_commented"],
        alt: `Your most-discussed post was "${mostCommented.title}" with ${pluralize(mostCommented.comments, "comment")}.`,
        data: { post: mostCommented, metric: "comments", count: mostCommented.comments },
      }),
    );
  }

  // 10. Audio
  const audioMin = metricValue<number>(m, "audio.minutes");
  const episodes = metricValue<number>(m, "audio.episodes");
  if (audioMin && episodes && audioMin >= 20) {
    insight("audio-hours");
    add(
      slide("audio", {
        headline: "You also hit record.",
        stat: { value: formatDuration(audioMin), label: "of audio and video" },
        support: `Across ${pluralize(episodes, "episode")}.`,
        footnote: "Episode lengths as reported by Substack.",
        metricIds: ["audio.minutes", "audio.episodes"],
        alt: `You published ${formatDuration(audioMin)} of audio and video across ${pluralize(episodes, "episode")}.`,
        data: { minutes: audioMin, episodes },
      }),
    );
  }

  // 11. Audience (private analytics only)
  const joined = metricValue<number>(m, "subscribers.joined_in_period");
  const subsByMonth = metricValue<number[]>(m, "subscribers.by_month");
  const current = metricValue<number>(m, "subscribers.current");
  if (joined && joined > 0 && subsByMonth && current) {
    insight("subscribers-joined");
    const growth = metricValue<number>(m, "subscribers.growth_pct");
    add(
      slide("audience", {
        headline: "Your audience grew with you.",
        stat: { value: `+${formatInt(joined)}`, label: `current subscribers joined in ${period.label}` },
        support:
          growth !== null
            ? `That's about ${formatPct(growth)} more than were with you before the ${period.noun} began, counting people still subscribed.`
            : `You now have ${formatInt(current)} subscribers.`,
        footnote: "From your subscriber export. People who unsubscribed aren't in the export, so this undercounts total sign-ups.",
        metricIds: ["subscribers.joined_in_period", "subscribers.by_month", "subscribers.growth_pct", "subscribers.current"],
        alt: `${formatInt(joined)} of your current subscribers joined in ${period.label}.`,
        sensitive: true,
        data: {
          joined,
          byMonth: subsByMonth,
          monthLabels: subsByMonth.map((_, i) => MONTH_NAMES[period.startMonth + i - 1].slice(0, 1)),
          growthPct: growth,
          current,
        },
      }),
    );
  }

  // 12. Insights not already told elsewhere
  const remaining = input.insights.filter((i) => !usedInsights.has(i.id) && !i.sensitive).slice(0, 3);
  if (remaining.length >= 2) {
    add(
      slide("insights", {
        headline: "A few things we noticed.",
        stat: null,
        support: "Patterns from your archive, worked out from the numbers above.",
        footnote: null,
        metricIds: [...new Set(remaining.flatMap((i) => i.metricIds))],
        alt: remaining.map((i) => i.text).join(" "),
        data: { items: remaining.map((i) => i.text) },
      }),
    );
  }

  // 13. Personality
  if (input.archetype) {
    const a = input.archetype;
    add(
      slide("personality", {
        headline: "Your writing personality.",
        stat: { value: a.name, label: "" },
        support: a.line,
        footnote: "Just for fun: based on how often and how long you publish, not on what you believe.",
        metricIds: a.metricIds,
        alt: `Your writing personality: ${a.name}. ${a.line} Because: ${a.because.join("; ")}.`,
        data: { archetype: a },
      }),
    );
  }

  // 14. Summary (always)
  const rows: Array<{ label: string; value: string; sensitive: boolean }> = [];
  rows.push({ label: "Posts", value: formatInt(total), sensitive: false });
  if (words) rows.push({ label: "Words", value: formatInt(words), sensitive: false });
  if (readingMin && readingMin >= 5) rows.push({ label: "Reading time", value: formatDuration(readingMin), sensitive: false });
  if (topMonth && total >= 3) rows.push({ label: "Busiest month", value: topMonth.label, sensitive: false });
  if (weekday && total >= 4 && !weekday.tied) rows.push({ label: "Favourite day", value: WEEKDAY_NAMES[weekday.weekday], sensitive: false });
  if (weekStreak >= 2) rows.push({ label: "Longest streak", value: `${weekStreak} weeks`, sensitive: false });
  if (topics?.length) rows.push({ label: "Top topic", value: topics[0].label, sensitive: false });
  if (audioMin && audioMin >= 20) rows.push({ label: "Audio", value: formatDuration(audioMin), sensitive: false });
  const likes = metricValue<number>(m, "engagement.likes");
  if (likes) rows.push({ label: "Likes received", value: formatInt(likes), sensitive: false });
  if (joined && joined > 0) rows.push({ label: "New subscribers", value: `+${formatInt(joined)}`, sensitive: true });
  if (input.archetype) rows.push({ label: "Personality", value: input.archetype.name.replace(/^The /, ""), sensitive: false });
  add(
    slide("summary", {
      headline: `Your ${period.label}${soFar ? " so far" : ""} at a glance.`,
      stat: null,
      support: `${input.publication.name}, ${period.label}.`,
      footnote: partialNote ?? (soFar ? `Through ${throughLabel}.` : null),
      metricIds: ["posts.total", "words.total", "posts.top_month", "streak.weeks", "topics.top"],
      alt: rows.filter((r) => !r.sensitive).map((r) => `${r.label}: ${r.value}`).join(". "),
      data: { publicationName: input.publication.name, periodLabel: period.label + (soFar ? " so far" : ""), rows },
    }),
  );

  return resolveThemes(slides);
}

/** Ensures no two adjacent slides share a ground. */
export function resolveThemes(slides: SlideSpec[]): SlideSpec[] {
  const out = slides.map((s) => ({ ...s })) as SlideSpec[];
  for (let i = 1; i < out.length; i++) {
    if (out[i].theme === out[i - 1].theme || (out[i].theme === "brand" && out[i - 1].theme === "cobalt") || (out[i].theme === "cobalt" && out[i - 1].theme === "brand")) {
      const next = out[i + 1]?.theme;
      const pick = ROTATION.find((t) => t !== out[i - 1].theme && t !== next && t !== "cobalt") ?? "night";
      out[i] = { ...out[i], theme: pick } as SlideSpec;
    }
  }
  return out;
}

export function capFirst(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export type { SlideDataMap };
