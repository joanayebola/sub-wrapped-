# Security

This document describes what is implemented. Tests are listed with each item; `tests/unit/security.test.ts` alone has 64.

## Outbound requests (SSRF)

Writers type an address, and the server fetches it. Every outbound request goes through `safeFetch` (`src/lib/security/safe-fetch.ts`).

| Requirement | Implementation |
| --- | --- |
| HTTP and HTTPS only | Other schemes are rejected. Default ports only. Credentials in URLs are rejected |
| No localhost or private networks | Hostname checks before lookup (`localhost`, `.local`, `.internal`, `.localhost`, bare names). IP literals and every resolved address must pass `isPublicIp`: loopback, private, link-local, CGNAT, multicast, reserved, documentation and benchmark ranges, IPv4-mapped and NAT64 forms in IPv6 |
| No cloud metadata | `169.254.0.0/16` and `fd00:ec2::254` blocked by IP. `metadata`, `metadata.google.internal`, `metadata.azure.com` and `instance-data.ec2.internal` blocked by name |
| Validate resolved IPs, stop DNS rebinding | The check runs inside the socket's `lookup` at connect time, so the IP that is checked is the IP that is connected to. A second answer from a rebinding DNS server can't slip past |
| Revalidate redirects, limit redirect count | Redirects are followed by hand. Each hop is re-parsed and re-checked (scheme, host, IP, optional host allowlist). At most 5 hops |
| Response size limits | `Content-Length` checked, then a byte count enforced while streaming (archive pages 3 MB, HTML 4 MB, logos 2 MB) |
| Timeouts | 10 s per request through `AbortController` |
| Content types | Each call states what it expects (JSON, HTML, image, XML), and a mismatched `Content-Type` is rejected |
| Retrieved HTML | Never rendered or stored. The server extracts one JSON blob (`preloads`) and validates it with Zod. Text fields are stripped of control characters and length-capped, and React escapes them on output. Post bodies are never fetched for reports |
| Concurrency | At most 4 concurrent requests per host per server instance; one archive page at a time per job, 200 ms apart |
| Retries | Only for timeouts, network errors, 429 and 5xx. Exponential backoff with jitter, honours `Retry-After` |

