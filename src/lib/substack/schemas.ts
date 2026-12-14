import { z } from "zod";

/**
 * Zod schemas for Substack's public JSON. Every optional field uses `.catch`,
 * so one malformed field marks that value unavailable instead of failing the
 * whole post. Unknown extra fields are ignored.
 */

const nullableString = z.string().nullable().optional().catch(null);
const nullableCount = z.number().finite().nonnegative().nullable().optional().catch(null);

export const RawBylineSchema = z
  .object({
    id: z.union([z.number(), z.string()]).transform(String),
    name: z.string().catch(""),
    handle: nullableString,
  })
  .loose();

export const RawPostSchema = z
  .object({
    id: z.union([z.number(), z.string()]).transform(String),
    slug: z.string().min(1),
    canonical_url: nullableString,
    title: z.string().catch(""),
    subtitle: nullableString,
    description: nullableString,
    post_date: z.string().nullable().optional().catch(null),
    type: z.string().nullable().optional().catch(null),
    audience: z.string().nullable().optional().catch(null),
    wordcount: nullableCount,
    reaction_count: nullableCount,
    comment_count: nullableCount,
    restacks: nullableCount,
    podcast_duration: nullableCount,
    publishedBylines: z.array(RawBylineSchema).optional().catch([]),
    postTags: z
      .array(z.object({ name: z.string() }).loose())
      .optional()
      .catch([]),
    section_name: nullableString,
  })
  .loose();

export type RawPost = z.infer<typeof RawPostSchema>;

export const RawArchiveResponseSchema = z.union([
  // Current shape (verified December 2026)
  z.object({ posts: z.array(z.unknown()), nextCursor: z.string().nullable().optional() }).loose(),
  // Legacy shape: a bare array (offset pagination). Kept so a rollback does not break us.
  z.array(z.unknown()),
]);

export const RawPubSchema = z
  .object({
    id: z.union([z.number(), z.string()]).transform(String),
    name: z.string().min(1),
    subdomain: nullableString,
    custom_domain: nullableString,
    base_url: nullableString,
    hero_text: nullableString,
    logo_url: nullableString,
    author_name: nullableString,
    author_handle: nullableString,
    author_photo_url: nullableString,
    created_at: nullableString,
    first_post_date: nullableString,
    language: nullableString,
    payments_state: nullableString,
    podcast_enabled: z.boolean().nullable().optional().catch(null),
    theme_var_background_pop: nullableString,
    contributors: z
      .array(z.object({ name: z.string().catch(""), role: nullableString }).loose())
      .optional()
      .catch([]),
  })
  .loose();

export type RawPub = z.infer<typeof RawPubSchema>;

export const RawProfileSchema = z
  .object({
    handle: z.string().optional(),
    primaryPublication: z
      .object({ subdomain: nullableString, custom_domain: nullableString, name: nullableString })
      .loose()
      .nullable()
      .optional(),
  })
  .loose();
