import "server-only";
import type { Insight } from "@/lib/analytics/insights";
import type { SubscriberAggregates } from "@/lib/analytics/private-metrics";
import type { Metric, MetricMap } from "@/lib/analytics/types";
import type { ReportingPeriod } from "@/lib/config/period";
import type { SlideSpec } from "@/lib/story/types";
import type { NormalizedPost, PublicationInfo } from "@/lib/substack/types";
import { db, type Sql } from "./client";

/* ------------------------------------------------------------------ types */

export type JobStatus = "queued" | "running" | "complete" | "partial" | "failed" | "empty";
export type JobStage = "fetching_archive" | "analyzing" | "done";

export interface JobRow {
  id: string;
  ownerId: string;
  publicationId: string;
  periodId: string;
  timezone: string;
  status: JobStatus;
  stage: JobStage;
  archiveCursor: string | null;
  pagesFetched: number;
  postsSeen: number;
  postsInPeriod: number;
  skippedItems: number;
  oldestSeenAt: string | null;
  archiveComplete: boolean;
  usedCache: boolean;
  attempts: number;
  consecutiveFailures: number;
  lastErrorCode: string | null;
  lastError: string | null;
  leaseOwner: string | null;
  leaseExpiresAt: string | null;
  reportId: string | null;
  engineVersion: string;
  referrerSlug: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export interface PublicationRow extends PublicationInfo {
  id: string;
  metadataFetchedAt: string;
  archiveSyncedAt: string | null;
  archiveSyncedFloor: string | null;
  archiveReachedStart: boolean;
}

export interface ReportRow {
  id: string;
  ownerId: string;
  publicationId: string;
  periodId: string;
  jobId: string | null;
  timezone: string;
  status: "ready" | "empty";
  schemaVersion: number;
  engineVersion: string;
  archiveComplete: boolean;
  periodComplete: boolean;
  dataThrough: string;
  postsInPeriod: number;
  publication: PublicationSnapshot;
  revision: number;
  generatedAt: string;
}

export interface PublicationSnapshot {
  name: string;
  baseUrl: string;
  hostname: string;
  logoUrl: string | null;
  authorName: string | null;
  brandColor: string | null;
  tagline: string | null;
  createdAt: string | null;
  firstPostDate: string | null;
}

export interface FullReport extends ReportRow {
  metrics: MetricMap;
  insights: Insight[];
  slides: SlideSpec[];
  hasImport: boolean;
}

export interface ShareLinkRow {
  id: string;
  reportId: string;
  slug: string;
  slideIds: string[];
  includePrivate: boolean;
  publicPayload: PublicSharePayload;
  viewCount: number;
  createdAt: string;
  revokedAt: string | null;
}

export interface PublicSharePayload {
  version: 1;
  publication: Pick<PublicationSnapshot, "name" | "baseUrl" | "logoUrl" | "authorName" | "brandColor">;
  periodLabel: string;
  generatedAt: string;
  slides: SlideSpec[];
}

/* ---------------------------------------------------------------- helpers */

type Row = Record<string, unknown>;
const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const isoReq = (v: unknown): string => iso(v) ?? new Date(0).toISOString();
const dateOnly = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

function mapJob(r: Row): JobRow {
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    publicationId: String(r.publication_id),
    periodId: String(r.period_id),
    timezone: String(r.timezone),
    status: r.status as JobStatus,
    stage: r.stage as JobStage,
    archiveCursor: (r.archive_cursor as string) ?? null,
    pagesFetched: Number(r.pages_fetched),
    postsSeen: Number(r.posts_seen),
    postsInPeriod: Number(r.posts_in_period),
    skippedItems: Number(r.skipped_items),
    oldestSeenAt: iso(r.oldest_seen_at),
    archiveComplete: Boolean(r.archive_complete),
    usedCache: Boolean(r.used_cache),
    attempts: Number(r.attempts),
    consecutiveFailures: Number(r.consecutive_failures),
    lastErrorCode: (r.last_error_code as string) ?? null,
    lastError: (r.last_error as string) ?? null,
    leaseOwner: (r.lease_owner as string) ?? null,
    leaseExpiresAt: iso(r.lease_expires_at),
    reportId: (r.report_id as string) ?? null,
    engineVersion: String(r.engine_version),
    referrerSlug: (r.referrer_slug as string) ?? null,
    createdAt: isoReq(r.created_at),
    updatedAt: isoReq(r.updated_at),
    finishedAt: iso(r.finished_at),
  };
}

