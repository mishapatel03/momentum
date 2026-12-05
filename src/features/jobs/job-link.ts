/**
 * A short, readable form of a job link for lists: no "https://", "www." or trailing slash,
 * and only the query parameters that identify the job (Indeed's jk, Greenhouse's gh_jid…).
 * This is what tells two jobs apart, even when their titles are the same.
 */
const ID_PARAMS = new Set([
  "jk",
  "vjk",
  "jl",
  "joblistingid",
  "currentjobid",
  "gh_jid",
  "id",
  "jobid",
  "job_id",
  "req",
  "reqid",
  "requisitionid",
  "postingid",
]);

export function shortJobLink(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  const host = parsed.hostname.replace(/^www\./, "");
  const path = parsed.pathname.replace(/\/+$/, "");
  const ids = [...parsed.searchParams].filter(([key]) => ID_PARAMS.has(key.toLowerCase()));
  const query = ids.length > 0 ? `?${ids.map(([k, v]) => `${k}=${v}`).join("&")}` : "";
  return `${host}${path}${query}`;
}
