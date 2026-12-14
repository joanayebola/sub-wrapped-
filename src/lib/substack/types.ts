/** Normalised, source-independent shapes. Nothing outside src/lib/substack sees raw Substack JSON. */

export type PostType = "newsletter" | "podcast" | "video" | "thread" | "other";
export type Audience = "everyone" | "subscribers" | "paid" | "founding" | "unknown";

export interface Byline {
  id: string;
  name: string;
  handle: string | null;
}

export interface NormalizedPost {
  /** Source post id (stable). */
  externalId: string;
  slug: string;
  url: string;
  title: string;
  subtitle: string | null;
  /** ISO 8601 UTC publish time. */
  publishedAt: string;
  type: PostType;
  audience: Audience;
  /** Substack's own count of the full post; null when not reported. */
  wordcount: number | null;
  reactionCount: number | null;
  commentCount: number | null;
  restackCount: number | null;
  podcastDurationSec: number | null;
  bylines: Byline[];
  tags: string[];
  section: string | null;
}

export interface Contributor {
  name: string;
  role: string | null;
}

export interface PublicationInfo {
  /** Source publication id. */
  externalId: string;
  name: string;
  subdomain: string | null;
  customDomain: string | null;
  /** Origin used for API calls, e.g. https://www.lennysnewsletter.com */
  baseUrl: string;
  hostname: string;
  tagline: string | null;
  logoUrl: string | null;
  authorName: string | null;
  authorHandle: string | null;
  authorPhotoUrl: string | null;
  createdAt: string | null;
  firstPostDate: string | null;
  contributors: Contributor[];
  brandColor: string | null;
  language: string | null;
  podcastEnabled: boolean;
  paymentsEnabled: boolean;
}

export interface ArchivePage {
  posts: NormalizedPost[];
  nextCursor: string | null;
  /** Items in the raw page, including any skipped. */
  rawCount: number;
  /** Items that could not be used (for example a missing publish date). */
  skipped: number;
  /** True only when the source says there is nothing older. */
  endOfArchive: boolean;
}

export type DiscoveryErrorCode =
  | "invalid_url"
  | "not_found"
  | "not_substack"
  | "private_publication"
  | "unreachable"
  | "blocked"
  | "unsupported";

export class DiscoveryError extends Error {
  constructor(
    public readonly code: DiscoveryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DiscoveryError";
  }
}

export class ArchiveError extends Error {
  constructor(
    message: string,
    public readonly transient: boolean,
    /** Short machine-readable cause, recorded with the fetch (never shown to users). */
    public readonly reason: string = transient ? "transient" : "permanent",
  ) {
    super(message);
    this.name = "ArchiveError";
  }
}
