"use client";

import { useCallback, useEffect, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { PendingApplyCheck } from "../apply-check";
import { clearPendingCheck, readPendingCheck } from "../apply-check";
import { AppliedJobDialog } from "./applied-job-dialog";
import { safeStorage } from "./open-job-link";

/**
 * After opening a posting from the inbox, coming back to the app asks
 * "Did you apply?". Yes opens the usual (prefilled) mark-as-applied dialog.
 */
export function ApplyCheckPrompt({ inboxIds }: { inboxIds: string[] }) {
  const [pending, setPending] = useState<PendingApplyCheck | null>(null);
  // What the dialog shows; kept after answering so the text doesn't change while it fades out.
  const [asked, setAsked] = useState<PendingApplyCheck | null>(null);
  const [confirming, setConfirming] = useState<PendingApplyCheck | null>(null);

  const check = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    const found = readPendingCheck(safeStorage(), Date.now());
    if (!found) return;
    if (!inboxIds.includes(found.id)) {
      clearPendingCheck(safeStorage()); // already applied or deleted meanwhile
      return;
    }
    setPending(found);
    setAsked(found);
  }, [inboxIds]);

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

  function answer(applied: boolean) {
    clearPendingCheck(safeStorage());
    if (applied) setConfirming(pending);
    setPending(null);
  }

  const name = asked?.title ?? "this job";

  return (
    <>
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && answer(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Did you apply?</AlertDialogTitle>
            <AlertDialogDescription>
              You opened <strong className="text-foreground">{name}</strong>
              {asked?.company ? ` at ${asked.company}` : ""}. Did you send an application?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => answer(false)}>Not yet</AlertDialogCancel>
            <AlertDialogAction onClick={() => answer(true)}>Yes, I applied 🎯</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {confirming && (
        <AppliedJobDialog
          key={confirming.id}
          job={confirming}
          open
          onOpenChange={(open) => !open && setConfirming(null)}
        />
      )}
    </>
  );
}
