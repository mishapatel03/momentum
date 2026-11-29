import "server-only";

import { requireUser } from "@/features/auth/session";
import { getUserTimezone } from "@/features/settings/queries";
import { requestTime } from "@/lib/request-time";
import { createClient } from "@/lib/supabase/server";

/** After this long without a check-in, the hourly script has probably stopped. */
const STALE_AFTER_HOURS = 3;

export type GmailImportStatus =
  | { connected: false }
  | {
      connected: true;
      /** Last time the script checked in, whether or not it found alerts. */
      lastChecked: string;
      stale: boolean;
      jobsAddedThisWeek: number;
      emailsThisWeek: number;
    };

/** Whether the Gmail script has ever reported in, and what it did in the last 7 days. */
export async function getGmailImportStatus(): Promise<GmailImportStatus> {
  const now = await requestTime();
  const user = await requireUser();
  const supabase = await createClient();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [settings, latest, week, timeZone] = await Promise.all([
    supabase.from("settings").select("gmail_checked_at").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("email_imports")
      .select("imported_at")
      .eq("user_id", user.id)
      .order("imported_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("email_imports")
      .select("jobs_added")
      .eq("user_id", user.id)
      .gte("imported_at", weekAgo),
    getUserTimezone(),
  ]);
  if (settings.error) throw settings.error;
  if (latest.error) throw latest.error;
  if (week.error) throw week.error;

  // Older scripts only reported when they found alerts, so fall back to the last import.
  const lastChecked = settings.data?.gmail_checked_at ?? latest.data?.imported_at;
  if (!lastChecked) return { connected: false };

  const hoursSince = (now.getTime() - new Date(lastChecked).getTime()) / 3_600_000;
  return {
    connected: true,
    stale: hoursSince > STALE_AFTER_HOURS,
    lastChecked: new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(lastChecked)),
    jobsAddedThisWeek: week.data.reduce((sum, row) => sum + row.jobs_added, 0),
    emailsThisWeek: week.data.length,
  };
}
