/** Job titles compared loosely: case, punctuation and extra spaces don't matter. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export type AppliedJobRef = { title: string; company: string | null; appliedAt: string };

/**
 * The most recent job already applied to that this one could be confused with:
 * same title, and the same company (or a company we don't know, as with Gmail imports).
 * A hint only. Two postings with the same title can be genuinely different jobs.
 */
export function findSimilarApplied(
  job: { title: string | null; company: string | null },
  applied: readonly AppliedJobRef[],
): AppliedJobRef | null {
  if (!job.title) return null;
  const title = normalizeTitle(job.title);
  if (!title) return null;
  const company = job.company ? normalizeTitle(job.company) : null;

  let best: AppliedJobRef | null = null;
  for (const candidate of applied) {
    if (normalizeTitle(candidate.title) !== title) continue;
    const candidateCompany = candidate.company ? normalizeTitle(candidate.company) : null;
    if (company && candidateCompany && company !== candidateCompany) continue;
    if (!best || candidate.appliedAt > best.appliedAt) best = candidate;
  }
  return best;
}
