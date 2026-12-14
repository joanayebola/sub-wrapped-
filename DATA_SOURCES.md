# Data sources

Everything in this document was checked against live responses on 14 December 2026, unless a section says otherwise. Publications tested:

| Publication | Address | Why it was chosen |
| --- | --- | --- |
| Marcus on AI | garymarcus.substack.com | Standard subdomain; mixes free, subscriber-only and paid posts |
| Lenny's Newsletter | www.lennysnewsletter.com | Custom domain, large archive. Podcast enabled, but the episodes are not in the `/archive` feed (0 `podcast` posts in 2026), so its report shows no audio slide |
| Slow Boring | www.slowboring.com | Custom domain, several authors, 81% paid posts, 644 posts in 2026 |
| Dwarkesh Podcast | www.dwarkesh.com | Podcast-first publication |
| Letters from an American | heathercoxrichardson.substack.com | Very large archive (861 posts in 2026), audio and video |
| Simon Willison's Newsletter | simonw.substack.com | Small, all-free, heavy use of tags |
| Astral Codex Ten, Noahpinion, One Useful Thing, The Free Press | custom domains | Article pages, RSS and archive on custom domains |

The prober scripts were throwaway; the production adapter (`src/lib/substack/`) re-implements what is described here, and `tests/fixtures/substack/` holds trimmed real responses.

## Source 1: archive API (primary)

`GET {publication}/api/v1/archive?sort=new&limit=25[&cursor=…]`

Works on `*.substack.com` and on custom domains (the custom domain serves the same API).

**Response shape** (changed from the older, widely documented shape):

```json
{ "posts": [ … ], "nextCursor": "eyJwb3N0X2RhdGUiOiIyMDI2LTExLTA1VDE3OjEzOjQ3LjAxNTYzNloifQ==" }
```

**Pagination**

- `offset` is now rejected with `400 {"errors":[{"param":"offset","msg":"Invalid value"}]}` for every value we tried, including `0`.
- `limit` above 25 is rejected (`50` and `100` return 400). Pages hold 25 posts.
- Pagination is cursor-based. Pass `nextCursor` back as `cursor`. The cursor is base64 of `{"post_date": "<ISO date>"}`, so pages must be walked in order; they cannot be fetched in parallel.
- Pages run newest to oldest. We stop when the oldest post on a page predates the reporting period, or when `nextCursor` is missing (start of archive).
- `nextCursor=` (the response key name) is silently ignored and returns page one again. The adapter guards against this by refusing to accept a page whose newest post is not older than the previous page's oldest (loop detection).

**Speed and limits.** 35 sequential pages (861 posts) took 8.8 s, and about 120 requests during research drew no 429s or rate-limit headers (`x-ratelimit-*`, `retry-after`). A full crawl of The Free Press (103 pages, 2,546 posts in 2026) without pacing **did** draw `429 Too Many Requests` after roughly 90 rapid pages. Responses come through Cloudflare (`server: cloudflare`, `cf-cache-status`) with `x-served-by: Substack`. Substack publishes no limit, so the adapter is deliberately polite:

- One request at a time per publication (cursor pages are sequential anyway), with 200 ms between pages.
- At most 4 concurrent requests per host per server instance; 10 s timeout per request.
- 429 and 5xx are retried twice in-request with exponential backoff and jitter, honouring `Retry-After` (capped at 4 s).
- If a page still fails, the job releases its lease and holds for `min(60, 5 × 2^(n−1))` seconds before trying again. After 5 consecutive failures the job finishes as **partial**, never as complete, and the report says which part of the period is covered.

With this pacing the same Free Press crawl completed (103 pages, 0 errors).

**Fields per post** (every field checked across all seven publications; "always" means no nulls in the 2026 sample)

| Field | Present | Notes |
| --- | --- | --- |
| `id` | always | Stable numeric post ID. Used for deduplication. |
| `slug`, `canonical_url` | always | |
| `title`, `subtitle`, `description` | title always; others often empty | |
| `post_date` | always | ISO 8601 UTC. The publish time, not the last edit. |
| `updated_at` | `/posts` endpoint only | Not in `/archive`. |
| `type` | always | `newsletter`, `podcast`, `thread` (discussion thread). `video` was not seen in 2026 but is a known value; the adapter keeps any unknown value as `other`. |
| `audience` | always | `everyone`, `only_subscribers` (free sign-in), `only_paid`, `founding`. |
| `wordcount` | always | **Substack's own count of the full post, including paywalled sections.** See below. |
| `reaction_count` | always | Public like count at fetch time. `reactions` holds per-emoji counts. |
| `comment_count`, `child_comment_count` | always | Public comment count at fetch time. |
| `restacks` | always | Public restack count at fetch time. |
| `publishedBylines[]` | always | `id`, `name`, `handle`, `photo_url`. Several bylines on co-written posts. |
| `postTags[]` | often empty | Publisher-assigned tags (`name`, `slug`). Simon Willison tags 48 of 50 posts; Gary Marcus tags none. |
| `section_name` | sometimes | Publication sections, e.g. "Evening Edition". |
| `podcast_duration` | podcast posts | Seconds, float. |
| `truncated_body_text` | always | Short plain-text preview (5 to 50 words). |
| `body_html` | **not in `/archive`** | Only from `/api/v1/posts/{slug}`, and truncated at the paywall. |

