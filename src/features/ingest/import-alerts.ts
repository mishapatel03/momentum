import "server-only";

import { detectPlatform } from "@/domain/jobs";
import { extractAlertJobs } from "@/domain/job-alerts";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;
export type AlertEmail = { id: string; html: string };
export type ImportSummary = {
  emails: number;
  skippedEmails: number;
  jobsFound: number;
  jobsAdded: number;
};

/**
 * Imports job alerts into the owner's inbox. Emails already imported are skipped,
 * and links already saved (in any status) are never added twice.
 */
export async function importAlertEmails(
  supabase: AdminClient,
  ownerId: string,
  emails: readonly AlertEmail[],
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    emails: emails.length,
    skippedEmails: 0,
    jobsFound: 0,
    jobsAdded: 0,
  };
  if (emails.length === 0) return summary;

  const { data: seen, error: seenError } = await supabase
    .from("email_imports")
    .select("message_id")
    .eq("user_id", ownerId)
    .in(
      "message_id",
      emails.map((email) => email.id),
    );
  if (seenError) throw seenError;
  const seenIds = new Set(seen.map((row) => row.message_id));

  for (const email of emails) {
    if (seenIds.has(email.id)) {
      summary.skippedEmails++;
      continue;
    }

    const jobs = extractAlertJobs(email.html);
    let added = 0;

    if (jobs.length > 0) {
      const { data: existing, error: existingError } = await supabase
        .from("jobs")
        .select("url")
        .eq("user_id", ownerId)
        .in(
          "url",
          jobs.map((job) => job.url),
        );
      if (existingError) throw existingError;
      const existingUrls = new Set(existing.map((row) => row.url));

      const fresh = jobs.filter((job) => !existingUrls.has(job.url));
      if (fresh.length > 0) {
        const { error } = await supabase.from("jobs").insert(
          fresh.map((job) => ({
            user_id: ownerId,
            url: job.url,
            title: job.title,
            platform: detectPlatform(job.url),
            status: "inbox" as const,
          })),
        );
        if (error) throw error;
        added = fresh.length;
      }
    }

    // Recorded last: if anything above failed, the email is retried on the next run.
    const { error: logError } = await supabase.from("email_imports").insert({
      user_id: ownerId,
      message_id: email.id,
      jobs_found: jobs.length,
      jobs_added: added,
    });
    if (logError) throw logError;

    summary.jobsFound += jobs.length;
    summary.jobsAdded += added;
  }

  return summary;
}

/** Records that the Gmail script checked in, even when it found nothing new. */
export async function recordGmailCheck(supabase: AdminClient, ownerId: string): Promise<void> {
  const { error } = await supabase
    .from("settings")
    .update({ gmail_checked_at: new Date().toISOString() })
    .eq("user_id", ownerId);
  if (error) throw error;
}
