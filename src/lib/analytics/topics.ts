import type { NormalizedPost } from "@/lib/substack/types";
import { CasingTracker, isMeaningful, tokenize } from "./text";

export interface Topic {
  label: string;
  /** Number of posts the topic appears in. */
  posts: number;
  share: number;
  source: "tag" | "keyword";
}

export interface HeadlineWord {
  word: string;
  posts: number;
}

/** Tags that describe a format rather than a subject. */
const FORMAT_TAGS = new Set(
  `podcast podcasts episode episodes video videos read listen watch newsletter audio thread threads open-thread mailbag links
link-roundup roundup weekly announcement announcements news update updates misc miscellaneous general uncategorized essay essays
blog post posts free paid paywalled subscribers interview interviews q&a ama transcript transcripts guest guest-post`.split(/\s+/),
);

function tagKey(tag: string) {
  return tag.trim().toLowerCase().replace(/\s+/g, "-");
}

/**
 * Topic method, chosen per publication and stated on the slide:
 * 1. Publisher tags, when at least 30% of posts are tagged and three or more
 *    subject tags cover two or more posts each.
 * 2. Otherwise, recurring words and two-word phrases from titles and subtitles,
 *    counted by how many posts use them (not raw frequency).
 */
export function analyzeTopics(posts: NormalizedPost[], publicationName: string, limit = 6): { topics: Topic[]; method: "tags" | "headlines" | "none"; headlineWords: HeadlineWord[] } {
  const total = posts.length;
  const headlineWords = headlineKeywords(posts, publicationName, 12).unigrams;
  if (total < 3) return { topics: [], method: "none", headlineWords };

  // 1. Tags
  const tagged = posts.filter((p) => p.tags.length > 0).length;
  const tagCounts = new Map<string, { label: string; posts: number }>();
  for (const p of posts) {
    const seen = new Set<string>();
    for (const t of p.tags) {
      const k = tagKey(t);
      if (FORMAT_TAGS.has(k) || seen.has(k)) continue;
      seen.add(k);
      const cur = tagCounts.get(k) ?? { label: t.trim(), posts: 0 };
      cur.posts++;
      tagCounts.set(k, cur);
    }
  }
  const tagTopics = [...tagCounts.values()].filter((t) => t.posts >= 2).sort((a, b) => b.posts - a.posts || a.label.localeCompare(b.label));
  if (tagged / total >= 0.3 && tagTopics.length >= 3) {
    return {
      method: "tags",
      headlineWords,
      topics: tagTopics.slice(0, limit).map((t) => ({ label: t.label, posts: t.posts, share: t.posts / total, source: "tag" })),
    };
  }

  // 2. Headline keywords
  const { phrases } = headlineKeywords(posts, publicationName, limit);
  if (phrases.length >= 3) {
    return {
      method: "headlines",
      headlineWords,
      topics: phrases.map((p) => ({ label: p.word, posts: p.posts, share: p.posts / total, source: "keyword" })),
    };
  }
  return { topics: [], method: "none", headlineWords };
}

export function headlineKeywords(posts: NormalizedPost[], publicationName: string, limit: number): { unigrams: HeadlineWord[]; phrases: HeadlineWord[] } {
  const extraStop = new Set(tokenize(publicationName));
  const casing = new CasingTracker();
  const uni = new Map<string, number>();
  const bi = new Map<string, number>();
  for (const p of posts) {
    const text = `${p.title}. ${p.subtitle ?? ""}`;
    casing.observe(text);
    const seenU = new Set<string>();
    const seenB = new Set<string>();
    // Split on sentence punctuation so bigrams don't cross clauses.
    for (const clause of text.split(/[.:;!?—–|()"“”]+/)) {
      const toks = tokenize(clause);
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (isMeaningful(t, extraStop)) seenU.add(t);
        const n = toks[i + 1];
        if (n && isMeaningful(t, extraStop) && isMeaningful(n, extraStop)) seenB.add(`${t} ${n}`);
      }
    }
    seenU.forEach((t) => uni.set(t, (uni.get(t) ?? 0) + 1));
    seenB.forEach((t) => bi.set(t, (bi.get(t) ?? 0) + 1));
  }
  const byCount = (a: [string, number], b: [string, number]) => b[1] - a[1] || a[0].localeCompare(b[0]);
  const unigrams = [...uni.entries()]
    .filter(([, c]) => c >= 2)
    .sort(byCount)
    .slice(0, limit)
    .map(([w, c]) => ({ word: casing.display(w), posts: c }));

  // Phrases: strong bigrams first, then unigrams not already covered by a chosen bigram.
  const chosen: HeadlineWord[] = [];
  const covered = new Set<string>();
  for (const [w, c] of [...bi.entries()].filter(([, c]) => c >= 2).sort(byCount)) {
    if (chosen.length >= Math.ceil(limit / 2)) break;
    chosen.push({ word: casing.display(w), posts: c });
    w.split(" ").forEach((x) => covered.add(x));
  }
  for (const [w, c] of [...uni.entries()].filter(([, c]) => c >= 2).sort(byCount)) {
    if (chosen.length >= limit) break;
    if (covered.has(w)) continue;
    chosen.push({ word: casing.display(w), posts: c });
  }
  chosen.sort((a, b) => b.posts - a.posts || a.word.localeCompare(b.word));
  return { unigrams, phrases: chosen };
}
