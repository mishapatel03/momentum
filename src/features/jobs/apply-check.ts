import type { JobPlatform } from "@/domain/jobs";

/**
 * Remembers which inbox job's posting was just opened, so the app can ask
 * "Did you apply?" when the user comes back. Kept in localStorage because a phone
 * may reload the app after switching back from the LinkedIn app.
 */
export type PendingApplyCheck = {
  id: string;
  title: string | null;
  company: string | null;
  platform: JobPlatform;
  openedAt: number;
};

export const APPLY_CHECK_KEY = "momentum:apply-check";
/** Don't ask about a posting opened more than this long ago. */
export const APPLY_CHECK_MAX_AGE_MS = 12 * 60 * 60 * 1000;
/** Coming back within a few seconds (a mis-tap) isn't worth a question. */
export const APPLY_CHECK_MIN_AGE_MS = 3_000;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

export function rememberOpenedJob(
  storage: Storage | undefined,
  job: Omit<PendingApplyCheck, "openedAt">,
  now: number,
): void {
  try {
    storage?.setItem(APPLY_CHECK_KEY, JSON.stringify({ ...job, openedAt: now }));
  } catch {
    // Storage blocked or full: the prompt is a nicety, so skip it silently.
  }
}

/** The job to ask about, or null when there's nothing (or nothing worth asking yet). */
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

  const age = now - pending.openedAt;
  if (typeof pending.id !== "string" || !Number.isFinite(age) || age > APPLY_CHECK_MAX_AGE_MS) {
    clearPendingCheck(storage);
    return null;
  }
  return age >= APPLY_CHECK_MIN_AGE_MS ? pending : null;
}

export function clearPendingCheck(storage: Storage | undefined): void {
  try {
    storage?.removeItem(APPLY_CHECK_KEY);
  } catch {
    // ignore
  }
}
