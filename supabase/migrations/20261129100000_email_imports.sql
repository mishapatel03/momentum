-- Gmail job-alert imports: one row per processed email, so re-sent emails are never imported twice.
-- Written by the server-side ingest endpoint; the owner can read them (for the Settings status).

create table public.email_imports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  message_id  text not null check (char_length(message_id) between 1 and 200),
  jobs_found  integer not null default 0 check (jobs_found >= 0),
  jobs_added  integer not null default 0 check (jobs_added >= 0),
  imported_at timestamptz not null default now(),
  unique (user_id, message_id)
);

create index email_imports_user_imported_idx on public.email_imports (user_id, imported_at desc);

alter table public.email_imports enable row level security;

create policy "Owner can read" on public.email_imports
  for select to authenticated
  using ((select auth.uid()) = user_id);