function mapPublication(r: Row): PublicationRow {
  return {
    id: String(r.id),
    externalId: String(r.external_id),
    name: String(r.name),
    subdomain: (r.subdomain as string) ?? null,
    customDomain: (r.custom_domain as string) ?? null,
    baseUrl: String(r.base_url),
    hostname: String(r.hostname),
    tagline: (r.tagline as string) ?? null,
    logoUrl: (r.logo_url as string) ?? null,
    authorName: (r.author_name as string) ?? null,
    authorHandle: (r.author_handle as string) ?? null,
    authorPhotoUrl: (r.author_photo_url as string) ?? null,
    createdAt: iso(r.source_created_at),
    firstPostDate: iso(r.first_post_at),
    contributors: (r.contributors as PublicationInfo["contributors"]) ?? [],
    brandColor: (r.brand_color as string) ?? null,
    language: (r.language as string) ?? null,
    podcastEnabled: Boolean(r.podcast_enabled),
    paymentsEnabled: Boolean(r.payments_enabled),
    metadataFetchedAt: isoReq(r.metadata_fetched_at),
    archiveSyncedAt: iso(r.archive_synced_at),
    archiveSyncedFloor: iso(r.archive_synced_floor),
    archiveReachedStart: Boolean(r.archive_reached_start),
  };
}

function mapReport(r: Row): ReportRow {
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    publicationId: String(r.publication_id),
    periodId: String(r.period_id),
    jobId: (r.job_id as string) ?? null,
    timezone: String(r.timezone),
    status: r.status as "ready" | "empty",
    schemaVersion: Number(r.schema_version),
    engineVersion: String(r.engine_version),
    archiveComplete: Boolean(r.archive_complete),
    periodComplete: Boolean(r.period_complete),
    dataThrough: dateOnly(r.data_through),
    postsInPeriod: Number(r.posts_in_period),
    publication: r.publication_snapshot as PublicationSnapshot,
    revision: Number(r.revision),
    generatedAt: isoReq(r.generated_at),
  };
}

function mapShare(r: Row): ShareLinkRow {
  return {
    id: String(r.id),
    reportId: String(r.report_id),
    slug: String(r.slug),
    slideIds: (r.slide_ids as string[]) ?? [],
    includePrivate: Boolean(r.include_private),
    publicPayload: r.public_payload as PublicSharePayload,
    viewCount: Number(r.view_count),
    createdAt: isoReq(r.created_at),
    revokedAt: iso(r.revoked_at),
  };
}

/* ----------------------------------------------------------------- owners */

export async function ensureOwner(keyHash: string, sql: Sql = db()): Promise<string> {
  const rows = await sql`
    insert into owners (key_hash) values (${keyHash})
    on conflict (key_hash) do update set last_seen_at = now()
    returning id`;
  return String(rows[0].id);
}

export async function findOwnerId(keyHash: string, sql: Sql = db()): Promise<string | null> {
  const rows = await sql`select id from owners where key_hash = ${keyHash}`;
  return rows[0] ? String(rows[0].id) : null;
}

/* --------------------------------------------------------------- periods */

export async function ensurePeriod(p: ReportingPeriod, sql: Sql = db()) {
  await sql`
    insert into reporting_periods (id, kind, year, start_month, months, label)
    values (${p.id}, ${p.kind}, ${p.year}, ${p.startMonth}, ${p.months}, ${p.label})
    on conflict (id) do nothing`;
}

/* ----------------------------------------------------------- publications */

