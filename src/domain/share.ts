import { normalizeJobUrl } from "./jobs";

export type SharedInput = { title?: string | null; text?: string | null; url?: string | null };
export type SharedJob = { url: string | null; title: string | null; company: string | null };

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/i;
/** LinkedIn's share text: "Check out this job at Acme: Senior Frontend Engineer https://…" */
const LINKEDIN_SHARE = /job at (.+?):\s*(.+?)\s*(?:https?:\/\/|$)/i;
/** Generic share titles that aren't a job title. */
const NOT_A_TITLE = /^(linkedin|indeed|naukri|wellfound|job|jobs|share)$/i;

/**
 * Turns whatever an Android app put in the share sheet into a job link (+ title/company
 * when we can tell). Apps differ: some send `url`, LinkedIn puts the link inside `text`.
 */
export function parseSharedJob({ title, text, url }: SharedInput): SharedJob {
  const rawUrl = url?.trim() || text?.match(URL_IN_TEXT)?.[0] || title?.match(URL_IN_TEXT)?.[0];
  const cleaned = rawUrl?.replace(/[).,;!?]+$/, ""); // punctuation glued to the end of a link
  const jobUrl = cleaned ? normalizeJobUrl(cleaned) : null;

  const linkedIn = text?.match(LINKEDIN_SHARE);
  if (linkedIn) {
    return { url: jobUrl, company: clip(linkedIn[1]), title: clip(linkedIn[2]) };
  }

  const sharedTitle = title?.trim();
  const usableTitle =
    sharedTitle && !URL_IN_TEXT.test(sharedTitle) && !NOT_A_TITLE.test(sharedTitle)
      ? sharedTitle
      : null;

  return { url: jobUrl, title: clip(usableTitle), company: null };
}

function clip(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 200) : null;
}
