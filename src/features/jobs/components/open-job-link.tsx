"use client";

import { ExternalLink } from "lucide-react";

import type { JobPlatform } from "@/domain/jobs";

import { rememberOpenedJob } from "../apply-check";

type OpenJobLinkProps = {
  url: string;
  label: string;
  job: { id: string; title: string | null; company: string | null; platform: JobPlatform };
};

/** Opens the posting and remembers it, so the app can ask "Did you apply?" on return. */
export function OpenJobLink({ url, label, job }: OpenJobLinkProps) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => rememberOpenedJob(safeStorage(), job, Date.now())}
      className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
      aria-label={`Open ${label}`}
    >
      <ExternalLink className="size-4" aria-hidden />
    </a>
  );
}

export function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
