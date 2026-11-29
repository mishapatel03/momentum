import type { JobPlatform } from "@/domain/jobs";

/**
 * Remembers which inbox job's posting was just opened, so the app can ask
 * "Have you applied?" when the user comes back. Kept in localStorage because a phone
 * may reload the app after switching back from the job site or app.
 */
export type PendingApplyCheck = {
  id: string;
  title: string | null;
  company: string | null;
  platform: JobPlatform;
  /** Don't ask before this time (ms): a short delay after opening, or the snooze. */
  askAfter: number;
};

export type JobToCheck = Omit<PendingApplyCheck, "askAfter">;

export const APPLY_CHECK_KEY = "momentum:apply-check";
/** Coming back within a few seconds (a mis-tap) isn't worth a question. */
export const ASK_DELAY_MS = 3_000;
/** "Remind me later" asks again on the first return after this long. */
export const SNOOZE_MS = 60 * 60 * 1000;
/** Stop asking about a job this long after it became due. */
export const FORGET_AFTER_MS = 24 * 60 * 60 * 1000;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

/** The posting was just opened: ask about it on return. */
export function rememberOpenedJob(
  storage: Storage | undefined,
  job: JobToCheck,
  now: number,
): void {
  write(storage, { ...job, askAfter: now + ASK_DELAY_MS });
}

/** "Remind me later": ask again on the first return after the snooze. */
export function snoozeCheck(storage: Storage | undefined, job: JobToCheck, now: number): void {
  write(storage, { ...job, askAfter: now + SNOOZE_MS });
}

/** The job to ask about now, or null when there's nothing (or it isn't time yet). */
export function readPendingCheck(
  storage: Storage | undefined,
  now: number,
): PendingApplyCheck | null {
  let raw: string | null;
  try {
    raw = storage?.getItem(APPLY_CHECK_KEY) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;

  let pending: PendingApplyCheck;
  try {
    pending = JSON.parse(raw) as PendingApplyCheck;
  } catch {
    clearPendingCheck(storage);
    return null;
  }

  if (typeof pending.id !== "string" || !Number.isFinite(pending.askAfter)) {
    clearPendingCheck(storage); // corrupt, or written by an older version of the app
    return null;
  }
  if (now - pending.askAfter > FORGET_AFTER_MS) {
    clearPendingCheck(storage);
    return null;
  }
  return now >= pending.askAfter ? pending : null;
}

export function clearPendingCheck(storage: Storage | undefined): void {
  try {
    storage?.removeItem(APPLY_CHECK_KEY);
  } catch {
    // ignore
  }
}

function write(storage: Storage | undefined, pending: PendingApplyCheck): void {
  try {
    storage?.setItem(APPLY_CHECK_KEY, JSON.stringify(pending));
  } catch {
    // Storage blocked or full: the prompt is a nicety, so skip it silently.
  }
}
