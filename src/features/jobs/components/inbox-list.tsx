"use client";

import { CopyCheck, Inbox, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { PLATFORM_LABELS } from "../labels";
import type { InboxJob } from "../queries";
import { AppliedJobDialog } from "./applied-job-dialog";
import { ApplyCheckPrompt } from "./apply-check-prompt";
import { DeleteJobButton } from "./delete-job-button";
import { ApplyLink } from "./open-job-link";

export function InboxList({ jobs }: { jobs: InboxJob[] }) {
  // Jobs just applied to or deleted disappear at once, before the refreshed list arrives,
  // so the next row never slides into the same spot looking like the same job.
  const [resolved, setResolved] = useState<ReadonlySet<string>>(new Set());
  const resolve = useCallback(
    (jobId: string) => setResolved((current) => new Set(current).add(jobId)),
    [],
  );
  const visible = jobs.filter((job) => !resolved.has(job.id));

  if (visible.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
        <Inbox className="size-6" aria-hidden />
        <p>Your inbox is empty. Paste a job link above to save it for later.</p>
      </div>
    );
  }

  return (
    <>
      <ApplyCheckPrompt inboxJobs={visible} onResolved={resolve} />
      <ul className="divide-y rounded-xl border">
        {visible.map((job) => {
          const label = displayName(job);
          return (
            <li key={job.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link
                  href={`/jobs/${job.id}`}
                  className="truncate font-medium underline-offset-4 hover:underline"
                >
                  {label}
                </Link>
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Badge variant="secondary">{PLATFORM_LABELS[job.platform]}</Badge>
                  {job.company && job.title && <span className="truncate">{job.company}</span>}
                  {job.similarAppliedOn && (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                      <CopyCheck className="size-3.5" aria-hidden />
                      Same title as a job you applied to on {job.similarAppliedOn}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-end gap-1">
                {job.url && <ApplyLink url={job.url} label={label} job={job} />}
                <AppliedJobDialog
                  job={job}
                  onApplied={resolve}
                  trigger={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Mark ${label} as applied without opening it`}
                    >
                      <Send aria-hidden />
                      Mark applied
                    </Button>
                  }
                />
                <DeleteJobButton jobId={job.id} label={label} onDeleted={resolve} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Title if known, otherwise the link's host and path, so every row is recognisable. */
function displayName(job: InboxJob): string {
  if (job.title) return job.title;
  if (!job.url) return "Untitled job";
  const url = new URL(job.url);
  return `${url.hostname.replace(/^www\./, "")}${url.pathname === "/" ? "" : url.pathname}`;
}
