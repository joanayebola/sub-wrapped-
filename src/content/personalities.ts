/** Plain-language version of the rules in src/lib/analytics/archetype.ts. Keep in sync. */
export const PERSONALITY_RULES: Array<{ name: string; rule: string }> = [
  { name: "The Prolific Publisher", rule: "Three or more posts a week on average. Ranks above the others when it applies, because it is the rarest." },
  { name: "The Deep Diver", rule: "A typical (median) written post of 2,500 words or more, and at least half your posts are written rather than audio or video." },
  { name: "The Consistent Creator", rule: "At least 12 weeks in a row with a post, or a streak covering 60% or more of the weeks so far." },
  { name: "The Thought Provoker", rule: "Ten or more comments per post on average, and at least 35 comments for every 100 likes." },
  { name: "The Broadcaster", rule: "40% or more of your posts are podcasts or videos." },
  { name: "The Curious Mind", rule: "Five or more recurring topics, none in more than 20% of posts, from at least 12 posts." },
  { name: "The Essayist", rule: "A typical written post of 1,200 to 2,499 words, and at least 60% of posts written." },
  { name: "The Dispatcher", rule: "The fallback when none of the others apply." },
];
