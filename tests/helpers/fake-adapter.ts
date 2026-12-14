import type { SourceAdapter } from "@/lib/substack/adapter";
import { parseArchiveResponse } from "@/lib/substack/parse";
import { ArchiveError, type ArchivePage, type PublicationInfo } from "@/lib/substack/types";
import { fixtureJson } from "./fixtures";

export const SIMON_PUB: PublicationInfo = {
  externalId: "1173386",
  name: "Simon Willison’s Newsletter",
  subdomain: "simonw",
  customDomain: null,
  baseUrl: "https://simonw.substack.com",
  hostname: "simonw.substack.com",
  tagline: "AI, LLMs, web engineering, open source, data science, Datasette, SQLite, Python and more",
  logoUrl: null,
  authorName: "Simon Willison",
  authorHandle: "simonw",
  authorPhotoUrl: null,
  createdAt: "2022-11-04T01:49:24.792Z",
  firstPostDate: "2022-11-04T01:49:24.792Z",
  contributors: [{ name: "Simon Willison", role: "admin" }],
  brandColor: "#45d800",
  language: "en",
  podcastEnabled: false,
  paymentsEnabled: false,
};

/**
 * Serves the captured Simon Willison archive pages by cursor, like the real
 * endpoint. `failOn` makes chosen calls throw, to exercise retries.
 */
export class FixtureAdapter implements SourceAdapter {
  readonly id = "fixture";
  calls = 0;
  private pages: ArchivePage[];
  constructor(
    private opts: { failOn?: (call: number, cursor: string | null) => ArchiveError | null; pageCount?: number } = {},
  ) {
    const count = opts.pageCount ?? 3;
    this.pages = Array.from({ length: count }, (_, i) => {
      const parsed = parseArchiveResponse(fixtureJson(`simonw-archive-page${i + 1}.json`), SIMON_PUB.baseUrl);
      return { posts: parsed.posts, nextCursor: parsed.nextCursor, rawCount: parsed.rawCount, skipped: parsed.skipped, endOfArchive: false };
    });
  }
  async discover(): Promise<PublicationInfo> {
    return SIMON_PUB;
  }
  async fetchArchivePage(_base: string, cursor: string | null): Promise<ArchivePage> {
    this.calls++;
    const err = this.opts.failOn?.(this.calls, cursor);
    if (err) throw err;
    const idx = cursor === null ? 0 : this.pages.findIndex((p, i) => i > 0 && this.pages[i - 1].nextCursor === cursor);
    if (idx < 0) throw new ArchiveError("unknown cursor", false);
    return this.pages[idx];
  }
}
