import { describe, expect, it } from "vitest";

import { shortJobLink } from "./job-link";

describe("shortJobLink", () => {
  it.each([
    ["https://www.linkedin.com/jobs/view/4488024897/", "linkedin.com/jobs/view/4488024897"],
    ["https://in.indeed.com/viewjob?jk=1a2b3c&from=serp", "in.indeed.com/viewjob?jk=1a2b3c"],
    ["https://acme.com/careers?gh_jid=4567890&utm_source=x", "acme.com/careers?gh_jid=4567890"],
    [
      "https://jobs.lever.co/acme/0b5f6c2e-1234-4abc-9def-0123456789ab/apply",
      "jobs.lever.co/acme/0b5f6c2e-1234-4abc-9def-0123456789ab/apply",
    ],
    ["not a url", "not a url"],
  ])("%s → %s", (url, expected) => {
    expect(shortJobLink(url)).toBe(expected);
  });

  it("keeps two same-title jobs visibly different", () => {
    expect(shortJobLink("https://www.linkedin.com/jobs/view/4488024897/")).not.toBe(
      shortJobLink("https://www.linkedin.com/jobs/view/4458686457/"),
    );
  });
});
