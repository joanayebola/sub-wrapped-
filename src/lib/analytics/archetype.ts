import { formatInt, formatPct } from "@/lib/format";
import type { Topic } from "./topics";
import { metricValue, type MetricMap } from "./types";

export type ArchetypeId =
  | "prolific-publisher"
  | "deep-diver"
  | "consistent-creator"
  | "thought-provoker"
  | "broadcaster"
  | "curious-mind"
  | "essayist"
  | "dispatcher";

export interface Archetype {
  id: ArchetypeId;
  name: string;
  /** One-line, playful description. */
  line: string;
  /** Measured facts that earned it. Shown on the slide. */
  because: string[];
  metricIds: string[];
  /** Score 0..1 used to pick between qualifying archetypes. */
  score: number;
}

interface Features {
  posts: number;
  perWeek: number;
  medianWords: number | null;
  writtenShare: number;
  audioShare: number;
  weekStreak: number;
  commentsPerPost: number | null;
  commentsPerLike: number | null;
  topics: Topic[] | null;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Entertainment, not psychology. Each rule has a published threshold
 * (see METRIC_DEFINITIONS.md). Qualifying rules are scored by how far past
 * the threshold the publication is; the highest score wins. Needs at least
 * five posts; otherwise no archetype slide is shown.
 */
export function classifyArchetype(metrics: MetricMap, opts: { elapsedWeeks: number }): Archetype | null {
  const posts = metricValue<number>(metrics, "posts.total") ?? 0;
  if (posts < 5) return null;
  const byType = metricValue<Record<string, number>>(metrics, "posts.by_type") ?? {};
  const written = byType.newsletter ?? 0;
  const audio = (byType.podcast ?? 0) + (byType.video ?? 0);
  const likes = metricValue<number>(metrics, "engagement.likes");
  const comments = metricValue<number>(metrics, "engagement.comments");
  const f: Features = {
    posts,
    perWeek: metricValue<number>(metrics, "posts.per_week") ?? 0,
    medianWords: metricValue<number>(metrics, "words.median"),
    writtenShare: written / posts,
    audioShare: audio / posts,
    weekStreak: metricValue<{ length: number }>(metrics, "streak.weeks")?.length ?? 0,
    commentsPerPost: comments !== null ? comments / posts : null,
    commentsPerLike: comments !== null && likes ? comments / likes : null,
    topics: metricValue<Topic[]>(metrics, "topics.top"),
  };

  const candidates: Archetype[] = [];

  if (f.perWeek >= 3) {
    candidates.push({
      id: "prolific-publisher",
      name: "The Prolific Publisher",
      line: "If there was something to say, you said it, and then said the next thing.",
      because: [`${f.perWeek.toFixed(1)} posts a week on average`, `${formatInt(posts)} posts in total`],
      metricIds: ["posts.per_week", "posts.total"],
      // Rarer than a long streak (almost every prolific writer also has one), so it ranks above it.
      score: 0.96 + clamp((f.perWeek - 3) / 7) * 0.04,
    });
  }

  if (f.medianWords !== null && f.medianWords >= 2500 && f.writtenShare >= 0.5) {
    candidates.push({
      id: "deep-diver",
      name: "The Deep Diver",
      line: "You don't skim the surface. Your readers bring snacks.",
      because: [`A typical written post ran ${formatInt(f.medianWords)} words`],
      metricIds: ["words.median"],
      score: clamp((f.medianWords - 2500) / 5000) * 0.6 + 0.45,
    });
  }

  if (f.weekStreak >= 12 || (opts.elapsedWeeks >= 12 && f.weekStreak / opts.elapsedWeeks >= 0.6)) {
    candidates.push({
      id: "consistent-creator",
      name: "The Consistent Creator",
      line: "Week after week, your readers knew you'd turn up. You did.",
      because: [`${f.weekStreak} weeks in a row with at least one post`],
      metricIds: ["streak.weeks"],
      score: clamp(f.weekStreak / Math.max(12, opts.elapsedWeeks)) * 0.6 + 0.35,
    });
  }

  if (f.commentsPerPost !== null && f.commentsPerPost >= 10 && f.commentsPerLike !== null && f.commentsPerLike >= 0.35) {
    candidates.push({
      id: "thought-provoker",
      name: "The Thought Provoker",
      line: "You didn't just publish. You started arguments, the good kind.",
      because: [`${Math.round(f.commentsPerPost)} comments per post on average`, `${formatPct(f.commentsPerLike)} as many comments as likes`],
      metricIds: ["engagement.comments", "engagement.likes"],
      score: clamp(f.commentsPerLike / 1) * 0.5 + 0.4,
    });
  }

  if (f.audioShare >= 0.4) {
    candidates.push({
      id: "broadcaster",
      name: "The Broadcaster",
      line: "Half your publication lives in people's earbuds.",
      because: [`${formatPct(f.audioShare)} of your posts were audio or video`],
      metricIds: ["posts.by_type"],
      score: clamp(f.audioShare) * 0.6 + 0.3,
    });
  }

  if (f.topics && f.topics.length >= 5 && f.topics[0].share <= 0.2 && posts >= 12) {
    candidates.push({
      id: "curious-mind",
      name: "The Curious Mind",
      line: "No single subject could hold you for long. Your readers got the whole map.",
      because: [`${f.topics.length} recurring topics, none in more than ${formatPct(f.topics[0].share)} of posts`],
      metricIds: ["topics.top"],
      score: 0.45 + clamp((0.2 - f.topics[0].share) / 0.2) * 0.3,
    });
  }

  if (f.medianWords !== null && f.medianWords >= 1200 && f.medianWords < 2500 && f.writtenShare >= 0.6) {
    candidates.push({
      id: "essayist",
      name: "The Essayist",
      line: "Long enough to make the case, short enough to finish with your coffee.",
      because: [`A typical written post ran ${formatInt(f.medianWords)} words`],
      metricIds: ["words.median"],
      score: 0.4,
    });
  }

  if (!candidates.length) {
    // Fallback: always true, lowest score. Describes short, frequent-or-not notes honestly.
    const because = f.medianWords !== null ? [`A typical written post ran ${formatInt(f.medianWords)} words`, `${formatInt(posts)} posts in total`] : [`${formatInt(posts)} posts in total`];
    candidates.push({
      id: "dispatcher",
      name: "The Dispatcher",
      line: "You wrote it, hit send, and moved on to the next one.",
      because,
      metricIds: ["posts.total", "words.median"],
      score: 0.1,
    });
  }

  return candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))[0];
}
