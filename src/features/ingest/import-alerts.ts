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
 * Imports job alerts into the owner's inbox. Emails already imported are skipped.
 * Jobs are added by the database function `import_inbox_jobs`, which skips any job whose
 * key (the job's own ID, see job_url_key) is already saved, in any status, so the same
 * posting arriving as a different link is never added twice.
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
      const { data, error } = await supabase.rpc("import_inbox_jobs", {
        p_user_id: ownerId,
        p_jobs: jobs.map((job) => ({
          url: job.url,
          title: job.title,
          platform: detectPlatform(job.url),
        })),
      });
      if (error) throw error;
      added = data ?? 0;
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
