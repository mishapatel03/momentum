import { normalizeJobUrl } from "./jobs";

export type AlertJob = { url: string; title: string | null };

const MAX_JOBS_PER_EMAIL = 50;
const ANCHOR = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi;
/** Link texts that are buttons, not job titles. */
const GENERIC_TEXT =
  /^(view( the)? job|apply( now)?|easy apply|see (all|more)( jobs)?|view all|unsubscribe|learn more|more jobs|search jobs|jobs|job alert|manage alerts?|view details)$/i;

/**
 * Finds job postings in a LinkedIn, Indeed, Naukri or Wellfound job-alert email.
 * Tracking redirects are unwrapped and every link is reduced to its canonical job URL,
 * so the same job from two alerts is recognised as one.
 */
export function extractAlertJobs(html: string): AlertJob[] {
  const jobs = new Map<string, string | null>();

  for (const match of html.matchAll(ANCHOR)) {
    const href = decodeEntities(match[1] ?? match[2] ?? "");
    const url = canonicalJobUrl(href);
    if (!url) continue;

    const text = cleanText(match[3] ?? "");
    const title = text.length >= 3 && text.length <= 200 && !GENERIC_TEXT.test(text) ? text : null;
    // Keep the first real title seen for each job (alerts often link a job 2–3 times).
    if (!jobs.has(url) || (jobs.get(url) === null && title)) jobs.set(url, title);
    if (jobs.size >= MAX_JOBS_PER_EMAIL) break;
  }

  return [...jobs].map(([url, title]) => ({ url, title }));
}

/** The canonical job URL behind a link (unwrapping redirects), or null if it isn't a job. */
export function canonicalJobUrl(href: string): string | null {
  for (const candidate of unwrap(href)) {
    let url: URL;
    try {
      url = new URL(candidate);
    } catch {
      continue;
    }
    const host = url.hostname.toLowerCase();

    const linkedIn = /^\/(?:comm\/)?jobs\/view\/(?:[^/]*?-)?(\d{6,})/.exec(url.pathname);
    if (/(^|\.)linkedin\.com$/.test(host) && linkedIn) {
      return `https://www.linkedin.com/jobs/view/${linkedIn[1]}`;
    }

    const jk = url.searchParams.get("jk") ?? url.searchParams.get("vjk");
    if (/(^|\.)indeed\.[a-z.]+$/.test(host) && jk && /^[a-z0-9]+$/i.test(jk)) {
      return `https://${host}/viewjob?jk=${jk}`;
    }

    if (/(^|\.)naukri\.com$/.test(host) && url.pathname.startsWith("/job-listings-")) {
      return normalizeJobUrl(`https://www.naukri.com${url.pathname}`);
    }

    if (/(^|\.)wellfound\.com$/.test(host) && /^\/jobs\/\d+/.test(url.pathname)) {
      return normalizeJobUrl(`https://wellfound.com${url.pathname}`);
    }
  }
  return null;
}

/** The link itself plus any URL hidden in its query string (click-tracking redirects). */
function unwrap(href: string): string[] {
  const found = [href];
  try {
    const url = new URL(href);
    for (const value of url.searchParams.values()) {
      if (/^https?:\/\//i.test(value)) found.push(...unwrap(value));
    }
  } catch {
    // not a URL: the caller skips it
  }
  return found;
}

function cleanText(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}
