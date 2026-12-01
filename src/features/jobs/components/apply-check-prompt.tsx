"use client";

import { Clock, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { deleteJob } from "../actions";
import type { PendingApplyCheck } from "../apply-check";
import type { InboxJob } from "../queries";
import { clearPendingCheck, readPendingCheck, snoozeCheck } from "../apply-check";
import { AppliedJobDialog } from "./applied-job-dialog";
import { safeStorage } from "./open-job-link";

/**
 * After opening a posting with "Apply", coming back to the app asks "Have you applied?":
 * Remind me later (asks again in an hour) · Yes, applied (prefilled confirm) · Not interested (delete).
 */
type ApplyCheckPromptProps = {
  inboxJobs: InboxJob[];
  /** The job left the inbox (applied or deleted): hide it right away. */
  onResolved: (jobId: string) => void;
};

export function ApplyCheckPrompt({ inboxJobs, onResolved }: ApplyCheckPromptProps) {
  const [pending, setPending] = useState<PendingApplyCheck | null>(null);
  // What the dialog shows; kept after answering so the text doesn't change while it fades out.
  const [asked, setAsked] = useState<PendingApplyCheck | null>(null);
  const [confirming, setConfirming] = useState<InboxJob | null>(null);
  const [isDeleting, startDelete] = useTransition();

  const check = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    const found = readPendingCheck(safeStorage(), Date.now());
    if (!found) return;
    if (!inboxJobs.some((job) => job.id === found.id)) {
      clearPendingCheck(safeStorage()); // already applied or deleted meanwhile
      return;
    }
    setPending(found);
    setAsked(found);
  }, [inboxJobs]);

  useEffect(() => {
    // Also check once on load: a phone may reload the app while the user was away.
    const initial = window.setTimeout(check, 0);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearTimeout(initial);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [check]);

  function remindLater() {
    if (pending) snoozeCheck(safeStorage(), pending, Date.now());
    setPending(null);
    toast("We'll ask again in an hour");
  }

  function applied() {
    clearPendingCheck(safeStorage());
    setConfirming(inboxJobs.find((job) => job.id === pending?.id) ?? null);
    setPending(null);
  }

  function remove() {
    const job = pending;
    if (!job) return;
    startDelete(async () => {
      const result = await deleteJob(job.id);
      if (result.ok) {
        clearPendingCheck(safeStorage());
        setPending(null);
        onResolved(job.id);
        toast.success("Deleted. It won't be imported again.");
      } else {
        toast.error(result.message);
      }
    });
  }

  const name = asked?.title ?? "this job";

  return (
    <>
      {/* Closing it any other way (Esc, tapping outside) counts as "Remind me later". */}
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && remindLater()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Have you applied?</AlertDialogTitle>
            <AlertDialogDescription>
              You opened <strong className="text-foreground">{name}</strong>
              {asked?.company ? ` at ${asked.company}` : ""}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
            <Button type="button" onClick={applied} disabled={isDeleting} autoFocus>
              Yes, applied 🎯
            </Button>
            <Button type="button" variant="outline" onClick={remindLater} disabled={isDeleting}>
              <Clock aria-hidden />
              Remind me later
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              onClick={remove}
              disabled={isDeleting}
            >
              <Trash2 aria-hidden />
              {isDeleting ? "Deleting…" : "Not interested · delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {confirming && (
        <AppliedJobDialog
          key={confirming.id}
          job={confirming}
          open
          onOpenChange={(open) => !open && setConfirming(null)}
          onApplied={onResolved}
        />
      )}
    </>
  );
}
