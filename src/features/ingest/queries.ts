import "server-only";

import { requireUser } from "@/features/auth/session";
import { getUserTimezone } from "@/features/settings/queries";
import { requestTime } from "@/lib/request-time";
import { createClient } from "@/lib/supabase/server";

export type GmailImportStatus =
  | { connected: false }
  | { connected: true; lastImport: string; jobsAddedThisWeek: number; emailsThisWeek: number };

/** Whether the Gmail script has ever reported in, and what it did in the last 7 days. */
export async function getGmailImportStatus(): Promise<GmailImportStatus> {
  const now = await requestTime();
  const user = await requireUser();
  const supabase = await createClient();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [latest, week, timeZone] = await Promise.all([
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
  if (latest.error) throw latest.error;
  if (week.error) throw week.error;
  if (!latest.data) return { connected: false };

  return {
    connected: true,
    lastImport: new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(latest.data.imported_at)),
    jobsAddedThisWeek: week.data.reduce((sum, row) => sum + row.jobs_added, 0),
    emailsThisWeek: week.data.length,
  };
}
