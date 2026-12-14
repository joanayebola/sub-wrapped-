# Architecture

Subwrapped is one Next.js app (App Router) backed by Postgres. There is no separate worker: generation jobs are durable rows in the database, advanced in short leased "ticks" by whichever caller arrives first (the progress page, a post-response hook, or a cron sweep).

## Modules

```
src/
  proxy.ts                  Request pre-check: real 404s for bad ids, missing owner cookie, bad slugs
  app/                      Pages and route handlers (see "Routes")
  components/
    site/                   Header, footer, shared class names
    landing/ generate/      URL form, preview, confirm step, live progress
    player/                 Wrapped player (swipe, tap, keys, reduced motion), per-slide sharing
    slides/                 SlideCanvas: one component renders every slide for the browser AND for Satori PNGs
    report/                 Summary charts, import form, share manager, delete and regenerate
  lib/
    config/                 Env validation (Zod), reporting periods (year, quarter, month)
    security/               safeFetch (SSRF-safe HTTP), host and IP checks, owner cookie, rate limits
    substack/               SourceAdapter for Substack: Zod schemas, archive pagination, discovery
    services/               discover, report creation, page loaders
    jobs/                   Durable job engine (lease, fencing, checkpoint, backoff)
    analytics/              Metrics with provenance, topics, insights, personality, subscriber metrics
    story/                  Deterministic slide builder
    report/                 Assembles a report from posts; summary page catalogue
    share/                  Builds the frozen public payload for share links
    imports/                Subscriber CSV to aggregates
    cards/                  PNG rendering with next/og, logo inlining
    design/                 Slide themes and contrast maths
    events/                 Privacy-conscious product events
    db/                     postgres.js client and all SQL (repo.ts)
supabase/migrations/        Schema, RLS, Supabase grants
scripts/                    Local PGlite server, migration runner
```

## Request flow

1. **Discover** `POST /api/discover`: normalises the address (subdomain, custom domain, article or profile link), fetches the homepage through `safeFetch`, parses the `preloads` JSON for the `pub` object, upserts `publications`, returns a summary with the logo inlined as a data URL.
2. **Start** `POST /api/jobs`: sets the `sw_owner` cookie if missing, validates the period and timezone, creates a `generation_jobs` row (idempotent per owner, publication, period and timezone while one is running; a unique index settles races), and schedules a first tick with `after()`.
3. **Progress** `/generate/[jobId]`: the client polls `GET /api/jobs/[id]` and calls `POST /api/jobs/[id]/advance`. Each tick claims the lease, reads up to 15 archive pages or 8 seconds, upserts posts and a checkpoint (the cursor), and releases. The page shows the real stage, pages read and the date the crawl has reached. Refreshing resumes from the database.
4. **Build**: when the crawl passes the start of the period (or the archive ends), the report is built: metrics, insights, personality, slides. Stored in `wrapped_reports`, `report_metrics`, `report_insights`, `report_slides`.
5. **View** `/wrapped/[id]` (player), `/summary`, `/enhance` (subscriber import), `/share` (share links). Owner-only.
6. **Share** `POST /api/reports/[id]/share` freezes a public payload of chosen slides into `share_links`. `/w/[slug]` and its card and OG routes read only that payload.

## Durable jobs

`src/lib/jobs/engine.ts`

- **Lease and fencing.** `claimJob` sets `lease_owner` and `lease_expires_at` (45 s) atomically. Every write checks the lease owner, so a stalled worker cannot overwrite a newer one.
- **Checkpoint.** The archive cursor and counters live on the job row; any tick resumes from it.
- **Cache.** If the publication's archive was fetched in the last 6 hours and covers the period, the crawl is skipped.
- **Backoff.** A failed page sets a hold (`lease_expires_at` in the future with no owner) of `min(60, 5 × 2^(n−1))` seconds. Callers get `busy` and wait. After 5 consecutive failures, the job ends as `partial` with coverage recorded; it never claims completeness.
- **Limits.** 400 pages per job. Jobs older than a day are failed by the cron sweep.
- **Records.** Every page fetch is logged to `data_source_records` (status, item count, error reason, no content).
- **Cron.** `GET /api/cron/advance` (Bearer `CRON_SECRET`) resumes up to 10 abandoned jobs, expires stale ones, and once an hour purges expired caches, old reports and old events.