export async function upsertPublication(info: PublicationInfo, sql: Sql = db()): Promise<PublicationRow> {
  const rows = await sql`
    insert into publications (
      source, external_id, name, subdomain, custom_domain, base_url, hostname, tagline, logo_url,
      author_name, author_handle, author_photo_url, brand_color, source_created_at, first_post_at,
      language, podcast_enabled, payments_enabled, contributors, metadata_fetched_at
    ) values (
      'substack', ${info.externalId}, ${info.name}, ${info.subdomain}, ${info.customDomain}, ${info.baseUrl}, ${info.hostname},
      ${info.tagline}, ${info.logoUrl}, ${info.authorName}, ${info.authorHandle}, ${info.authorPhotoUrl}, ${info.brandColor},
      ${info.createdAt}, ${info.firstPostDate}, ${info.language}, ${info.podcastEnabled}, ${info.paymentsEnabled},
      ${sql.json(info.contributors as never)}, now()
    )
    on conflict (source, external_id) do update set
      name = excluded.name, subdomain = excluded.subdomain, custom_domain = excluded.custom_domain,
      base_url = excluded.base_url, hostname = excluded.hostname, tagline = excluded.tagline, logo_url = excluded.logo_url,
      author_name = excluded.author_name, author_handle = excluded.author_handle, author_photo_url = excluded.author_photo_url,
      brand_color = excluded.brand_color, source_created_at = excluded.source_created_at, first_post_at = excluded.first_post_at,
      language = excluded.language, podcast_enabled = excluded.podcast_enabled, payments_enabled = excluded.payments_enabled,
      contributors = excluded.contributors, metadata_fetched_at = now()
    returning *`;
  return mapPublication(rows[0]);
}

export async function getPublication(id: string, sql: Sql = db()): Promise<PublicationRow | null> {
  const rows = await sql`select * from publications where id = ${id}`;
  return rows[0] ? mapPublication(rows[0]) : null;
}

export async function findPublicationByHost(hostname: string, sql: Sql = db()): Promise<PublicationRow | null> {
  const rows = await sql`select * from publications where hostname = ${hostname} order by metadata_fetched_at desc limit 1`;
  return rows[0] ? mapPublication(rows[0]) : null;
}

export async function markArchiveSynced(publicationId: string, floor: string, reachedStart: boolean, sql: Sql = db()) {
  await sql`
    update publications set archive_synced_at = now(), archive_synced_floor = ${floor}, archive_reached_start = ${reachedStart}
    where id = ${publicationId}`;
}

/* ------------------------------------------------------------------ posts */

export async function upsertPosts(publicationId: string, posts: NormalizedPost[], sql: Sql = db()): Promise<void> {
  if (!posts.length) return;
  await sql.begin(async (tx) => {
    const t = tx as unknown as Sql;
    const rows = posts.map((p) => ({
      publication_id: publicationId,
      external_id: p.externalId,
      slug: p.slug,
      url: p.url,
      title: p.title,
      subtitle: p.subtitle,
      published_at: p.publishedAt,
      post_type: p.type,
      audience: p.audience,
      wordcount: p.wordcount,
      reaction_count: p.reactionCount,
      comment_count: p.commentCount,
      restack_count: p.restackCount,
      podcast_duration_sec: p.podcastDurationSec,
      tags: p.tags,
      section: p.section,
    }));
    const inserted = await t`
      insert into publication_posts ${t(rows)}
      on conflict (publication_id, external_id) do update set
        slug = excluded.slug, url = excluded.url, title = excluded.title, subtitle = excluded.subtitle,
        published_at = excluded.published_at, post_type = excluded.post_type, audience = excluded.audience,
        wordcount = excluded.wordcount, reaction_count = excluded.reaction_count, comment_count = excluded.comment_count,
        restack_count = excluded.restack_count, podcast_duration_sec = excluded.podcast_duration_sec,
        tags = excluded.tags, section = excluded.section, fetched_at = now()
      returning id, external_id`;
    const postIdByExternal = new Map(inserted.map((r) => [String(r.external_id), String(r.id)]));

    const authors = new Map<string, { external_id: string; name: string; handle: string | null }>();
    posts.forEach((p) => p.bylines.forEach((b) => authors.set(b.id, { external_id: b.id, name: b.name, handle: b.handle })));
    if (!authors.size) return;
    const authorRows = [...authors.values()].map((a) => ({ publication_id: publicationId, ...a }));
    const insertedAuthors = await t`
      insert into authors ${t(authorRows)}
      on conflict (publication_id, external_id) do update set name = excluded.name, handle = excluded.handle
      returning id, external_id`;
    const authorIdByExternal = new Map(insertedAuthors.map((r) => [String(r.external_id), String(r.id)]));

    const postIds = [...postIdByExternal.values()];
    await t`delete from post_authors where post_id = any(${postIds}::uuid[])`;
    const links: Array<{ post_id: string; author_id: string; position: number }> = [];
    posts.forEach((p) => {
      const postId = postIdByExternal.get(p.externalId);
      if (!postId) return;
      p.bylines.forEach((b, i) => {
        const authorId = authorIdByExternal.get(b.id);
        if (authorId && !links.some((l) => l.post_id === postId && l.author_id === authorId)) links.push({ post_id: postId, author_id: authorId, position: i });
      });
    });
    if (links.length) await t`insert into post_authors ${t(links)} on conflict do nothing`;
  });
}