Logos are fetched only from an allowlist (`substackcdn.com`, `substack-post-media.s3.amazonaws.com` and Substack's image bucket), and only images up to 2 MB are accepted. They are inlined as data URLs, so a visitor's browser never contacts a third party.

**Proxy caveat.** If `OUTBOUND_PROXY_URL` is set, the proxy resolves DNS, so the connect-time IP check can't run. Hostname and IP-literal checks still apply. Production refuses to start in that mode unless `OUTBOUND_PROXY_ENFORCES_EGRESS=true` confirms the proxy blocks private and metadata addresses itself. Leave it unset on Vercel.

## Ownership without accounts

- **Cookie.** Generating a report sets `sw_owner`, a random 256-bit token, as an `httpOnly`, `SameSite=Lax` cookie (and `Secure` in production) that lasts 400 days. The database stores only its SHA-256 hash, so a database leak gives no access.
- **Private routes.** Every private page and API checks that the cookie's owner owns the record. `src/proxy.ts` returns a real 404 for private routes without a cookie and for malformed ids.
- **Unguessable ids.** Report and job ids are random UUIDs. Even so, a guessed id without the owning cookie shows "Nothing here".
- **Cross-site writes.** State-changing endpoints reject a request whose `Origin` doesn't match the site. `SameSite=Lax` blocks cross-site POSTs carrying the cookie.
- **Comparisons.** Tokens and the cron secret are compared in constant time.
- **Deletion.** Owners can delete a report, which cascades to metrics, slides, imports and share links. They can also remove an import or revoke a share link.

Integration tests in `tests/integration/reports.test.ts` check owner isolation, deletion cascades and revocation. The `@network` e2e test checks that a stranger is blocked from the report, the summary and the cards.

## Sharing

- **Frozen payload.** Creating a link copies the chosen slides, already rendered to plain data, into `share_links.public_payload`. `/w/[slug]`, its cards and its OG image read only that payload. They never load the report, its metrics or its imports.
- **Private slides.** Slides built from subscriber imports are marked sensitive. They are unchecked by default and are included only with an explicit opt-in. Tests confirm they are excluded otherwise.
- **Revoking.** Revoking wipes the payload and marks the link revoked. Public cards are cached for at most 5 minutes.
- **Search engines.** Share pages are `noindex`. Slugs are random.

## Subscriber imports

- **Limits.** Uploads are capped at 15 MB and 750,000 rows. The file must parse as CSV with `email` and `created_at` columns. Post exports and other files are rejected with a specific message.
- **What is kept.** Only aggregates: counts by month, paid and active counts, and plan counts. Emails are lowercased and deduplicated in memory, then discarded. No row, email, name or hash is written to the database. Tests assert that no "@" appears in what is stored.
- **Formula injection.** Column names echoed back in the preview are neutralised: text starting with `=`, `+`, `-`, `@`, tab or carriage return gets a leading apostrophe. No CSV is ever generated from user data.
- **Upload request.** The import endpoint is owner-only, origin-checked and rate limited.
- **AI.** No subscriber data, and no data at all, is sent to an AI provider. There is no AI layer.

## Rate limiting and abuse

Limits are per hashed client IP, stored in Postgres so they hold across serverless instances (`src/lib/security/request.ts`).

| Bucket | Limit |
| --- | --- |
| discover | 30 per 10 min |
| create job | 12 per hour |
| advance | 900 per hour |
| import | 20 per hour |
| share | 40 per hour |
| card | 150 per 10 min |
| event | 600 per hour |
| delete and revoke | 60 per hour |

Other abuse controls:

- One active job per owner, publication, period and timezone.
- At most 400 archive pages per job.
- Jobs expire after a day.
- Request bodies are size-capped and validated with Zod.

## Database

- **Hosting.** Production uses Neon Postgres. Connections use TLS (`sslmode=require`, with channel binding in Neon's default connection string).
- **RLS.** Row-level security is enabled on every table with no policies. Only the owner role the app connects as can read or write; any other role, such as one created for Neon's Data API if someone enables it, sees nothing.
- **Server-only access.** The app connects server-side with the database URL. No database credential or API key reaches the browser. Keep the Data API off; the app doesn't use it.
- **Validation.** All queries are parameterised (postgres.js tagged templates). `product_events.name` is limited by a CHECK constraint.

## Environment and errors

- **Environment.** Variables are validated with Zod on first use. Production refuses to start without `DATABASE_URL`, `IP_HASH_SALT` and `CRON_SECRET`.
- **Errors.** Error responses carry a plain message and a code, never a stack trace or upstream body. Job errors store a reason code such as `http_429` or `fetch_timeout`, not response content.
- **Logs and events.** No raw IPs, emails, cookies or subscriber values. Product events take a name from a fixed list, a random session id and small props (keys up to 32 characters, values up to 80), and never subscriber numbers.

## Retention

| Data | Kept for |
| --- | --- |
| Rate-limit counters (hashed IP) | Deleted within two days |
| Public post metadata (cache) | Refetched after 6 hours (publication metadata after 12). Deleted 30 days after a publication was last crawled |
| Finished jobs and source records | 30 days |
| Reports and their imports and share links | 180 days, or until the owner deletes them |
| Product events | 400 days |

The cron route runs the purge hourly.

## Headers

Every response sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy` and HSTS. `X-Powered-By` is off.

## Known gaps

- **No Content-Security-Policy yet.** A strict CSP needs nonces with streaming rendering. It is not configured.
- **Not-found status.** An owned-route id that is well-formed but belongs to someone else renders "Nothing here" with `noindex` and status 200. Next.js streaming can't change the status after it starts. Nothing about the record is revealed.
- **Rate limits are per IP.** A determined abuser with many IPs can still generate load. Substack-side pacing limits the effect on Substack.

## Reporting a vulnerability

Open a private security advisory on the repository.
