-- Job identity for every platform, not just LinkedIn/Indeed/Naukri/Wellfound.
-- job_url_key(url) reduces any job link to the posting's own ID where the site has one,
-- otherwise to a normalised "site + path + ID-like parameters" key.
-- Cases are checked in supabase/tests/job_url_key.sql.

create or replace function public.job_url_key(url text)
returns text
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  u    text := lower(btrim(url));
  m    text[];
  host text;
  path text;
  ids  text;
begin
  if u is null or u = '' then
    return null;
  end if;

  -- ── Job boards ──────────────────────────────────────────────────────────
  m := regexp_match(u, 'linkedin\.com/(?:comm/)?jobs/view/(?:[^/?#]*-)?([0-9]{6,})');
  if m is not null then return 'linkedin:' || m[1]; end if;
  m := regexp_match(u, 'linkedin\.com/.*[?&]currentjobid=([0-9]{6,})');
  if m is not null then return 'linkedin:' || m[1]; end if;

  m := regexp_match(u, 'indeed\.[a-z.]+/.*[?&]v?jk=([a-z0-9]+)');
  if m is not null then return 'indeed:' || m[1]; end if;

  m := regexp_match(u, 'naukri\.com/job-listings-[^?#]*-([0-9]{6,})');
  if m is not null then return 'naukri:' || m[1]; end if;

  m := regexp_match(u, 'wellfound\.com/jobs/([0-9]+)');
  if m is not null then return 'wellfound:' || m[1]; end if;

  m := regexp_match(u, 'glassdoor\.[a-z.]+/.*[?&](?:jl|joblistingid)=([0-9]+)');
  if m is not null then return 'glassdoor:' || m[1]; end if;

  m := regexp_match(u, 'foundit\.[a-z.]+/(?:job|seeker/job-details)[^?#]*?-?([0-9]{6,})(?:[/?#]|$)');
  if m is not null then return 'foundit:' || m[1]; end if;

  m := regexp_match(u, 'instahyre\.com/job-([0-9]+)');
  if m is not null then return 'instahyre:' || m[1]; end if;

  m := regexp_match(u, '(?:iimjobs\.com|hirist\.(?:com|tech))/j/[^?#]*-([0-9]{4,})\.html');
  if m is not null then return 'iimjobs:' || m[1]; end if;

  m := regexp_match(u, 'internshala\.com/(?:job|internship)/detail/[^?#]*?([0-9]{6,})(?:[/?#]|$)');
  if m is not null then return 'internshala:' || m[1]; end if;

  m := regexp_match(u, 'dice\.com/job-detail/([0-9a-f-]{36})');
  if m is not null then return 'dice:' || m[1]; end if;

  -- ── Applicant tracking systems (company career pages) ───────────────────
  -- Greenhouse: the board link and a company site's ?gh_jid= link are the same job.
  m := regexp_match(u, 'greenhouse\.io/(?:[^/?#]+/jobs/|embed/job_app\?(?:.*&)?token=)([0-9]+)');
  if m is not null then return 'greenhouse:' || m[1]; end if;
  m := regexp_match(u, '[?&]gh_jid=([0-9]+)');
  if m is not null then return 'greenhouse:' || m[1]; end if;

  m := regexp_match(u, 'lever\.co/[^/?#]+/([0-9a-f-]{36})');
  if m is not null then return 'lever:' || m[1]; end if;

  m := regexp_match(u, 'ashbyhq\.com/[^/?#]+/([0-9a-f-]{36})');
  if m is not null then return 'ashby:' || m[1]; end if;

  m := regexp_match(u, 'workable\.com/(?:[^/?#]+/)?j/([a-z0-9]+)');
  if m is not null then return 'workable:' || m[1]; end if;

  m := regexp_match(u, 'smartrecruiters\.com/[^/?#]+/([0-9]{6,})');
  if m is not null then return 'smartrecruiters:' || m[1]; end if;

  m := regexp_match(u, '//([a-z0-9-]+)\.recruitee\.com/o/([a-z0-9-]+)');
  if m is not null then return 'recruitee:' || m[1] || ':' || m[2]; end if;

  m := regexp_match(u, '//([a-z0-9-]+)\.bamboohr\.com/careers/([0-9]+)');
  if m is not null then return 'bamboohr:' || m[1] || ':' || m[2]; end if;

  -- Workday: tenant + requisition id at the end of the job path, e.g. ..._R12345 or ..._JR-123
  m := regexp_match(u, '//([a-z0-9-]+)\.(?:wd[0-9]+\.)?myworkdayjobs\.com/.*/job/[^?#]*_([a-z]*-?[0-9][a-z0-9-]*)(?:/apply[^?#]*)?/?(?:[?#]|$)');
  if m is not null then return 'workday:' || m[1] || ':' || m[2]; end if;

  -- ── Big-company career sites ────────────────────────────────────────────
  m := regexp_match(u, 'google\.com/.*jobs/results/([0-9]{6,})');
  if m is not null then return 'google:' || m[1]; end if;
  m := regexp_match(u, 'amazon\.jobs/(?:[a-z-]+/)?jobs/([0-9]{5,})');
  if m is not null then return 'amazon:' || m[1]; end if;
  m := regexp_match(u, 'careers\.microsoft\.com/.*/job/([0-9]{5,})');
  if m is not null then return 'microsoft:' || m[1]; end if;
  m := regexp_match(u, 'jobs\.apple\.com/[^/?#]+/details/([0-9]{6,}(?:-[0-9]+)?)');
  if m is not null then return 'apple:' || m[1]; end if;
  m := regexp_match(u, 'metacareers\.com/(?:v2/)?jobs/([0-9]{6,})');
  if m is not null then return 'meta:' || m[1]; end if;

  -- ── Any other site: host + path + ID-like query parameters ──────────────
  m := regexp_match(u, '^[a-z][a-z0-9+.-]*://([^/?#]+)([^?#]*)(?:\?([^#]*))?');
  if m is null then
    return u;
  end if;
  host := regexp_replace(regexp_replace(m[1], ':[0-9]+$', ''), '^(?:www|m)\.', '');
  path := regexp_replace(m[2], '/+$', '');
  select string_agg(param, '&' order by param) into ids
  from (
    select distinct param
    from regexp_split_to_table(coalesce(m[3], ''), '&') as param
    where split_part(param, '=', 2) <> ''
      and split_part(param, '=', 1) in (
        'id', 'jobid', 'job_id', 'jid', 'job', 'jobreqid', 'reqid', 'req', 'requisitionid',
        'postingid', 'positionid', 'pid', 'vacancyid', 'opening', 'jobcode'
      )
  ) as id_params;
  return 'web:' || host || path || coalesce('?' || ids, '');
end;
$$;

-- ── Recalculate every job's key with the new rules ──────────────────────────
-- The inbox uniqueness rule is lifted while keys change, duplicates the new rules reveal
-- are cleaned up (same rule as before), then the rule is restored.

drop index if exists public.jobs_user_url_key_inbox_key;

alter table public.jobs disable trigger jobs_set_updated_at; -- recalculating isn't an edit
update public.jobs set url = url;                            -- recomputes the generated url_key
alter table public.jobs enable trigger jobs_set_updated_at;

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

create unique index jobs_user_url_key_inbox_key
  on public.jobs (user_id, url_key)
  where status = 'inbox' and url_key is not null;

-- "Not interested" markers stored under the old fallback (the whole link) get the new key.
insert into public.dismissed_jobs (user_id, url_key, dismissed_at)
select user_id, public.job_url_key(url_key), dismissed_at
from public.dismissed_jobs
where url_key ~ '^https?://' and public.job_url_key(url_key) <> url_key
on conflict do nothing;

delete from public.dismissed_jobs
where url_key ~ '^https?://' and public.job_url_key(url_key) <> url_key;