export async function loadPosts(publicationId: string, from: Date, sql: Sql = db()): Promise<NormalizedPost[]> {
  const rows = await sql`
    select p.*, coalesce(
      (select json_agg(json_build_object('id', a.external_id, 'name', a.name, 'handle', a.handle) order by pa.position)
       from post_authors pa join authors a on a.id = pa.author_id where pa.post_id = p.id), '[]'::json) as bylines
    from publication_posts p
    where p.publication_id = ${publicationId} and p.published_at >= ${from.toISOString()}
    order by p.published_at asc`;
  return rows.map((r) => ({
    externalId: String(r.external_id),
    slug: String(r.slug),
    url: String(r.url),
    title: String(r.title),
    subtitle: (r.subtitle as string) ?? null,
    publishedAt: isoReq(r.published_at),
    type: r.post_type as NormalizedPost["type"],
    audience: r.audience as NormalizedPost["audience"],
    wordcount: r.wordcount === null ? null : Number(r.wordcount),
    reactionCount: r.reaction_count === null ? null : Number(r.reaction_count),
    commentCount: r.comment_count === null ? null : Number(r.comment_count),
    restackCount: r.restack_count === null ? null : Number(r.restack_count),
    podcastDurationSec: r.podcast_duration_sec === null ? null : Number(r.podcast_duration_sec),
    bylines: (r.bylines as NormalizedPost["bylines"]) ?? [],
    tags: (r.tags as string[]) ?? [],
    section: (r.section as string) ?? null,
  }));
}

/* ------------------------------------------------------------------- jobs */

export interface NewJob {
  ownerId: string;
  publicationId: string;
  periodId: string;
  timezone: string;
  engineVersion: string;
  referrerSlug: string | null;
}

/** Idempotent: returns the owner's active job for the same inputs if one exists. */
export async function createOrGetActiveJob(job: NewJob, sql: Sql = db()): Promise<{ job: JobRow; created: boolean }> {
  const existing = await sql`
    select * from generation_jobs
    where owner_id = ${job.ownerId} and publication_id = ${job.publicationId} and period_id = ${job.periodId}
      and timezone = ${job.timezone} and status in ('queued', 'running')
    limit 1`;
  if (existing[0]) return { job: mapJob(existing[0]), created: false };
  try {
    const rows = await sql`
      insert into generation_jobs (owner_id, publication_id, period_id, timezone, engine_version, referrer_slug)
      values (${job.ownerId}, ${job.publicationId}, ${job.periodId}, ${job.timezone}, ${job.engineVersion}, ${job.referrerSlug})
      returning *`;
    return { job: mapJob(rows[0]), created: true };
  } catch (err) {
    // Lost a race with a concurrent identical request: return the winner.
    if ((err as { code?: string }).code === "23505") {
      const again = await sql`
        select * from generation_jobs
        where owner_id = ${job.ownerId} and publication_id = ${job.publicationId} and period_id = ${job.periodId}
          and timezone = ${job.timezone} and status in ('queued', 'running') limit 1`;
      if (again[0]) return { job: mapJob(again[0]), created: false };
    }
    throw err;
  }
}

