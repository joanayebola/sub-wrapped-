# Subwrapped

A year in review for Substack writers. Paste a publication address and Subwrapped reads its public archive, works out what the writer published in a chosen period (a year, a quarter or a month), and turns it into a short story of slides, a summary page and shareable image cards.

Subwrapped is independent and is not affiliated with Substack.

- Free, and no account needed. Ownership of a report is a random cookie.
- Real data only. Every number comes from Substack's public archive or from a subscriber export the writer uploads. Numbers that can't be worked out are shown as unavailable, never as zero.
- Private numbers stay private. Subscriber figures from an import are kept out of share links unless the owner chooses to include them, and raw subscriber rows are never stored.

## Quick start

Needs Node 22 or newer.

```bash
npm install
cp .env.example .env.local      # then fill in the values
npm run db:dev                  # local Postgres (PGlite) on port 54329, in another terminal
npm run db:migrate
npm run dev                     # http://localhost:3000
```

Generating a report fetches live data from Substack, so the machine needs outbound HTTPS access to `*.substack.com` and to the custom domains of the publications you try.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: unit tests plus integration tests against an in-process Postgres (PGlite) |
| `npm run test:e2e` | Playwright on a mobile and a desktop browser, against `npm start`. Tests tagged `@network` use a real publication; skip them with `--grep-invert @network` |
| `npm run db:dev` | Local Postgres-compatible server (PGlite) in `.data/pglite` |
| `npm run db:migrate` | Applies `db/migrations/*.sql` to `MIGRATION_DATABASE_URL`, `DATABASE_URL_UNPOOLED` or `DATABASE_URL`, reading `.env.local` if none is set |
| `npm run check` | Lint, typecheck and unit tests |

## Documentation

| Document | Contents |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Modules, request flow, durable jobs, database |
| [DATA_SOURCES.md](DATA_SOURCES.md) | What Substack exposes publicly, verified against live publications |
| [METRIC_DEFINITIONS.md](METRIC_DEFINITIONS.md) | Every statistic, how it is calculated, exact or estimated, and the personality rules |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Site and slide design rules, colours with contrast ratios, type, motion |
| [SECURITY.md](SECURITY.md) | Outbound fetch protection, ownership, sharing, imports, retention |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Vercel and Neon setup, environment variables, cron |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Phases, what is done and verified, what isn't |

## Stack

Next.js 16 (App Router, Cache Components), TypeScript (strict), Tailwind CSS 4, Framer Motion, Recharts, Zod, Postgres (Neon in production, PGlite locally) via postgres.js, `next/og` (Satori and Resvg) for image cards, PapaParse, Vitest and Playwright.
