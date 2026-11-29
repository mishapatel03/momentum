import { CircleAlert, Mail } from "lucide-react";

import type { GmailImportStatus } from "../queries";

export function GmailStatus({ status }: { status: GmailImportStatus }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border p-4">
      <Mail className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="flex flex-col gap-1 text-sm">
        <p className="font-medium">Gmail job alerts</p>
        {!status.connected && (
          <p className="text-muted-foreground">
            Not connected yet. Set up the Google Apps Script in{" "}
            <code className="text-xs">scripts/gmail-job-alerts.gs</code> to turn alert emails into
            inbox jobs automatically.
          </p>
        )}
        {status.connected && (
          <>
            <p className="text-muted-foreground">
              Last checked {status.lastChecked}. This week: {status.emailsThisWeek} alert{" "}
              {status.emailsThisWeek === 1 ? "email" : "emails"}, {status.jobsAddedThisWeek} new{" "}
              {status.jobsAddedThisWeek === 1 ? "job" : "jobs"} in your inbox.
            </p>
            {status.stale && (
              <p className="flex items-start gap-1.5 text-amber-700 dark:text-amber-400">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  No check-in for a few hours. In Apps Script, open ⏰ Triggers and make sure{" "}
                  <code className="text-xs">importJobAlerts</code> runs hourly.
                </span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
