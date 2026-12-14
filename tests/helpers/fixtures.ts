import fs from "node:fs";
import path from "node:path";
import { parseArchiveResponse } from "@/lib/substack/parse";
import type { NormalizedPost } from "@/lib/substack/types";

export const FIXTURE_DIR = path.resolve(__dirname, "../fixtures/substack");

export function readFixture(name: string): string {
  return fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8");
}

export function fixtureJson(name: string): unknown {
  return JSON.parse(readFixture(name));
}

/** All posts from the captured Simon Willison archive pages (real data, December 2026). */
export function simonPosts(): NormalizedPost[] {
  return [1, 2, 3].flatMap((i) => parseArchiveResponse(fixtureJson(`simonw-archive-page${i}.json`), "https://simonw.substack.com").posts);
}

let seq = 0;
export function makePost(over: Partial<NormalizedPost> = {}): NormalizedPost {
  seq++;
  return {
    externalId: String(1000 + seq),
    slug: `post-${seq}`,
    url: `https://example.substack.com/p/post-${seq}`,
    title: `Post ${seq}`,
    subtitle: null,
    publishedAt: "2026-03-04T15:00:00.000Z",
    type: "newsletter",
    audience: "everyone",
    wordcount: 1000,
    reactionCount: 10,
    commentCount: 2,
    restackCount: 1,
    podcastDurationSec: null,
    bylines: [{ id: "1", name: "Ada Writer", handle: "ada" }],
    tags: [],
    section: null,
    ...over,
  };
}
