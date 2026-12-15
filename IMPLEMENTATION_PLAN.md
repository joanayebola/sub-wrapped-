# Implementation plan and status

Status is stated as built and tested, built but not separately tested, or not built. Nothing is marked done unless it runs.

## Phase 1: research

**Built.**

- Substack's public endpoints were probed against 11 live publications. The findings are in DATA_SOURCES.md: cursor pagination, the paywalled word-count semantics, podcast transcripts, and rate limiting.
- The design kit was read, and its rules are recorded in DESIGN_SYSTEM.md.

## Phase 2: foundations

**Built and tested.**

- **Configuration.** Next.js 16 app, strict TypeScript, Tailwind 4, Zod-validated environment.
- **Outbound safety.** `safeFetch` blocks SSRF and DNS rebinding and enforces redirect, size, timeout and content-type limits (64 unit tests).
- **Substack adapter.** Discovery from any address form, archive pagination with loop detection, and Zod parsing tolerant of unknown fields. Tested against recorded fixtures from real publications.
- **Database.** Postgres schema with RLS on every table. Migrations run on any Postgres: Neon in production, PGlite locally and in tests.
- **Durable jobs.** Lease, fencing, checkpoint, archive cache, backoff with a lease hold, partial completion, and cron resume (integration tests).

## Phase 3: statistics and story

**Built and tested.**

- **Metrics.** Every metric carries provenance, unavailable values are null, and partial data is labelled. Tests cover timezone boundaries, quarters and months, deduplication, threads, streaks, word counts and multiple authors.
- **Analysis.** Topics (tags or headline keywords), deterministic insights, and personality rules with stated thresholds.
- **Slides.** The slide builder includes only slides whose numbers exist. Slides render in the browser and as PNGs in 4 formats; tests render every slide in every format and check the dimensions.

## Phase 4 and 5: product

**Built and tested** (Playwright e2e on mobile and desktop):

- Landing, FAQ, privacy and terms pages.
- Discover and confirm, with period and timezone pickers.
- Live progress driven by real job stages.
- The player: swipe, tap, keyboard, progress, replay, reduced motion, and per-slide download and share.
- The summary page with provenance and charts.
- Subscriber import (preview, then apply, then delete).
- Share links: private slides are opt-in; links can be revoked; the public page has OG images.
- Delete and regenerate.
- Ownership by cookie, with strangers blocked.

## Phase 6 and 7: hardening and verification

**Built and tested.**

- Rate limits stored in Postgres, origin checks, and retention purges.
- Privacy-conscious funnel events, including referrals from shared pages.

**Real-publication sweep.** Every report completed:

| Publication | Posts in 2026 | Notes |
| --- | --- | --- |
| The Free Press | 2,546 | 103 archive pages, after adding pacing and backoff |
| Letters from an American | 861 | |
| Slow Boring | 644 | |
| Paul Krugman | 404 | |
| Marcus on AI | 215 | |
| Astral Codex Ten | 214 | |
| Noahpinion | 185 | |
| Simon Willison | 50 | |
| Dwarkesh | 49 | |
| Lenny's Newsletter | 39 | |
| One Useful Thing | 17 | |

Unknown publications and non-Substack sites return clear messages.

## Not built

- **AI layer.** No model is called anywhere. The deterministic engine does everything the product shows, so nothing depends on AI. If one is added, it should only rephrase existing insights, take only public metrics (never subscriber data), and treat publication text as untrusted.
- **Accounts.** Ownership is cookie-only. Clearing cookies loses access to reports (the FAQ says so). The schema has `owners.user_id` reserved for accounts.
- **Views, open rate and revenue.** There is no verified public source or export format, so these are not calculated (see DATA_SOURCES.md).
- **Content-Security-Policy.** Not configured yet; see SECURITY.md.

## Known limitations

- **Unowned ids.** A well-formed id the visitor doesn't own renders "Nothing here" with status 200 (`noindex`), because of how Next.js streaming sets status codes. Malformed ids and visitors without the ownership cookie get a real 404 from `src/proxy.ts`.
- **Undocumented endpoints.** Substack's endpoints are undocumented and can change. Schema drift fails a job with a clear message instead of producing wrong numbers.
- **Public counts.** Likes, comments and restacks are counts at generation time.
- **Podcast episodes.** Some publications' podcast episodes aren't in the public archive, so they get no audio slide.

## Next steps

1. Add optional sign-in (for example Neon Auth or email magic links), so reports survive cleared cookies and move across devices.
2. Add a nonce-based Content-Security-Policy.
3. Optionally, add the AI phrasing layer described above, behind a flag.
