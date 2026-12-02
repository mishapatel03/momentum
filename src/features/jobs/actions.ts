"use server";

import { refresh } from "next/cache";

import { detectPlatform } from "@/domain/jobs";
import { isPipelineStatus } from "@/domain/pipeline";
import { RULES } from "@/domain/rules";
import { requireUser } from "@/features/auth/session";
import { formValues, toFieldErrors } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

import type {
  AddToInboxField,
  AddToInboxState,
  AppliedField,
  AppliedFormState,
  EditJobField,
  EditJobState,
} from "./schema";
import {
  addAppliedJobSchema,
  addToInboxSchema,
  jobIdSchema,
  makeEditJobSchema,
  markAppliedSchema,
} from "./schema";

const UNIQUE_VIOLATION = "23505";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The job already saved under this link, matched by the job's own ID (job_url_key), so a
 * different link to the same posting still matches. Titles are never compared.
 */
async function findSavedJobByLink(
  supabase: SupabaseServerClient,
  userId: string,
  url: string,
): Promise<{ status: string } | null> {
  const { data: key, error: keyError } = await supabase.rpc("job_url_key", { url });
  if (keyError) throw keyError;
  const { data, error } = await supabase
    .from("jobs")
    .select("status")
    .eq("user_id", userId)
    .eq("url_key", key)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function addToInbox(
  _prev: AddToInboxState,
  formData: FormData,
): Promise<AddToInboxState> {
  const user = await requireUser();

  const values = formValues(formData, ["url", "title", "company"]);

  const parsed = addToInboxSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors<AddToInboxField>(parsed.error), values };
  }

  const { url, title, company } = parsed.data;
  const supabase = await createClient();

  if (url) {
    const saved = await findSavedJobByLink(supabase, user.id, url);
    if (saved) {
      const message =
        saved.status === "inbox"
          ? "This job is already in your inbox"
          : "You already applied to this job (it's in Applied)";
      return { status: "error", fieldErrors: { url: message }, values };
    }
  }

  const { error } = await supabase.from("jobs").insert({
    user_id: user.id,
    url,
    title,
    company,
    platform: url ? detectPlatform(url) : "other",
  });

  if (error?.code === UNIQUE_VIOLATION) {
    return { status: "error", fieldErrors: { url: "You've already saved this job" }, values };
  }
  if (error) {
    console.error("addToInbox failed", error);
    return { status: "error", message: "Couldn't save the job. Please try again.", values };
  }

  refresh();
  return { status: "success", message: "Saved to inbox" };
}

export type DeleteJobResult = { ok: true } | { ok: false; message: string };

/**
 * "Not interested": permanently deletes the job and its history. Only its job key
 * (e.g. "linkedin:4012345678") is kept, so Gmail alerts never import it again.
 * RLS still decides which job may be deleted (the function runs as the user).
 */
export async function deleteJob(jobId: string): Promise<DeleteJobResult> {
  await requireUser();
  const id = jobIdSchema.safeParse(jobId);
  if (!id.success) return { ok: false, message: "Invalid job" };

  const supabase = await createClient();
  const { data: deleted, error } = await supabase.rpc("dismiss_job", { p_job_id: id.data });

  if (error) {
    console.error("deleteJob failed", error);
    return { ok: false, message: "Couldn't delete the job. Please try again." };
  }
  if (!deleted) return { ok: false, message: "That job no longer exists." };

  refresh();
  return { ok: true };
}

const APPLY_FAILED = "Couldn't save the job. Please try again.";

/** Moves an inbox job into the pipeline. The DB trigger logs the status change. */
export async function markApplied(
  jobId: string,
  _prev: AppliedFormState,
  formData: FormData,
): Promise<AppliedFormState> {
  const user = await requireUser();
  const values = formValues(formData, ["title", "company", "platform"]);

  const id = jobIdSchema.safeParse(jobId);
  if (!id.success) return { status: "error", message: "Invalid job", values };

  const parsed = markAppliedSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors<AppliedField>(parsed.error), values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .update({ ...parsed.data, status: "applied", applied_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .eq("status", "inbox") // only from the inbox: never re-applies or moves a pipeline job
    .select("id");

  if (error) {
    console.error("markApplied failed", error);
    return { status: "error", message: APPLY_FAILED, values };
  }
  if (data.length === 0) {
    refresh();
    return { status: "error", message: "This job isn't in your inbox anymore." };
  }

  refresh();
  return { status: "success", message: "Nice! Marked as applied 🎯" };
}

/** Adds a job straight into the pipeline as applied. */
export async function addAppliedJob(
  _prev: AppliedFormState,
  formData: FormData,
): Promise<AppliedFormState> {
  const user = await requireUser();
  const values = formValues(formData, ["title", "company", "platform", "url"]);

  const parsed = addAppliedJobSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors<AppliedField>(parsed.error), values };
  }

  const supabase = await createClient();

  if (parsed.data.url) {
    const saved = await findSavedJobByLink(supabase, user.id, parsed.data.url);
    if (saved) {
      const message =
        saved.status === "inbox"
          ? "This job is in your inbox. Use Mark applied there."
          : "You already applied to this job (it's in Applied)";
      return { status: "error", fieldErrors: { url: message }, values };
    }
  }

  const { error } = await supabase.from("jobs").insert({
    ...parsed.data,
    user_id: user.id,
    status: "applied",
    applied_at: new Date().toISOString(),
  });

  if (error?.code === UNIQUE_VIOLATION) {
    return {
      status: "error",
      fieldErrors: { url: "This job is already saved. Mark it as applied from your inbox." },
      values,
    };
  }
  if (error) {
    console.error("addAppliedJob failed", error);
    return { status: "error", message: APPLY_FAILED, values };
  }

  refresh();
  return { status: "success", message: "Nice! Application added 🎯" };
}

