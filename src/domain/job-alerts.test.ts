import { describe, expect, it } from "vitest";

import { canonicalJobUrl, extractAlertJobs } from "./job-alerts";

describe("extractAlertJobs", () => {
  it("reads a LinkedIn alert: tracking links, duplicates and button links", () => {
    const html = `
      <table><tr><td>
        <a href="https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=abc&amp;refId=x">
          <img src="logo.png"></a>
        <a href="https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=abc&amp;refId=x">
          <span>Senior Frontend Engineer</span></a>
        <a href="https://www.linkedin.com/comm/jobs/view/4012345678/?trk=btn">View job</a>
        <a href="https://www.linkedin.com/comm/jobs/view/4099999999/?trackingId=q">React Developer &amp; UI</a>
        <a href="https://www.linkedin.com/comm/jobs/search?keywords=react">See all jobs</a>
        <a href="https://www.linkedin.com/comm/psettings/job-alerts">Unsubscribe</a>
      </td></tr></table>`;
    expect(extractAlertJobs(html)).toEqual([
      { url: "https://www.linkedin.com/jobs/view/4012345678", title: "Senior Frontend Engineer" },
      { url: "https://www.linkedin.com/jobs/view/4099999999", title: "React Developer & UI" },
    ]);
  });

  it("reads an Indeed alert through its click-tracking links", () => {
    const html = `
      <a href='https://in.indeed.com/rc/clk/dl?jk=1a2b3c4d5e&amp;from=ja&amp;tk=xyz'>Frontend Developer</a>
      <a href="https://in.indeed.com/pagead/clk/dl?mo=r&amp;ad=-6NYlb&amp;vjk=9f8e7d6c5b">UI Engineer</a>`;
    expect(extractAlertJobs(html)).toEqual([
      { url: "https://in.indeed.com/viewjob?jk=1a2b3c4d5e", title: "Frontend Developer" },
      { url: "https://in.indeed.com/viewjob?jk=9f8e7d6c5b", title: "UI Engineer" },
    ]);
  });

  it("unwraps a redirect that hides the real job link in a parameter", () => {
    const wrapped = encodeURIComponent(
      "https://www.naukri.com/job-listings-react-developer-acme-bengaluru-3-to-5-years-221125000123?src=jobalert",
    );
    const html = `<a href="https://click.naukri.com/r?url=${wrapped}&amp;id=1">React Developer</a>`;
    expect(extractAlertJobs(html)).toEqual([
      {
        url: "https://www.naukri.com/job-listings-react-developer-acme-bengaluru-3-to-5-years-221125000123",
        title: "React Developer",
      },
    ]);
  });

  it("returns nothing for an email without job links", () => {
    expect(extractAlertJobs("<p>Hi! <a href='https://example.com'>Read our blog</a></p>")).toEqual(
      [],
    );
  });

  it("caps the number of jobs from one email", () => {
    const html = Array.from(
      { length: 80 },
      (_, i) => `<a href="https://www.linkedin.com/jobs/view/${4000000000 + i}">Job ${i}</a>`,
    ).join("");
    expect(extractAlertJobs(html)).toHaveLength(50);
  });
});

describe("canonicalJobUrl", () => {
  it.each([
    [
      "https://www.linkedin.com/jobs/view/frontend-engineer-at-acme-4012345678?x=1",
      "https://www.linkedin.com/jobs/view/4012345678",
    ],
    [
      "https://wellfound.com/jobs/1234567-frontend-engineer?utm_source=alert",
      "https://wellfound.com/jobs/1234567-frontend-engineer",
    ],
    ["https://evil-linkedin.com/jobs/view/4012345678", null],
    ["https://www.indeed.com/viewjob?jk=<script>", null],
    ["not a url", null],
  ])("%s → %s", (href, expected) => {
    expect(canonicalJobUrl(href)).toBe(expected);
  });
});
