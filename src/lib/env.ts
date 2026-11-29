import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

let cached: PublicEnv | undefined;

/**
 * Validated public env vars. Read lazily so `next build` works without them,
 * but fails loudly with a clear message on first use if they're missing.
 */
export function getPublicEnv(): PublicEnv {
  if (cached) return cached;

  // NEXT_PUBLIC_* vars must be referenced statically so Next.js can inline them.
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!result.success) {
    const missing = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid or missing env vars: ${missing}. See .env.example.`);
  }

  cached = result.data;
  return cached;
}

const ingestEnvSchema = z.object({
  /** Server-only Supabase secret key (bypasses RLS). Used only by the Gmail ingest endpoint. */
  SUPABASE_SECRET_KEY: z.string().min(20),
  /** Shared secret the Gmail Apps Script sends as a Bearer token. */
  INGEST_SECRET: z.string().min(32, "INGEST_SECRET must be at least 32 characters"),
  /** The single user whose inbox receives imported jobs. */
  OWNER_USER_ID: z.uuid(),
});

export type IngestEnv = z.infer<typeof ingestEnvSchema>;

/** Server-only env for the Gmail ingest endpoint, or null when it isn't configured. */
export function getIngestEnv(): IngestEnv | null {
  const result = ingestEnvSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    INGEST_SECRET: process.env.INGEST_SECRET,
    OWNER_USER_ID: process.env.OWNER_USER_ID,
  });
  return result.success ? result.data : null;
}