export type MoveJobResult = { ok: true } | { ok: false; message: string };

/** Moves a pipeline job to another pipeline status. The DB trigger logs the change. */
export async function moveJob(jobId: string, to: string): Promise<MoveJobResult> {
  const user = await requireUser();
  const id = jobIdSchema.safeParse(jobId);
  if (!id.success || !isPipelineStatus(to)) return { ok: false, message: "Invalid move" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .update({ status: to })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .neq("status", "inbox")
    .select("id");

  if (error) {
    console.error("moveJob failed", error);
    return { ok: false, message: "Couldn't move the job. Please try again." };
  }
  if (data.length === 0) return { ok: false, message: "That job no longer exists." };

  refresh();
  return { ok: true };
}

/** Saves edits to a job's details and notes. Status is changed separately (moveJob / markApplied). */
export async function updateJob(
  jobId: string,
  _prev: EditJobState,
  formData: FormData,
): Promise<EditJobState> {
  const user = await requireUser();
  const values = formValues(formData, ["title", "company", "url", "platform", "notes"]);

  const id = jobIdSchema.safeParse(jobId);
  if (!id.success) return { status: "error", message: "Invalid job", values };

  const supabase = await createClient();
  // Validation depends on the current status, so read it first.
  const { data: current, error: readError } = await supabase
    .from("jobs")
    .select("status")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError) {
    console.error("updateJob: read failed", readError);
    return { status: "error", message: "Couldn't save changes. Please try again.", values };
  }
  if (!current) return { status: "error", message: "That job no longer exists." };

  const parsed = makeEditJobSchema(current.status).safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors<EditJobField>(parsed.error), values };
  }

  const { error } = await supabase
    .from("jobs")
    .update(parsed.data)
    .eq("id", id.data)
    .eq("user_id", user.id);

  if (error?.code === UNIQUE_VIOLATION) {
    return {
      status: "error",
      fieldErrors: { url: "Another saved job already has this link" },
      values,
    };
  }
  if (error) {
    console.error("updateJob failed", error);
    return { status: "error", message: "Couldn't save changes. Please try again.", values };
  }

  refresh();
  return { status: "success", message: "Changes saved", values };
}

export type LogFollowUpResult = { ok: true } | { ok: false; message: string };

/** Records that a follow-up was sent. Only for jobs still waiting in "applied". */
export async function logFollowUp(jobId: string): Promise<LogFollowUpResult> {
  const user = await requireUser();
  const id = jobIdSchema.safeParse(jobId);
  if (!id.success) return { ok: false, message: "Invalid job" };

  const supabase = await createClient();
  const [job, sent] = await Promise.all([
    supabase.from("jobs").select("status").eq("id", id.data).eq("user_id", user.id).maybeSingle(),
    supabase
      .from("job_events")
      .select("id", { count: "exact", head: true })
      .eq("job_id", id.data)
      .eq("user_id", user.id)
      .eq("type", "follow_up_sent"),
  ]);

  if (job.error || sent.error) {
    console.error("logFollowUp: read failed", job.error ?? sent.error);
    return { ok: false, message: "Couldn't save the follow-up. Please try again." };
  }
  if (!job.data) return { ok: false, message: "That job no longer exists." };
  if (job.data.status !== "applied") {
    return { ok: false, message: "This job already got a reply, so no follow-up is needed." };
  }
  // Guards against double taps: there are only so many reminders per job.
  if ((sent.count ?? 0) >= RULES.followUpAfterDays.length) {
    return { ok: false, message: "All follow-ups for this job are already done." };
  }

  const { error } = await supabase
    .from("job_events")
    .insert({ user_id: user.id, job_id: id.data, type: "follow_up_sent" });

  if (error) {
    console.error("logFollowUp failed", error);
    return { ok: false, message: "Couldn't save the follow-up. Please try again." };
  }

  refresh();
  return { ok: true };
}
