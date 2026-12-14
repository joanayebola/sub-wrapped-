-- Supabase-specific hardening and optional signed-in ownership.
-- Runs as a no-op on plain Postgres (local development and tests), where the
-- Supabase roles and the auth schema do not exist.

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
    execute 'alter default privileges in schema public revoke all on tables from anon';
  end if;

  if exists (select 1 from pg_namespace where nspname = 'auth')
     and exists (select 1 from pg_roles where rolname = 'authenticated') then
    -- Link owners to Supabase Auth users when a writer signs in.
    if not exists (select 1 from pg_constraint where conname = 'owners_user_fk') then
      execute 'alter table owners add constraint owners_user_fk foreign key (user_id) references auth.users (id) on delete set null';
    end if;

    execute 'revoke all on all tables in schema public from authenticated';
    execute 'grant select on wrapped_reports, report_metrics, report_insights, report_slides, share_links to authenticated';

    execute 'drop policy if exists "owners read own reports" on wrapped_reports';
    execute $p$create policy "owners read own reports" on wrapped_reports for select to authenticated
      using (owner_id in (select id from owners where user_id = auth.uid()))$p$;

    execute 'drop policy if exists "owners read own metrics" on report_metrics';
    execute $p$create policy "owners read own metrics" on report_metrics for select to authenticated
      using (report_id in (select r.id from wrapped_reports r join owners o on o.id = r.owner_id where o.user_id = auth.uid()))$p$;

    execute 'drop policy if exists "owners read own insights" on report_insights';
    execute $p$create policy "owners read own insights" on report_insights for select to authenticated
      using (report_id in (select r.id from wrapped_reports r join owners o on o.id = r.owner_id where o.user_id = auth.uid()))$p$;

    execute 'drop policy if exists "owners read own slides" on report_slides';
    execute $p$create policy "owners read own slides" on report_slides for select to authenticated
      using (report_id in (select r.id from wrapped_reports r join owners o on o.id = r.owner_id where o.user_id = auth.uid()))$p$;

    execute 'drop policy if exists "owners read own share links" on share_links';
    execute $p$create policy "owners read own share links" on share_links for select to authenticated
      using (owner_id in (select id from owners where user_id = auth.uid()))$p$;
  end if;
end;
$$;
