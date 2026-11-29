import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import { importAlertEmails, recordGmailCheck } from "@/features/ingest/import-alerts";
import { getIngestEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** Keeps a batch well under Vercel's ~4.5 MB request limit. */
const MAX_BODY_BYTES = 4_000_000;

const payloadSchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        html: z.string().max(1_500_000),
      }),
    )
    .max(10),
});

/**
 * Receives job-alert emails from the Gmail Apps Script (see scripts/gmail-job-alerts.gs)
 * and adds the jobs to the owner's inbox. Authenticated by a shared Bearer secret.
 */
export async function POST(request: Request) {
  const env = getIngestEnv();
  if (!env) {
    return NextResponse.json({ error: "Gmail import is not configured" }, { status: 503 });
  }

  if (!isAuthorized(request.headers.get("authorization"), env.INGEST_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Payload too large: send fewer emails per request" },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient(env.SUPABASE_SECRET_KEY);
    const summary = await importAlertEmails(supabase, env.OWNER_USER_ID, parsed.data.messages);
    await recordGmailCheck(supabase, env.OWNER_USER_ID);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("Gmail import failed", error);
    return NextResponse.json({ error: "Import failed" }, { status: 500 });
  }
}

/** Constant-time comparison, so the secret can't be guessed from response timings. */
function isAuthorized(header: string | null, secret: string): boolean {
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const given = Buffer.from(token);
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
