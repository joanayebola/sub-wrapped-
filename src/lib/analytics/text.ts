/** Tokenisation and stopwords for headline keyword analysis. English-first; other languages degrade gracefully. */

export const STOPWORDS = new Set(
  `a about above after again against all also am an and any are aren't as at be because been before being below between both but by
can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have
haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's
its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't
she she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then there there's these they
they'd they'll they're they've this those through to too under until up very was wasn't we we'd we'll we're we've were weren't what
what's when when's where where's which while who who's whom why why's will with won't would wouldn't you you'd you'll you're you've your
yours yourself yourselves just get got gets getting make makes made making like really still even ever every much many way ways thing
things lot lots one two three four five six seven eight nine ten first second third last next new now today tonight yesterday tomorrow
week weekly weekend day days month months year years time times edition issue issues part notes note thoughts thought update updates
via vs versus re here's what's let's say says said see seen look looks take takes took go goes going gone come comes came big little
good great best better bad worst right left back well yes may might must shall need needs want wants know knows think thinks around
another ever since without within upon toward towards across along among behind beyond plus per de la le el en et un une der die das
und podcast episode ep video read listen watch open thread threads mailbag links roundup recap newsletter post posts substack chapter
`.split(/\s+/).filter(Boolean),
);

/** Lowercased word tokens, apostrophes kept inside words, numbers dropped. */
export function tokenize(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .match(/[\p{L}][\p{L}\p{M}'-]*[\p{L}\p{M}]|[\p{L}]/gu) ?? []
  ).map((t) => t.replace(/^'+|'+$/g, "").replace(/'s$/, ""));
}

export function isMeaningful(token: string, extraStop: Set<string>): boolean {
  return token.length >= 3 && !STOPWORDS.has(token) && !extraStop.has(token) && !/^\d+$/.test(token);
}

/** Records the most common original casing of each token, for display. */
export class CasingTracker {
  private counts = new Map<string, Map<string, number>>();
  observe(text: string) {
    for (const raw of text.replace(/[’‘]/g, "'").match(/[\p{L}][\p{L}\p{M}'-]*[\p{L}\p{M}]|[\p{L}]/gu) ?? []) {
      const word = raw.replace(/^'+|'+$/g, "").replace(/'s$/i, "");
      const key = word.toLowerCase();
      const m = this.counts.get(key) ?? new Map<string, number>();
      m.set(word, (m.get(word) ?? 0) + 1);
      this.counts.set(key, m);
    }
  }
  display(phrase: string): string {
    return phrase
      .split(" ")
      .map((w) => {
        const m = this.counts.get(w);
        if (!m) return w;
        // Prefer a non-sentence-start casing: if the word ever appears lowercase, use lowercase.
        if (m.has(w)) return w;
        let best = w;
        let n = -1;
        for (const [form, c] of m) {
          if (c > n) {
            best = form;
            n = c;
          }
        }
        return best;
      })
      .join(" ");
  }
}
