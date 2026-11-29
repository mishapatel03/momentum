import { describe, expect, it } from "vitest";

import {
  APPLY_CHECK_KEY,
  clearPendingCheck,
  FORGET_AFTER_MS,
  readPendingCheck,
  rememberOpenedJob,
  SNOOZE_MS,
  snoozeCheck,
} from "./apply-check";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const job = { id: "job-1", title: "SWE", company: "Acme", platform: "linkedin" as const };
const MINUTE = 60_000;

describe("apply check", () => {
  it("asks about a job opened a little while ago", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    expect(readPendingCheck(storage, MINUTE)).toMatchObject({ id: "job-1", title: "SWE" });
  });

  it("doesn't ask when you come straight back (a mis-tap), but still asks later", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    expect(readPendingCheck(storage, 1_000)).toBeNull();
    expect(readPendingCheck(storage, MINUTE)).not.toBeNull();
  });

  it("'Remind me later' waits an hour, then asks again", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    snoozeCheck(storage, job, MINUTE);
    expect(readPendingCheck(storage, MINUTE + SNOOZE_MS - 1)).toBeNull();
    expect(readPendingCheck(storage, MINUTE + SNOOZE_MS)).toMatchObject({ id: "job-1" });
  });

  it("forgets a question that has been due for over a day", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    expect(readPendingCheck(storage, FORGET_AFTER_MS + MINUTE)).toBeNull();
    expect(storage.data.has(APPLY_CHECK_KEY)).toBe(false);
  });

  it("clears after answering", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    clearPendingCheck(storage);
    expect(readPendingCheck(storage, MINUTE)).toBeNull();
  });

  it("ignores data from an older version of the app", () => {
    const storage = memoryStorage();
    storage.data.set(APPLY_CHECK_KEY, JSON.stringify({ ...job, openedAt: 0 }));
    expect(readPendingCheck(storage, MINUTE)).toBeNull();
    expect(storage.data.has(APPLY_CHECK_KEY)).toBe(false);
  });

  it("survives corrupt or blocked storage", () => {
    const corrupt = memoryStorage();
    corrupt.data.set(APPLY_CHECK_KEY, "{not json");
    expect(readPendingCheck(corrupt, 0)).toBeNull();

    const fail = () => {
      throw new Error("blocked");
    };
    const blocked = { getItem: fail, setItem: fail, removeItem: fail };
    expect(() => rememberOpenedJob(blocked, job, 0)).not.toThrow();
    expect(() => snoozeCheck(blocked, job, 0)).not.toThrow();
    expect(readPendingCheck(blocked, MINUTE)).toBeNull();
  });
});
