-- When the Gmail script last checked in (even if it found no alerts), so Settings can show
-- "last checked" and warn when the hourly script stops running.
alter table public.settings add column gmail_checked_at timestamptz;