**Does `wordcount` include paywalled text?** Yes. Checked by fetching the single-post endpoint:

| Post audience | `wordcount` | Words visible in public `body_html` |
| --- | --- | --- |
| everyone | 349 | 354 (difference is captions and buttons) |
| only_subscribers | 736 | 198 |
| only_paid | 1,268 | 376 |

The full-length word count is metadata that Substack itself publishes on the public archive. Subwrapped reads that number; it never reads, stores or reconstructs paywalled text. The metric is labelled "words published (as counted by Substack)". If a post has no `wordcount`, its accessible text is **not** substituted silently: the metric is marked partial and the excluded posts are counted.

**Podcast `wordcount` includes transcripts.** A Slow Boring podcast with a 12-minute file reports 12,512 words. Word metrics therefore count **written posts only** (`type = newsletter`). Podcasts are counted as posts and contribute listening time through `podcast_duration`.

## Source 2: publication metadata (homepage preloads)

`GET {publication}/` returns HTML containing `<script type="application/json" id="preloads-json" nonce="…">…</script>`. The `pub` object holds:

| Field | Example (Lenny's Newsletter) | Used for |
| --- | --- | --- |
| `id`, `name`, `subdomain`, `custom_domain`, `base_url` | `10845`, `Lenny's Newsletter`, `lenny`, `www.lennysnewsletter.com` | Identity |
| `hero_text` | the tagline | Confirmation screen |
| `logo_url`, `cover_photo_url` | substackcdn.com URLs | Slides and cards |
| `author_name`, `author_photo_url`, `author_id`, `author_handle` | | Intro slide |
| `contributors[]` | names and roles | Multi-author note |
| `created_at`, `first_post_date` | `2019-06-01`, `2019-06-14` | Anniversary and milestones |
| `theme_var_background_pop` | `#f47c55` | Brand accent; used only if it passes the contrast check |
| `type`, `language`, `payments_state`, `podcast_enabled` | | Content-type handling |
| `rankingDetail`, `freeSubscriberCountOrderOfMagnitude` | "Tens of thousands of paid subscribers", "208K+" | **Not used.** These are rounded brackets Substack shows publicly; they cannot support any growth or count metric. |

`GET {publication}/api/v1/publication` returns `403 Not authorized`; the preloads blob is the only public source for these fields.

Article pages (`/p/{slug}`) carry the same preloads blob with the same `pub` object, so an article URL resolves to its publication in one request.

## Source 3: single post

`GET {publication}/api/v1/posts/{slug}` returns the full post object, including `updated_at` and `body_html` truncated at the paywall. Unknown slugs return `404` JSON. **Not used during generation:** everything the metrics need is already in the archive. It is used only to resolve article URLs when the homepage cannot be read.

## Source 4: RSS

`GET {publication}/feed` returns RSS 2.0 with `content:encoded`, but **only the 20 most recent items** (Noahpinion: 13 Dec back to 9 Nov 2026). It cannot cover a year, so it is not used for statistics. The adapter uses its presence (`<link rel="alternate" type="application/rss+xml" href="/feed">`) as one signal that a custom domain is a Substack publication.

## Source 5: profiles

`GET https://substack.com/api/v1/user/{handle}/public_profile` returns `primaryPublication` (`subdomain`, `custom_domain`, `name`). It resolves `substack.com/@handle` URLs to the writer's main publication.

## URL forms accepted

| Input | Resolution |
| --- | --- |
| `name.substack.com`, with or without scheme or `www` | Publication directly |
| `https://name.substack.com/p/slug?utm_source=…` | Query and path stripped to the publication origin |
| `https://www.customdomain.com/…` | Fetched, then confirmed as Substack by the `preloads-json` blob, with `x-served-by: Substack` as a supporting signal |
| `https://open.substack.com/pub/name/p/slug` | Rewritten to `name.substack.com` without a request |
| `https://substack.com/@handle` and `substack.com/@handle/…` | Profile API, then the primary publication |
| `https://substack.com/home/post/p-123` | Rejected with a message asking for the publication's address; the numeric ID can't be resolved without a logged-in API |

Unknown subdomains fail DNS or return a non-publication page, which is reported as "We couldn't find a Substack publication at that address".

## Writer exports (private analytics)

Subwrapped never asks for a Substack password, cookie or token. Writers upload files they downloaded themselves.

**Verification status.** No logged-in Substack dashboard was available during development, so the column names below come from Ghost's open-source Substack migrators (`@tryghost/mg-substack-members-csv` 0.15.10 and `@tryghost/mg-substack` 2.9.0, read from the npm registry). Those tools parse real Substack exports in production. The parser fails loudly, before anything is stored, when the required columns are missing, and shows the writer a preview before import.

| Export | Where the writer gets it | Columns relied on | Status |
| --- | --- | --- | --- |
| Subscriber list (`email_list…csv`, the "signups" file) | Dashboard → Subscribers → Export, or Settings → Exports | `email`, `active_subscription`, `created_at`, `expiry`, `email_disabled` | **Supported** |
| Subscribers file with plan type | Same export | `email`, `type` (`free`, `paid`, `comp`, `gift`, `ios_app`), `stripe_connected_customer_id` | Supported for current plan mix only |
| `posts.csv` | Settings → Exports (zip) | `post_id`, `post_date`, `is_published`, `email_sent_at`, `type`, `audience`, `title`, `subtitle`, `podcast_url` | Not imported: it duplicates the public archive |
| Per-post `*.opens.csv`, `*.delivers.csv` | Settings → Exports (zip) | Third-party descriptions only | **Not supported**: no verified schema |
| Post views, open rate, revenue, traffic sources | Dashboard stats pages | No verified export format | **Not supported** |

What the subscriber export can and cannot establish:

- The export is a **snapshot of current subscribers**. People who unsubscribed are not in it.
- `created_at` per subscriber is real history, so "current subscribers who joined during 2026" is exact for that definition. It is a lower bound on gross sign-ups.
- Growth is labelled **estimated**: (joined during the period and still subscribed) ÷ (subscribed before the period and still subscribed). Churn is invisible, so this is growth among retained readers, not true net growth.
- Paid subscriber **growth** needs payment start dates, which are not in the verified columns. Only the current paid count is reported.
- Rows with addresses ending in `@deletion-request.substack.com` are excluded.
- E-mail addresses are read in memory to deduplicate rows, then discarded. Only monthly aggregate counts are stored.

## What each statistic can rest on

| Statistic | Source | Status |
| --- | --- | --- |
| Posts published, by type and month, weekday, hour | Archive `post_date`, `type` | Exact. Weekday and hour use the timezone the writer confirms. |
| Words published | Archive `wordcount`, written posts | Exact as reported by Substack; partial if any written post lacks a count |
| Reading time of everything published | Words ÷ 238 wpm | Estimate; not time spent by readers |
| Average and median length, longest and shortest post | Archive `wordcount` | Exact as reported |
| Active months, streaks, frequency, first and last post | Archive `post_date` | Exact |
| Free, subscriber-only and paid split | Archive `audience` | Exact |
| Topics | Publisher tags, plus keywords from titles and subtitles | Deterministic; method stated on the slide |
| Likes, comments, restacks; most-liked and most-discussed post | Archive counts | Exact public counts at generation time. Not readership. |
| Listening time | Archive `podcast_duration` | Exact as reported |
| Contributors | Archive `publishedBylines` | Exact |
| Anniversary, years on Substack | Preloads `created_at`, `first_post_date` | Exact |
| Current subscribers, current paid subscribers | Subscriber export | Exact at export time |
| Retained subscribers who joined in the period, best joining month | Subscriber export `created_at` | Exact for that definition |
| Subscriber growth % | Subscriber export | Estimated (churn unknown) |
| Views, open rate, revenue, revenue growth, acquisition sources, most-viewed post | none verified | **Not calculated** |
| Paid subscriber growth | none verified | **Not calculated** |
| Time readers actually spent reading | none | **Not calculated** |

## Access rules Subwrapped follows

- Public, unauthenticated endpoints only. No cookies are sent. No paywalled body text is read.
- Requests identify the client with a generic user agent (`SubwrappedBot/1.0 (+site URL)`).
- Private publications (those whose homepage requires a login) fail discovery with a clear message rather than a workaround.
- Responses are cached (publication archive: 6 hours) so repeat generations do not re-crawl.

## Known risks

- These are undocumented endpoints. The offset-to-cursor change shows they move. All parsing goes through Zod schemas in `src/lib/substack/schemas.ts` that accept unknown extra fields, mark individual missing fields as unavailable, and fail the job with a clear error, never fabricated data, if the shape changes fundamentally. The `SourceAdapter` interface isolates the rest of the app.
- Engagement counts change over time. Reports state the generation date.
