import type { Archetype } from "@/lib/analytics/archetype";
import type { Topic } from "@/lib/analytics/topics";
import type { PostRef } from "@/lib/analytics/types";
import type { ThemeId } from "@/lib/design/themes";

export type SlideKind =
  | "intro"
  | "posts"
  | "words"
  | "reading"
  | "top_month"
  | "rhythm"
  | "longest"
  | "topics"
  | "standout"
  | "audio"
  | "audience"
  | "insights"
  | "personality"
  | "summary";

export interface SlideDataMap {
  intro: { publicationName: string; authorName: string | null; logoUrl: string | null; periodLabel: string; soFar: boolean; throughLabel: string | null };
  posts: { total: number; perWeek: number | null; byType: Record<string, number>; dots: number; perDot: number };
  words: { total: number; comparison: { unit: "novel" | "feature"; count: number; assumptionWords: number } | null };
  reading: { words: number; wpm: number; minutes: number; durationText: string };
  top_month: { months: Array<{ label: string; count: number }>; topIndex: number; count: number };
  rhythm: { weekdays: number[]; topWeekday: number; weekStreak: number; dayStreak: number; activeDays: number };
  longest: { post: PostRef; minutes: number };
  topics: { topics: Topic[]; method: "tags" | "headlines" };
  standout: { post: PostRef; metric: "likes" | "comments"; count: number };
  audio: { minutes: number; episodes: number };
  audience: { joined: number; byMonth: number[]; monthLabels: string[]; growthPct: number | null; current: number };
  insights: { items: string[] };
  personality: { archetype: Archetype };
  summary: { publicationName: string; periodLabel: string; rows: Array<{ label: string; value: string; sensitive: boolean }> };
}

export interface SlideSpecBase<K extends SlideKind = SlideKind> {
  id: string;
  kind: K;
  theme: ThemeId;
  headline: string;
  /** Primary statistic, already formatted. */
  stat: { value: string; label: string } | null;
  support: string;
  /** Short provenance note shown on the slide. */
  footnote: string | null;
  metricIds: string[];
  /** Can be included on a public share page. */
  shareable: boolean;
  /** Contains private analytics; hidden from sharing unless the owner opts in. */
  sensitive: boolean;
  /** Plain-text description for screen readers and image alt text. */
  alt: string;
  data: SlideDataMap[K];
}

export type SlideSpec = { [K in SlideKind]: SlideSpecBase<K> }[SlideKind];

export type SlideOf<K extends SlideKind> = SlideSpecBase<K>;