export async function getJob(id: string, sql: Sql = db()): Promise<JobRow | null> {
  const rows = await sql`select * from generation_jobs where id = ${id}`;
  return rows[0] ? mapJob(rows[0]) : null;
}

/** Atomically takes a lease on an active job. Returns null if another worker holds it or it is finished. */
export async function claimJob(id: string, leaseOwner: string, leaseSeconds: number, sql: Sql = db()): Promise<JobRow | null> {
  const rows = await sql`
    update generation_jobs set
      lease_owner = ${leaseOwner},
      lease_expires_at = now() + make_interval(secs => ${leaseSeconds}),
      status = 'running',
      started_at = coalesce(started_at, now()),
      attempts = attempts + 1
    where id = ${id}
      and status in ('queued', 'running')
      and (lease_expires_at is null or lease_expires_at < now() or lease_owner = ${leaseOwner})
    returning *`;
  return rows[0] ? mapJob(rows[0]) : null;
}

export type JobPatch = Partial<
  Pick<
    JobRow,
    | "status"
    | "stage"
    | "archiveCursor"
    | "pagesFetched"
    | "postsSeen"
    | "postsInPeriod"
    | "skippedItems"
    | "oldestSeenAt"
    | "archiveComplete"
    | "usedCache"
    | "consecutiveFailures"
    | "lastErrorCode"
    | "lastError"
    | "reportId"
  >
> & {
  finished?: boolean;
  releaseLease?: boolean;
  /** Release the lease but keep anyone from claiming the job for this many seconds (backoff). */
  holdSeconds?: number;
};

const JOB_COLUMNS: Record<string, string> = {
  status: "status",
  stage: "stage",
  archiveCursor: "archive_cursor",
  pagesFetched: "pages_fetched",
  postsSeen: "posts_seen",
  postsInPeriod: "posts_in_period",
  skippedItems: "skipped_items",
  oldestSeenAt: "oldest_seen_at",
  archiveComplete: "archive_complete",
  usedCache: "used_cache",
  consecutiveFailures: "consecutive_failures",
  lastErrorCode: "last_error_code",
  lastError: "last_error",
  reportId: "report_id",
};

/** Updates a job only while the caller still holds its lease (fencing). */
export async function updateJob(id: string, leaseOwner: string, patch: JobPatch, sql: Sql = db()): Promise<boolean> {
  const set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    const col = JOB_COLUMNS[k];
    if (col && v !== undefined) set[col] = v;
  }
  if (patch.releaseLease) {
    set.lease_owner = null;
    set.lease_expires_at = null;
  }
  if (patch.holdSeconds) {
    delete set.lease_expires_at;
    set.lease_owner = null;
  }
  const rows = await sql`
    update generation_jobs set ${sql(set)}${patch.finished ? sql`, finished_at = now()` : sql``}${
      patch.holdSeconds ? sql`, lease_expires_at = now() + make_interval(secs => ${patch.holdSeconds})` : sql``
    }
    where id = ${id} and lease_owner = ${leaseOwner}
    returning id`;
  return rows.length > 0;
}

/** Active jobs whose lease lapsed (worker died) or never started; used by the cron sweeper. */
export async function listResumableJobs(limit: number, sql: Sql = db()): Promise<string[]> {
  const rows = await sql`
    select id from generation_jobs
    where status in ('queued', 'running') and (lease_expires_at is null or lease_expires_at < now())
      and created_at > now() - interval '1 day'
    order by updated_at asc limit ${limit}`;
  return rows.map((r) => String(r.id));
}

export async function failStaleJobs(sql: Sql = db()): Promise<number> {
  const rows = await sql`
    update generation_jobs set status = 'failed', last_error_code = 'expired', last_error = 'Generation did not finish in time.',
      finished_at = now(), lease_owner = null, lease_expires_at = null
    where status in ('queued', 'running') and created_at <= now() - interval '1 day'
    returning id`;
  return rows.length;
}

