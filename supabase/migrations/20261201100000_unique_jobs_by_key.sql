-- One job = one job ID. The same posting can arrive as different links (a different
-- slug, regional host, tracking params, a currentJobId link). `url_key` reduces a link to
-- the job's own ID so duplicates are caught, and the importer only adds unseen keys.

-- ─── The key ────────────────────────────────────────────────────────────────

create function public.job_url_key(url text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(
    'linkedin:' || substring(url from '(?i)linkedin\.com/(?:comm/)?jobs/view/(?:[^/?#]*-)?([0-9]{6,})'),
    'linkedin:' || substring(url from '(?i)linkedin\.com/.*[?&]currentjobid=([0-9]{6,})'),
    'indeed:'   || substring(url from '(?i)indeed\.[a-z.]+/.*[?&]v?jk=([a-z0-9]+)'),
    'naukri:'   || substring(url from '(?i)naukri\.com/job-listings-[^?#]*-([0-9]{6,})'),
    'wellfound:'|| substring(url from '(?i)wellfound\.com/jobs/([0-9]+)'),
    lower(url)
  );
$$;

alter table public.jobs
  add column url_key text generated always as (public.job_url_key(url)) stored;

-- ─── Clean up existing duplicates ───────────────────────────────────────────
-- Per key, keep the best copy: one already applied to, otherwise the oldest.
-- Only extra INBOX copies are deleted; jobs in the pipeline are never touched.

with ranked as (
  select
    id,
    status,
    row_number() over (
      partition by user_id, url_key
      order by (status <> 'inbox') desc, created_at, id
    ) as position
  from public.jobs
  where url_key is not null
)
delete from public.jobs
where id in (select id from ranked where position > 1 and status = 'inbox');

-- ─── Never again ────────────────────────────────────────────────────────────

create unique index jobs_user_url_key_inbox_key
  on public.jobs (user_id, url_key)
  where status = 'inbox' and url_key is not null;

create index jobs_user_url_key_idx on public.jobs (user_id, url_key);

-- ─── Import: add only jobs whose key isn't saved yet (in any status) ────────
-- One statement, so two imports running at once can't both add the same job.

create function public.import_inbox_jobs(p_user_id uuid, p_jobs jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with incoming as (
    select distinct on (public.job_url_key(job ->> 'url'))
      job ->> 'url' as url,
      nullif(job ->> 'title', '') as title,
      (job ->> 'platform')::public.job_platform as platform
    from jsonb_array_elements(p_jobs) as job
    where job ->> 'url' is not null
  ),
  inserted as (
    insert into public.jobs (user_id, url, title, platform, status)
    select p_user_id, incoming.url, incoming.title, incoming.platform, 'inbox'
    from incoming
    where not exists (
      select 1 from public.jobs existing
      where existing.user_id = p_user_id
        and existing.url_key = public.job_url_key(incoming.url)
    )
    on conflict do nothing
    returning 1
  )
  select count(*)::integer from inserted;
$$;

-- Only the server (secret key) may call the importer.
revoke execute on function public.import_inbox_jobs(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_inbox_jobs(uuid, jsonb) to service_role;
