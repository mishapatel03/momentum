-- "Delete job" = not interested: the job is deleted permanently (with its history),
-- and only its job key (e.g. 'linkedin:4012345678', no title/company/details) is kept,
-- so Gmail alerts never import it again.

create table public.dismissed_jobs (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url_key      text not null check (char_length(url_key) between 1 and 2048),
  dismissed_at timestamptz not null default now(),
  primary key (user_id, url_key)
);

alter table public.dismissed_jobs enable row level security;

create policy "Owner can read" on public.dismissed_jobs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Owner can insert" on public.dismissed_jobs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Deletes a job and remembers its key, in one statement. Runs as the signed-in user,
-- so Row Level Security still decides which job can be deleted.
create function public.dismiss_job(p_job_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with deleted as (
    delete from public.jobs
    where id = p_job_id and user_id = (select auth.uid())
    returning user_id, url_key
  ),
  remembered as (
    insert into public.dismissed_jobs (user_id, url_key)
    select user_id, url_key from deleted where url_key is not null
    on conflict do nothing
  )
  select exists (select 1 from deleted);
$$;

revoke execute on function public.dismiss_job(uuid) from public, anon;
grant execute on function public.dismiss_job(uuid) to authenticated;

-- Gmail import: also skip jobs the user said they're not interested in.
create or replace function public.import_inbox_jobs(p_user_id uuid, p_jobs jsonb)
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
      and not exists (
        select 1 from public.dismissed_jobs dismissed
        where dismissed.user_id = p_user_id
          and dismissed.url_key = public.job_url_key(incoming.url)
      )
    on conflict do nothing
    returning 1
  )
  select count(*)::integer from inserted;
$$;

revoke execute on function public.import_inbox_jobs(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_inbox_jobs(uuid, jsonb) to service_role;
