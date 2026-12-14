-- Subwrapped initial schema.
-- All application access goes through the server using the database owner
-- role. Row-level security is enabled on every table with no policies for the
-- `anon` and `authenticated` roles, so Supabase's public REST/GraphQL APIs
-- expose nothing. Owner-scoped policies for signed-in users live in the
-- following migration.

create table if not exists reporting_periods (
  id text primary key check (id ~ '^\d{4}(-Q[1-4]|-(0[1-9]|1[0-2]))?$'),
  kind text not null check (kind in ('year', 'quarter', 'month')),
  year int not null check (year between 2000 and 2200),
  start_month int not null check (start_month between 1 and 12),
  months int not null check (months in (1, 3, 12)),
  label text not null,
  created_at timestamptz not null default now()
);

create table if not exists owners (
  id uuid primary key default gen_random_uuid(),
  -- SHA-256 of the random owner token held in an httpOnly cookie. The token itself is never stored.
  key_hash text not null unique check (length(key_hash) = 64),
  -- Optional link to a Supabase Auth user (see the auth policies migration).
  user_id uuid,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists owners_user_id_idx on owners (user_id) where user_id is not null;

create table if not exists publications (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'substack' check (source in ('substack')),
  external_id text not null,
  name text not null,
  subdomain text,
  custom_domain text,
  base_url text not null,
  hostname text not null,
  tagline text,
  logo_url text,
  author_name text,
  author_handle text,
  author_photo_url text,
  brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-f]{6}$'),
  source_created_at timestamptz,
  first_post_at timestamptz,
  language text,
  podcast_enabled boolean not null default false,
  payments_enabled boolean not null default false,
  contributors jsonb not null default '[]'::jsonb,
  -- Freshness
  metadata_fetched_at timestamptz not null default now(),
  archive_synced_at timestamptz,
  archive_synced_floor timestamptz,
  archive_reached_start boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);
create index if not exists publications_hostname_idx on publications (hostname);

create table if not exists authors (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications (id) on delete cascade,
  external_id text not null,
  name text not null,
  handle text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (publication_id, external_id)
);

-- Post metadata only. Article bodies are never stored.
create table if not exists publication_posts (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications (id) on delete cascade,
  external_id text not null,
  slug text not null,
  url text not null,
  title text not null,
  subtitle text,
  published_at timestamptz not null,
  post_type text not null check (post_type in ('newsletter', 'podcast', 'video', 'thread', 'other')),
  audience text not null check (audience in ('everyone', 'subscribers', 'paid', 'founding', 'unknown')),
  wordcount int check (wordcount is null or wordcount >= 0),
  reaction_count int check (reaction_count is null or reaction_count >= 0),
  comment_count int check (comment_count is null or comment_count >= 0),
  restack_count int check (restack_count is null or restack_count >= 0),
  podcast_duration_sec int check (podcast_duration_sec is null or podcast_duration_sec >= 0),
  tags text[] not null default '{}',
  section text,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (publication_id, external_id)
);
create index if not exists publication_posts_pub_date_idx on publication_posts (publication_id, published_at desc);

create table if not exists post_authors (
  post_id uuid not null references publication_posts (id) on delete cascade,
  author_id uuid not null references authors (id) on delete cascade,
  position smallint not null default 0,
  primary key (post_id, author_id)
);
create index if not exists post_authors_author_idx on post_authors (author_id);

create table if not exists generation_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references owners (id) on delete cascade,
  publication_id uuid not null references publications (id) on delete cascade,
  period_id text not null references reporting_periods (id),
  timezone text not null check (length(timezone) between 1 and 64),
  status text not null default 'queued' check (status in ('queued', 'running', 'complete', 'partial', 'failed', 'empty')),
  stage text not null default 'fetching_archive' check (stage in ('fetching_archive', 'analyzing', 'done')),
  archive_cursor text,
  pages_fetched int not null default 0,
  posts_seen int not null default 0,
  posts_in_period int not null default 0,
  skipped_items int not null default 0,
  oldest_seen_at timestamptz,
  archive_complete boolean not null default false,
  used_cache boolean not null default false,
  attempts int not null default 0,
  consecutive_failures int not null default 0,
  last_error_code text,
  last_error text,
  lease_owner text,
  lease_expires_at timestamptz,
  report_id uuid,
  engine_version text not null,
  referrer_slug text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists generation_jobs_active_idx on generation_jobs (status, lease_expires_at) where status in ('queued', 'running');
create index if not exists generation_jobs_owner_idx on generation_jobs (owner_id, created_at desc);
-- Idempotency: one active job per owner, publication, period and timezone.
create unique index if not exists generation_jobs_one_active_idx
  on generation_jobs (owner_id, publication_id, period_id, timezone)
  where status in ('queued', 'running');

