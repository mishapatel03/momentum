import { describe, expect, it } from "vitest";

import { parseSharedJob } from "./share";

describe("parseSharedJob", () => {
  it("reads LinkedIn's share text: link, company and title inside `text`", () => {
    expect(
      parseSharedJob({
        text: "Check out this job at Acme Corp: Senior Frontend Engineer https://www.linkedin.com/jobs/view/4012345678/?trk=share",
      }),
    ).toEqual({
      url: "https://www.linkedin.com/jobs/view/4012345678",
      company: "Acme Corp",
      title: "Senior Frontend Engineer",
    });
  });

  it("uses the `url` field when the app sends one, with the title", () => {
    expect(
      parseSharedJob({
        title: "React Developer - Globex",
        url: "https://in.indeed.com/viewjob?jk=abc123&from=share",
      }),
    ).toEqual({
      url: "https://in.indeed.com/viewjob?jk=abc123",
      title: "React Developer - Globex",
      company: null,
    });
  });

  it("finds a link anywhere in the text and drops trailing punctuation", () => {
    expect(
      parseSharedJob({ text: "Apply here (https://www.naukri.com/job-listings-frontend-123)." })
        .url,
    ).toBe("https://www.naukri.com/job-listings-frontend-123");
  });

  it("ignores generic titles like the app's name", () => {
    expect(parseSharedJob({ title: "LinkedIn", url: "https://x.com/jobs/1" }).title).toBeNull();
  });

  it("returns nothing useful for an empty share", () => {
    expect(parseSharedJob({})).toEqual({ url: null, title: null, company: null });
  });

  it("rejects non-web links", () => {
    expect(parseSharedJob({ url: "intent://open-app" }).url).toBeNull();
  });
});