export async function recordSourceFetch(
  r: { jobId: string; publicationId: string; source: string; requestPath: string; ok: boolean; itemCount: number; skippedCount: number; durationMs: number; errorCode?: string | null },
  sql: Sql = db(),
) {
  await sql`
    insert into data_source_records (job_id, publication_id, source, request_path, status, item_count, skipped_count, duration_ms, error_code)
    values (${r.jobId}, ${r.publicationId}, ${r.source}, ${r.requestPath.slice(0, 500)}, ${r.ok ? "ok" : "error"}, ${r.itemCount}, ${r.skippedCount}, ${r.durationMs}, ${r.errorCode ?? null})`;
}

/* ---------------------------------------------------------------- reports */

export interface ReportContent {
  status: "ready" | "empty";
  archiveComplete: boolean;
  periodComplete: boolean;
  dataThrough: string;
  postsInPeriod: number;
  metrics: MetricMap;
  insights: Insight[];
  slides: SlideSpec[];
  engineVersion: string;
  schemaVersion: number;
}

async function writeContent(t: Sql, reportId: string, periodId: string, c: ReportContent) {
  await t`delete from report_metrics where report_id = ${reportId}`;
  await t`delete from report_insights where report_id = ${reportId}`;
  await t`delete from report_slides where report_id = ${reportId}`;
  const metricRows = Object.values(c.metrics).map((m: Metric) => ({
    report_id: reportId,
    metric_id: m.id,
    value: m.value === null ? null : (JSON.stringify(m.value) as unknown),
    status: m.status,
    unit: m.unit ?? null,
    source: m.provenance.source,
    method: m.provenance.method,
    period_id: periodId,
    exactness: m.provenance.exactness,
    dataset_complete: m.provenance.datasetComplete,
    shareable: m.provenance.shareable,
    sensitive: m.provenance.sensitive,
    note: m.provenance.note ?? null,
  }));
  if (metricRows.length) {
    // value is pre-serialised JSON text; cast in SQL so postgres.js doesn't double-encode.
    for (const chunk of chunks(metricRows, 200)) {
      await t`
        insert into report_metrics (report_id, metric_id, value, status, unit, source, method, period_id, exactness, dataset_complete, shareable, sensitive, note)
        select x.report_id, x.metric_id, x.value::jsonb, x.status, x.unit, x.source, x.method, x.period_id, x.exactness, x.dataset_complete, x.shareable, x.sensitive, x.note
        from json_to_recordset(${t.json(chunk as never)}::json) as x(
          report_id uuid, metric_id text, value text, status text, unit text, source text, method text, period_id text,
          exactness text, dataset_complete boolean, shareable boolean, sensitive boolean, note text)`;
    }
  }
  if (c.insights.length) {
    const rows = c.insights.map((i) => ({ report_id: reportId, insight_id: i.id, body: i.text, metric_ids: i.metricIds, priority: i.priority, sensitive: i.sensitive }));
    await t`insert into report_insights ${t(rows)}`;
  }
  if (c.slides.length) {
    await t`
      insert into report_slides (report_id, slide_id, position, kind, spec, shareable, sensitive)
      select ${reportId}::uuid, x.slide_id, x.position, x.kind, x.spec, x.shareable, x.sensitive
      from json_to_recordset(${t.json(
        c.slides.map((s, i) => ({ slide_id: s.id, position: i, kind: s.kind, spec: s, shareable: s.shareable, sensitive: s.sensitive })) as never,
      )}::json) as x(slide_id text, position int, kind text, spec jsonb, shareable boolean, sensitive boolean)`;
  }
}

