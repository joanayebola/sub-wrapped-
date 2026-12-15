# Deployment

Subwrapped is built for Vercel with a Neon Postgres database. It runs on any Node 22 host with any Postgres 15+, as long as something calls the cron route every minute.

## 1. Database (Neon)

Either way below gives you two connection strings:

- **Pooled** (the host contains `-pooler`), for the app: `DATABASE_URL`. The app uses `prepare: false`, so it works through Neon's PgBouncer pooler.
- **Direct** (no `-pooler`), for migrations.

Neon's strings already include `sslmode=require&channel_binding=require`; keep them as they are.

**Option A: through Vercel (simplest).** In the Vercel project, open **Storage**, add **Neon** from the Marketplace, and connect it to the project. Vercel then sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) for you. `npm run db:migrate` uses `DATABASE_URL_UNPOOLED` automatically.

**Option B: a Neon account of your own.**

1. Create a project at neon.tech. Pick the AWS region nearest your Vercel functions (Vercel's default is `iad1`, Washington D.C., so choose US East).
2. Under **Connect**, copy the connection string with **Connection pooling** on (for `DATABASE_URL`) and again with it off (for `MIGRATION_DATABASE_URL`).

**Apply migrations** from your machine, once now and again after any deploy that adds a file to `db/migrations/`:

```bash
MIGRATION_DATABASE_URL="postgresql://…direct…/neondb?sslmode=require&channel_binding=require" npm run db:migrate
```

With Option A, pull the variables first with `vercel env pull .env.local`, then run `npm run db:migrate`.

Migrations are idempotent and tracked in `schema_migrations`.

**Notes**

- The free plan suspends compute after 5 minutes idle. The first query after that waits about half a second while it wakes up; the app's 10 s connect timeout covers it.
- Leave Neon's Data API and Neon Auth off. The app connects server-side as the owner role and needs neither. With row-level security on and no policies, other roles can't read anything anyway.
- Preview deployments can use a Neon branch (a copy-on-write copy of the database), so testing never touches production data.

## 2. Vercel

1. Import the repository. The framework preset is Next.js, and the build command is `next build`.
2. Set the environment variables (Production, and Preview if you use it):

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon pooled connection string (set automatically by the Vercel integration) |
| `DATABASE_URL_UNPOOLED` or `MIGRATION_DATABASE_URL` | for migrations | Neon direct connection string |
| `DATABASE_POOL_MAX` | no | Connections per instance, default 5. Keep it low (2 to 5); Neon's pooler handles the rest |
| `IP_HASH_SALT` | yes | 32+ random characters (`openssl rand -base64 32`) |
| `CRON_SECRET` | yes | 32+ random characters. Vercel sends it to cron routes as a Bearer token |
| `APP_URL` | recommended | Public origin, such as `https://subwrapped.example`. Falls back to `VERCEL_PROJECT_PRODUCTION_URL` |
| `DEFAULT_REPORT_PERIOD` | no | For example `2026`. Defaults to the current year |
| `FIRST_REPORT_YEAR` | no | Earliest selectable year, default 2024 |
| `OUTBOUND_PROXY_URL` | **no** | Leave unset. See SECURITY.md |

The app refuses to start in production without `DATABASE_URL`, `IP_HASH_SALT` and `CRON_SECRET`.

3. **Cron.** `vercel.json` schedules `GET /api/cron/advance` every minute. It resumes abandoned jobs, expires stale ones, and purges old data hourly. Vercel's Hobby plan only allows daily crons and rejects a per-minute schedule at deploy time. On Hobby, change the schedule to a daily one (for example `0 3 * * *`). Generation still works, because the progress page drives jobs, but a job whose page was closed only finishes at the next run. Alternatively, use Pro or call the route from another scheduler:

   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/advance
   ```

4. **Function limits.** Job, advance, import and cron routes set `maxDuration = 60`. A job tick budgets 8 s, and the cron sweep stops at 45 s.

5. **Region.** Put functions in the same region as the database.

## 3. After deploying

- Open `/`, generate a report for a public publication, and confirm it completes.
- Download a card PNG. Fonts are bundled through `outputFileTracingIncludes` in `next.config.ts`; a missing-font error means the TTFs weren't traced.
- Create a share link, open it in a private window, and check the Open Graph image at `/api/public/{slug}/cards/og?format=landscape`.
- Call the cron route without the secret. It should return 401.

## Outbound network

The server fetches `*.substack.com`, publications' custom domains, and `substackcdn.com` (logos) over HTTPS. Vercel functions have open egress, and `safeFetch` enforces the restrictions itself.

## Local production check

```bash
npm run db:dev &           # PGlite on 54329
npm run db:migrate
npm run build && npm start
npm run test:e2e
```
