import { RawArchiveResponseSchema, RawPostSchema, RawPubSchema, type RawPost } from "./schemas";
import type { Audience, NormalizedPost, PostType, PublicationInfo } from "./types";

const POST_TYPES: Record<string, PostType> = {
  newsletter: "newsletter",
  podcast: "podcast",
  video: "video",
  thread: "thread",
};

const AUDIENCES: Record<string, Audience> = {
  everyone: "everyone",
  only_free: "subscribers",
  only_subscribers: "subscribers",
  only_paid: "paid",
  founding: "founding",
};

/** Collapses whitespace and strips control characters from untrusted text. */
export function cleanText(value: string | null | undefined, max = 500): string | null {
  if (!value) return null;
  const s = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return s ? s.slice(0, max) : null;
}

function safeCount(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function isoOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function normalizePost(raw: RawPost, baseUrl: string): NormalizedPost | null {
  const publishedAt = isoOrNull(raw.post_date);
  if (!publishedAt) return null; // drafts or malformed entries: counted as skipped by the caller
  const canonical = raw.canonical_url && /^https?:\/\//.test(raw.canonical_url) ? raw.canonical_url : `${baseUrl}/p/${raw.slug}`;
  return {
    externalId: raw.id,
    slug: raw.slug.slice(0, 300),
    url: canonical.slice(0, 1000),
    title: cleanText(raw.title, 300) ?? "Untitled post",
    subtitle: cleanText(raw.subtitle ?? raw.description, 400),
    publishedAt,
    type: POST_TYPES[raw.type ?? ""] ?? "other",
    audience: AUDIENCES[raw.audience ?? ""] ?? "unknown",
    wordcount: safeCount(raw.wordcount),
    reactionCount: safeCount(raw.reaction_count),
    commentCount: safeCount(raw.comment_count),
    restackCount: safeCount(raw.restacks),
    podcastDurationSec: typeof raw.podcast_duration === "number" && raw.podcast_duration > 0 ? Math.round(raw.podcast_duration) : null,
    bylines: (raw.publishedBylines ?? [])
      .filter((b) => b.name)
      .map((b) => ({ id: b.id, name: cleanText(b.name, 120) ?? "", handle: cleanText(b.handle, 80) }))
      .slice(0, 20),
    tags: Array.from(new Set((raw.postTags ?? []).map((t) => cleanText(t.name, 60)).filter((t): t is string => !!t))).slice(0, 20),
    section: cleanText(raw.section_name, 120),
  };
}

export interface ParsedArchive {
  posts: NormalizedPost[];
  nextCursor: string | null;
  rawCount: number;
  skipped: number;
  legacyShape: boolean;
}

export function parseArchiveResponse(json: unknown, baseUrl: string): ParsedArchive {
  const parsed = RawArchiveResponseSchema.safeParse(json);
  if (!parsed.success) throw new Error("Unrecognised archive response shape");
  const legacyShape = Array.isArray(parsed.data);
  const items = Array.isArray(parsed.data) ? parsed.data : parsed.data.posts;
  const nextCursor = Array.isArray(parsed.data) ? null : (parsed.data.nextCursor ?? null);
  const posts: NormalizedPost[] = [];
  let skipped = 0;
  for (const item of items) {
    const raw = RawPostSchema.safeParse(item);
    const post = raw.success ? normalizePost(raw.data, baseUrl) : null;
    if (post) posts.push(post);
    else skipped++;
  }
  return { posts, nextCursor, rawCount: items.length, skipped, legacyShape };
}

/** Extracts the `preloads-json` blob that Substack embeds on publication pages. */
export function extractPreloads(html: string): Record<string, unknown> | null {
  const m = /<script[^>]*\bid=["']preloads-json["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!m) return null;
  try {
    let data: unknown = JSON.parse(m[1]);
    if (typeof data === "string") data = JSON.parse(data);
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const HEX = /^#[0-9a-f]{6}$/i;

function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parsePublication(preloads: Record<string, unknown>, fallbackOrigin: string): PublicationInfo | null {
  const pub = RawPubSchema.safeParse(preloads.pub);
  if (!pub.success) return null;
  const p = pub.data;
  const base = safeHttpsUrl(p.base_url) ?? fallbackOrigin;
  const baseUrl = new URL(base).origin;
  return {
    externalId: p.id,
    name: cleanText(p.name, 200) ?? "Untitled publication",
    subdomain: p.subdomain ?? null,
    customDomain: p.custom_domain ?? null,
    baseUrl,
    hostname: new URL(baseUrl).hostname,
    tagline: cleanText(p.hero_text, 400),
    logoUrl: safeHttpsUrl(p.logo_url),
    authorName: cleanText(p.author_name, 120),
    authorHandle: cleanText(p.author_handle, 80),
    authorPhotoUrl: safeHttpsUrl(p.author_photo_url),
    createdAt: isoOrNull(p.created_at),
    firstPostDate: isoOrNull(p.first_post_date),
    contributors: (p.contributors ?? [])
      .map((c) => ({ name: cleanText(c.name, 120) ?? "", role: cleanText(c.role, 40) }))
      .filter((c) => c.name)
      .slice(0, 50),
    brandColor: p.theme_var_background_pop && HEX.test(p.theme_var_background_pop) ? p.theme_var_background_pop.toLowerCase() : null,
    language: cleanText(p.language, 10),
    podcastEnabled: p.podcast_enabled === true,
    paymentsEnabled: p.payments_state === "enabled",
  };
}
