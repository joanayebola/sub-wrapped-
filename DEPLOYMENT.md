# Deployment

Subwrapped is built for Vercel with a Supabase Postgres database. It runs on any Node 22 host with any Postgres 15+, as long as something calls the cron route every minute.

## 1. Database (Supabase)

1. Create a new Supabase project for Subwrapped. Don't share a project with another product: migrations revoke `anon` access to every table in `public`.
2. Note two connection strings from **Connect**:
   - **Transaction pooler**, port 6543, for `DATABASE_URL`. The app uses `prepare: false`, so it works with the pooler.
   - **Direct connection**, port 5432, for migrations (`MIGRATION_DATABASE_URL`).
3. Apply migrations from your machine:

   ```bash
   MIGRATION_DATABASE_URL="postgres://…:5432/postgres" npm run db:migrate
   ```

   Migrations are idempotent and tracked in `schema_migrations`. Run the command again after every deploy that adds a file to `supabase/migrations/`.

The app connects server-side only. It needs no Supabase anon or service key, and none should reach the browser. Supabase Auth is optional and not used yet. The second migration prepares `owners.user_id` for it.

## 2. Vercel

1. Import the repository. The framework preset is Next.js, and the build command is `next build`.
2. Set the environment variables (Production, and Preview if you use it):

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | yes | Supabase transaction pooler URL |
| `DATABASE_POOL_MAX` | no | Connections per instance, default 5. Keep it low with the pooler (2 to 5) |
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