function chunks<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export async function createReport(
  r: { ownerId: string; publicationId: string; periodId: string; jobId: string; timezone: string; publication: PublicationSnapshot; content: ReportContent },
  sql: Sql = db(),
): Promise<string> {
  return sql.begin(async (tx) => {
    const t = tx as unknown as Sql;
    const c = r.content;
    const rows = await t`
      insert into wrapped_reports (
        owner_id, publication_id, period_id, job_id, timezone, status, schema_version, engine_version,
        archive_complete, period_complete, data_through, posts_in_period, publication_snapshot
      ) values (
        ${r.ownerId}, ${r.publicationId}, ${r.periodId}, ${r.jobId}, ${r.timezone}, ${c.status}, ${c.schemaVersion}, ${c.engineVersion},
        ${c.archiveComplete}, ${c.periodComplete}, ${c.dataThrough}, ${c.postsInPeriod}, ${t.json(r.publication as never)}
      ) returning id`;
    const id = String(rows[0].id);
    await writeContent(t, id, r.periodId, c);
    return id;
  }) as Promise<string>;
}

/** Replaces computed content (used when private analytics are added or removed). */
export async function replaceReportContent(reportId: string, periodId: string, content: ReportContent, sql: Sql = db()) {
  await sql.begin(async (tx) => {
    const t = tx as unknown as Sql;
    await writeContent(t, reportId, periodId, content);
    await t`
      update wrapped_reports set revision = revision + 1, generated_at = now(), engine_version = ${content.engineVersion},
        schema_version = ${content.schemaVersion}, status = ${content.status}
      where id = ${reportId}`;
  });
}

export async function getReportRow(id: string, sql: Sql = db()): Promise<ReportRow | null> {
  const rows = await sql`select * from wrapped_reports where id = ${id}`;
  return rows[0] ? mapReport(rows[0]) : null;
}

export async function getFullReport(id: string, sql: Sql = db()): Promise<FullReport | null> {
  const base = await getReportRow(id, sql);
  if (!base) return null;
  const [metricRows, insightRows, slideRows, importRows] = await Promise.all([
    sql`select * from report_metrics where report_id = ${id}`,
    sql`select * from report_insights where report_id = ${id} order by priority desc, insight_id`,
    sql`select spec from report_slides where report_id = ${id} order by position`,
    sql`select 1 from analytics_imports where report_id = ${id} limit 1`,
  ]);
  const metrics: MetricMap = {};
  for (const r of metricRows) {
    metrics[String(r.metric_id)] = {
      id: String(r.metric_id),
      status: r.status as Metric["status"],
      value: r.value ?? null,
      unit: (r.unit as string) ?? undefined,
      provenance: {
        source: r.source as Metric["provenance"]["source"],
        method: String(r.method),
        periodId: String(r.period_id),
        exactness: r.exactness as Metric["provenance"]["exactness"],
        datasetComplete: Boolean(r.dataset_complete),
        shareable: Boolean(r.shareable),
        sensitive: Boolean(r.sensitive),
        note: (r.note as string) ?? undefined,
      },
    };
  }
  return {
    ...base,
    metrics,
    insights: insightRows.map((r) => ({ id: String(r.insight_id), text: String(r.body), metricIds: (r.metric_ids as string[]) ?? [], priority: Number(r.priority), sensitive: Boolean(r.sensitive) })),
    slides: slideRows.map((r) => r.spec as SlideSpec),
    hasImport: importRows.length > 0,
  };
}

export async function listOwnerReports(ownerId: string, sql: Sql = db()) {
  const rows = await sql`
    select id, period_id, publication_snapshot->>'name' as name, generated_at, status
    from wrapped_reports where owner_id = ${ownerId} order by created_at desc limit 20`;
  return rows.map((r) => ({ id: String(r.id), periodId: String(r.period_id), name: String(r.name), generatedAt: isoReq(r.generated_at), status: String(r.status) }));
}

/** Deletes a report and everything derived from it (metrics, slides, imports, share links). */
export async function deleteReport(id: string, ownerId: string, sql: Sql = db()): Promise<boolean> {
  const rows = await sql`delete from wrapped_reports where id = ${id} and owner_id = ${ownerId} returning id`;
  return rows.length > 0;
}

/* ---------------------------------------------------------------- imports */

export async function saveImport(
  r: { reportId: string; ownerId: string; fileSha256: string; rowCount: number; aggregates: SubscriberAggregates },
  sql: Sql = db(),
) {
  await sql`
    insert into analytics_imports (report_id, owner_id, kind, file_sha256, row_count, aggregates)
    values (${r.reportId}, ${r.ownerId}, 'substack_subscribers', ${r.fileSha256}, ${r.rowCount}, ${sql.json(r.aggregates as never)})
    on conflict (report_id, kind) do update set file_sha256 = excluded.file_sha256, row_count = excluded.row_count,
      aggregates = excluded.aggregates, created_at = now()`;
}

