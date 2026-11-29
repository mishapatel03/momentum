import { describe, expect, it } from "vitest";

import {
  APPLY_CHECK_KEY,
  APPLY_CHECK_MAX_AGE_MS,
  clearPendingCheck,
  readPendingCheck,
  rememberOpenedJob,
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

describe("apply check", () => {
  it("asks about a job opened a little while ago", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 1_000);
    expect(readPendingCheck(storage, 1_000 + 60_000)).toMatchObject({ id: "job-1", title: "SWE" });
  });

  it("doesn't ask when you come straight back (a mis-tap)", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 1_000);
    expect(readPendingCheck(storage, 2_000)).toBeNull();
    expect(storage.data.has(APPLY_CHECK_KEY)).toBe(true); // still asks later
  });

  it("forgets postings opened too long ago", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    expect(readPendingCheck(storage, APPLY_CHECK_MAX_AGE_MS + 1)).toBeNull();
    expect(storage.data.has(APPLY_CHECK_KEY)).toBe(false);
  });

  it("clears after answering", () => {
    const storage = memoryStorage();
    rememberOpenedJob(storage, job, 0);
    clearPendingCheck(storage);
    expect(readPendingCheck(storage, 60_000)).toBeNull();
  });

  it("survives corrupt or blocked storage", () => {
    const corrupt = memoryStorage();
    corrupt.data.set(APPLY_CHECK_KEY, "{not json");
    expect(readPendingCheck(corrupt, 0)).toBeNull();

    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => rememberOpenedJob(blocked, job, 0)).not.toThrow();
    expect(readPendingCheck(blocked, 60_000)).toBeNull();
  });
});