-- One row per archive request made for a job: what was fetched, when, and how it went.
create table if not exists data_source_records (
  id bigint generated always as identity primary key,
  job_id uuid not null references generation_jobs (id) on delete cascade,
  publication_id uuid not null references publications (id) on delete cascade,
  source text not null,
  request_path text not null,
  status text not null check (status in ('ok', 'error')),
  item_count int not null default 0,
  skipped_count int not null default 0,
  duration_ms int not null default 0,
  error_code text,
  fetched_at timestamptz not null default now()
);
create index if not exists data_source_records_job_idx on data_source_records (job_id, fetched_at);

create table if not exists wrapped_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references owners (id) on delete cascade,
  publication_id uuid not null references publications (id) on delete cascade,
  period_id text not null references reporting_periods (id),
  job_id uuid references generation_jobs (id) on delete set null,
  timezone text not null,
  status text not null check (status in ('ready', 'empty')),
  schema_version int not null,
  engine_version text not null,
  archive_complete boolean not null,
  period_complete boolean not null,
  data_through date not null,
  posts_in_period int not null default 0,
  publication_snapshot jsonb not null,
  -- Bumped whenever private analytics are applied; slides are regenerated.
  revision int not null default 1,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists wrapped_reports_owner_idx on wrapped_reports (owner_id, created_at desc);
create index if not exists wrapped_reports_pub_idx on wrapped_reports (publication_id, period_id);

alter table generation_jobs
  drop constraint if exists generation_jobs_report_fk,
  add constraint generation_jobs_report_fk foreign key (report_id) references wrapped_reports (id) on delete set null;

create table if not exists report_metrics (
  report_id uuid not null references wrapped_reports (id) on delete cascade,
  metric_id text not null,
  value jsonb,
  status text not null check (status in ('available', 'partial', 'unavailable')),
  unit text,
  source text not null,
  method text not null,
  period_id text not null references reporting_periods (id),
  exactness text not null check (exactness in ('exact', 'estimated')),
  dataset_complete boolean not null,
  shareable boolean not null,
  sensitive boolean not null,
  note text,
  primary key (report_id, metric_id)
);

create table if not exists report_insights (
  report_id uuid not null references wrapped_reports (id) on delete cascade,
  insight_id text not null,
  body text not null,
  metric_ids text[] not null default '{}',
  priority int not null default 0,
  sensitive boolean not null default false,
  primary key (report_id, insight_id)
);

create table if not exists report_slides (
  report_id uuid not null references wrapped_reports (id) on delete cascade,
  slide_id text not null,
  position int not null,
  kind text not null,
  spec jsonb not null,
  shareable boolean not null,
  sensitive boolean not null,
  primary key (report_id, slide_id),
  unique (report_id, position)
);

-- Private analytics. Only aggregates are stored; uploaded files and e-mail addresses are discarded after parsing.
create table if not exists analytics_imports (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references wrapped_reports (id) on delete cascade,
  owner_id uuid not null references owners (id) on delete cascade,
  kind text not null check (kind in ('substack_subscribers')),
  file_sha256 text not null check (length(file_sha256) = 64),
  row_count int not null check (row_count >= 0),
  aggregates jsonb not null,
  created_at timestamptz not null default now(),
  unique (report_id, kind)
);

create table if not exists share_links (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references wrapped_reports (id) on delete cascade,
  owner_id uuid not null references owners (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{6,80}$'),
  slide_ids text[] not null,
  include_private boolean not null default false,
  -- Frozen, already-filtered copy of what the public page shows. Never contains private metrics unless include_private.
  public_payload jsonb not null,
  view_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists share_links_report_idx on share_links (report_id);

create table if not exists product_events (
  id bigint generated always as identity primary key,
  name text not null check (name in (
    'landing_view', 'url_submitted', 'discovery_succeeded', 'discovery_failed',
    'generation_started', 'generation_completed', 'generation_failed',
    'wrapped_viewed', 'slide_viewed', 'wrapped_completed', 'card_downloaded',
    'share_link_created', 'share_link_revoked', 'public_wrapped_viewed',
    'import_started', 'import_completed', 'report_deleted'
  )),
  session_id text check (session_id is null or session_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  report_id uuid references wrapped_reports (id) on delete set null,
  referrer_slug text,
  props jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists product_events_name_time_idx on product_events (name, created_at desc);
create index if not exists product_events_session_idx on product_events (session_id, created_at);

create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);
create index if not exists rate_limits_window_idx on rate_limits (window_start);

-- updated_at maintenance
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['publications', 'authors', 'publication_posts', 'generation_jobs', 'wrapped_reports', 'share_links'] loop
    execute format('drop trigger if exists %I_updated_at on %I', t, t);
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end;
$$;

-- Row-level security on every table. No policies = no access for anon/authenticated.
do $$
declare t text;
begin
  foreach t in array array[
    'reporting_periods', 'owners', 'publications', 'authors', 'publication_posts', 'post_authors',
    'generation_jobs', 'data_source_records', 'wrapped_reports', 'report_metrics', 'report_insights',
    'report_slides', 'analytics_imports', 'share_links', 'product_events', 'rate_limits'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end;
$$;