export async function getImport(reportId: string, sql: Sql = db()): Promise<SubscriberAggregates | null> {
  const rows = await sql`select aggregates from analytics_imports where report_id = ${reportId} and kind = 'substack_subscribers'`;
  return rows[0] ? (rows[0].aggregates as SubscriberAggregates) : null;
}

export async function deleteImport(reportId: string, ownerId: string, sql: Sql = db()) {
  await sql`delete from analytics_imports where report_id = ${reportId} and owner_id = ${ownerId}`;
}

/* ------------------------------------------------------------ share links */

export async function createShareLink(
  r: { reportId: string; ownerId: string; slug: string; slideIds: string[]; includePrivate: boolean; payload: PublicSharePayload },
  sql: Sql = db(),
): Promise<ShareLinkRow> {
  const rows = await sql`
    insert into share_links (report_id, owner_id, slug, slide_ids, include_private, public_payload)
    values (${r.reportId}, ${r.ownerId}, ${r.slug}, ${r.slideIds}, ${r.includePrivate}, ${sql.json(r.payload as never)})
    returning *`;
  return mapShare(rows[0]);
}

export async function listShareLinks(reportId: string, sql: Sql = db()): Promise<ShareLinkRow[]> {
  const rows = await sql`select * from share_links where report_id = ${reportId} order by created_at desc`;
  return rows.map(mapShare);
}

export async function getActiveShareLink(slug: string, sql: Sql = db()): Promise<ShareLinkRow | null> {
  const rows = await sql`select * from share_links where slug = ${slug} and revoked_at is null`;
  return rows[0] ? mapShare(rows[0]) : null;
}

export async function revokeShareLink(id: string, ownerId: string, sql: Sql = db()): Promise<boolean> {
  const rows = await sql`
    update share_links set revoked_at = now(), public_payload = '{}'::jsonb
    where id = ${id} and owner_id = ${ownerId} and revoked_at is null returning id`;
  return rows.length > 0;
}

export async function incrementShareViews(slug: string, sql: Sql = db()) {
  await sql`update share_links set view_count = view_count + 1 where slug = ${slug} and revoked_at is null`;
}

/* ------------------------------------------------------ events and limits */

export async function insertEvent(
  e: { name: string; sessionId: string | null; reportId: string | null; referrerSlug: string | null; props: Record<string, string | number | boolean | null> },
  sql: Sql = db(),
) {
  await sql`
    insert into product_events (name, session_id, report_id, referrer_slug, props)
    values (${e.name}, ${e.sessionId}, ${e.reportId}, ${e.referrerSlug}, ${sql.json(e.props as never)})`;
}

/** Fixed-window counter. Returns the count after this hit. */
export async function hitRateLimit(key: string, windowSeconds: number, sql: Sql = db()): Promise<number> {
  const rows = await sql`
    insert into rate_limits (key, window_start, count)
    values (${key}, to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}) * ${windowSeconds}), 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`;
  return Number(rows[0].count);
}

export async function purgeExpired(sql: Sql = db()) {
  await sql`delete from rate_limits where window_start < now() - interval '2 days'`;
  // Cached post metadata for publications nobody has generated in 30 days.
  await sql`
    delete from publication_posts where publication_id in (
      select id from publications where archive_synced_at < now() - interval '30 days')`;
  await sql`update publications set archive_synced_at = null, archive_synced_floor = null, archive_reached_start = false
    where archive_synced_at < now() - interval '30 days'`;
  await sql`delete from product_events where created_at < now() - interval '400 days'`;
  // Reports (with their imports and share links, by cascade) expire after 180 days.
  await sql`delete from wrapped_reports where created_at < now() - interval '180 days'`;
  await sql`delete from generation_jobs where status not in ('queued', 'running') and created_at < now() - interval '30 days'`;
}
