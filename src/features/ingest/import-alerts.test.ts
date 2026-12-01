import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { createAdminClient } from "@/lib/supabase/admin";

import { importAlertEmails, recordGmailCheck } from "./import-alerts";

type Row = Record<string, unknown>;

/** In-memory stand-in for the few query-builder calls the importer uses. */
function fakeDb(tables: Record<string, Row[]>, failInsertInto?: string) {
  const from = (table: string) => {
    const filters: [string, (value: unknown) => boolean][] = [];
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => (filters.push([column, (v) => v === value]), query),
      in: (column: string, values: unknown[]) => (
        filters.push([column, (v) => values.includes(v)]),
        query
      ),
      then: (resolve: (result: { data: Row[]; error: null }) => void) =>
        resolve({
          data: (tables[table] ?? []).filter((row) => filters.every(([c, test]) => test(row[c]))),
          error: null,
        }),
      update: (changes: Row) => ({
        eq: async (column: string, value: unknown) => {
          for (const row of tables[table] ?? [])
            if (row[column] === value) Object.assign(row, changes);
          return { error: null };
        },
      }),
      insert: async (rows: Row[] | Row) => {
        if (table === failInsertInto) return { error: new Error("boom") };
        (tables[table] ??= []).push(...(Array.isArray(rows) ? rows : [rows]));
        return { error: null };
      },
    };
    return query;
  };
  /** Stand-in for import_inbox_jobs: skips jobs whose key is already saved (keyed here by URL). */
  const rpc = async (name: string, args: { p_user_id: string; p_jobs: Row[] }) => {
    if (name !== "import_inbox_jobs") throw new Error(`unexpected rpc ${name}`);
    if (failInsertInto === "jobs") return { data: null, error: new Error("boom") };
    const jobs = (tables.jobs ??= []);
    let added = 0;
    for (const job of args.p_jobs) {
      if (jobs.some((row) => row.user_id === args.p_user_id && row.url === job.url)) continue;
      jobs.push({ ...job, user_id: args.p_user_id, status: "inbox" });
      added++;
    }
    return { data: added, error: null };
  };
  return { from, rpc } as unknown as ReturnType<typeof createAdminClient>;
}

const OWNER = "owner-id";
const alert = (id: string, ...jobIds: number[]) => ({
  id,
  html: jobIds
    .map((n) => `<a href="https://www.linkedin.com/comm/jobs/view/${n}/?t=1">Job ${n}</a>`)
    .join(""),
});

describe("importAlertEmails", () => {
  it("adds new jobs to the inbox and logs the email", async () => {
    const tables: Record<string, Row[]> = { jobs: [], email_imports: [] };
    const summary = await importAlertEmails(fakeDb(tables), OWNER, [
      alert("m1", 4000000001, 4000000002),
    ]);

    expect(summary).toEqual({ emails: 1, skippedEmails: 0, jobsFound: 2, jobsAdded: 2 });
    expect(tables.jobs).toEqual([
      expect.objectContaining({
        user_id: OWNER,
        url: "https://www.linkedin.com/jobs/view/4000000001",
        title: "Job 4000000001",
        status: "inbox",
        platform: "linkedin",
      }),
      expect.objectContaining({ url: "https://www.linkedin.com/jobs/view/4000000002" }),
    ]);
    expect(tables.email_imports).toEqual([
      { user_id: OWNER, message_id: "m1", jobs_found: 2, jobs_added: 2 },
    ]);
  });

  it("skips emails it already imported", async () => {
    const tables = { jobs: [], email_imports: [{ user_id: OWNER, message_id: "m1" }] };
    const summary = await importAlertEmails(fakeDb(tables), OWNER, [alert("m1", 4000000001)]);
    expect(summary).toMatchObject({ skippedEmails: 1, jobsAdded: 0 });
    expect(tables.jobs).toHaveLength(0);
  });

  it("never re-adds a job that's already saved, in any status", async () => {
    const tables: Record<string, Row[]> = {
      jobs: [
        {
          user_id: OWNER,
          url: "https://www.linkedin.com/jobs/view/4000000001",
          status: "interview",
        },
      ],
      email_imports: [],
    };
    const summary = await importAlertEmails(fakeDb(tables), OWNER, [
      alert("m2", 4000000001, 4000000003),
    ]);
    expect(summary).toMatchObject({ jobsFound: 2, jobsAdded: 1 });
    expect(tables.jobs).toHaveLength(2);
  });

  it("doesn't mark an email as imported if saving its jobs failed (so it's retried)", async () => {
    const tables: Record<string, Row[]> = { jobs: [], email_imports: [] };
    await expect(
      importAlertEmails(fakeDb(tables, "jobs"), OWNER, [alert("m3", 4000000004)]),
    ).rejects.toThrow("boom");
    expect(tables.email_imports).toHaveLength(0);
  });
});

describe("recordGmailCheck", () => {
  it("stamps the owner's settings with the check-in time", async () => {
    const tables: Record<string, Row[]> = {
      settings: [
        { user_id: OWNER, gmail_checked_at: null },
        { user_id: "someone-else", gmail_checked_at: null },
      ],
    };
    await recordGmailCheck(fakeDb(tables), OWNER);
    expect(tables.settings?.[0]?.gmail_checked_at).toEqual(expect.any(String));
    expect(tables.settings?.[1]?.gmail_checked_at).toBeNull();
  });
});
