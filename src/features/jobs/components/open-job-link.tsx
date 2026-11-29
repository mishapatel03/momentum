"use client";

import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { JobToCheck } from "../apply-check";
import { rememberOpenedJob } from "../apply-check";

type ApplyLinkProps = { url: string; label: string; job: JobToCheck };

/** Opens the posting to apply there, and remembers it so the app asks "Have you applied?" on return. */
export function ApplyLink({ url, label, job }: ApplyLinkProps) {
  return (
    <Button asChild size="sm">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          const { id, title, company, platform } = job;
          rememberOpenedJob(safeStorage(), { id, title, company, platform }, Date.now());
        }}
        aria-label={`Apply to ${label} (opens the job posting)`}
      >
        Apply
        <ExternalLink aria-hidden />
      </a>
    </Button>
  );
}

export function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