## Statistics and storytelling

- `lib/analytics/metrics.ts` turns normalised posts into a `MetricMap`. Each metric has `status` (available, partial, unavailable), `value` (null when unavailable, never zero-filled) and `provenance` (source, method, period, exact or estimated, dataset complete, shareable, sensitive).
- `lib/analytics/insights.ts` holds deterministic rules that only fire when their inputs exist.
- `lib/analytics/archetype.ts` holds the personality rules, documented in METRIC_DEFINITIONS.md.
- `lib/story/build-slides.ts` chooses slides from what is available. A slide is left out when its numbers aren't (for example no audio slide without podcasts, no topics slide without enough posts).
- No AI layer is built. Nothing in the core calls a model.

## Rendering

`SlideCanvas` is plain flexbox and inline styles so the same JSX renders in the browser (scaled with `ScaledSlide`) and in Satori via `next/og` for PNGs at 1080×1920, 1080×1350, 1080×1080 and 1200×630. Fonts are bundled from `src/assets/fonts`. Publication logos are fetched server-side from Substack's CDN only (allowlisted hosts, 2 MB cap) and inlined, so visitors' browsers never contact Substack.

## Data model

| Table | Purpose |
| --- | --- |
| `reporting_periods` | Period ids (`2026`, `2026-Q3`, `2026-07`) and bounds |
| `owners` | Anonymous owners: SHA-256 of the cookie token. Optional `user_id` link to Supabase Auth |
| `publications`, `authors` | Public metadata, with `metadata_fetched_at` and `archive_fetched_at` for freshness |
| `publication_posts`, `post_authors` | Post metadata only: title, subtitle, date, type, audience, word count, public counts, tags. No body text |
| `generation_jobs` | Durable job state, lease, checkpoint, coverage |
| `data_source_records` | Per-request log for provenance and debugging |
| `wrapped_reports` | One row per generation (Regenerate creates a new report). `schema_version` and `engine_version` record how it was built; `revision` increments when a subscriber import is added or removed; `archive_complete`, `period_complete` and `data_through` record freshness and coverage |
| `report_metrics`, `report_insights`, `report_slides` | Report contents with provenance |
| `analytics_imports` | Aggregates from a subscriber export. No emails, no rows |
| `share_links` | Slug, chosen slide ids, frozen public payload, revoked flag, view count |
| `product_events` | Funnel events with a fixed name list (CHECK constraint) |
| `rate_limits` | Counters keyed by bucket and hashed IP |

RLS is enabled on every table with no policies for `anon`, so the database is not reachable from the browser with Supabase's public key. The app connects server-side. A second migration grants signed-in Supabase users read access to their own reports, for an optional future account feature.

## Routes

| Route | Access |
| --- | --- |
| `/`, `/faq`, `/privacy`, `/terms` | Public, static |
| `/generate` | Public: discover and confirm |
| `/generate/[jobId]`, `/wrapped/[id]`, `/wrapped/[id]/summary`, `/enhance`, `/share` | Owner only. The proxy returns a real 404 without an owner cookie; the page returns not found if the cookie doesn't own the record |
| `/w/[slug]` | Public, `noindex`. Reads only the frozen share payload |
| `/api/cards/[reportId]/[slideId]` | Owner only, `no-store` |
| `/api/public/[slug]/cards/[slideId]` | Public, from the share payload, cached 5 minutes |

## Next.js notes

This project uses Next.js 16 with `cacheComponents`. Request-time data is read inside `<Suspense>`, so pages stream with status 200 before `notFound()` can run. `src/proxy.ts` (the renamed middleware) checks ids, slugs and the owner cookie before rendering, so most missing pages return a real 404. A well-formed id that the cookie doesn't own still renders the not-found page with `noindex` but status 200. That is a framework limitation, and the page reveals nothing.
