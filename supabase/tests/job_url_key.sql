-- Checks for public.job_url_key(). Run against a database with the migrations applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/job_url_key.sql
do $$
declare
  c record;
  got text;
  failures int := 0;
begin
  for c in select * from (values
    -- LinkedIn: plain, slug, comm, currentJobId, trailing slash, case
    ('https://www.linkedin.com/jobs/view/4488024897/', 'linkedin:4488024897'),
    ('https://www.linkedin.com/jobs/view/4458686457/', 'linkedin:4458686457'),
    ('https://in.linkedin.com/jobs/view/software-engineer-at-acme-4488024897?trk=x', 'linkedin:4488024897'),
    ('https://www.linkedin.com/comm/jobs/view/4488024897/?trackingId=abc', 'linkedin:4488024897'),
    ('https://www.linkedin.com/jobs/search/?currentJobId=4488024897&geoId=1', 'linkedin:4488024897'),
    ('HTTPS://WWW.LINKEDIN.COM/JOBS/VIEW/4488024897', 'linkedin:4488024897'),
    -- Indeed: regional hosts, jk / vjk
    ('https://in.indeed.com/viewjob?jk=1a2b3c4d5e&from=serp', 'indeed:1a2b3c4d5e'),
    ('https://www.indeed.com/viewjob?jk=1A2B3C4D5E', 'indeed:1a2b3c4d5e'),
    ('https://uk.indeed.com/jobs?q=react&vjk=1a2b3c4d5e', 'indeed:1a2b3c4d5e'),
    -- Naukri: different slugs, same id
    ('https://www.naukri.com/job-listings-react-developer-acme-bengaluru-3-to-5-years-221125000123', 'naukri:221125000123'),
    ('https://www.naukri.com/job-listings-react-dev-acme-221125000123?src=jobsearch', 'naukri:221125000123'),
    -- Wellfound
    ('https://wellfound.com/jobs/1234567-frontend-engineer', 'wellfound:1234567'),
    -- Glassdoor (any country)
    ('https://www.glassdoor.co.in/job-listing/frontend-developer-acme-JV_IC2940587_KO0,18_KE19,23.htm?jl=1009412345678', 'glassdoor:1009412345678'),
    ('https://www.glassdoor.com/partner/jobListing.htm?pos=101&jobListingId=1009412345678', 'glassdoor:1009412345678'),
    -- Greenhouse: board, embed and company-site gh_jid are the same job
    ('https://boards.greenhouse.io/acme/jobs/4567890', 'greenhouse:4567890'),
    ('https://job-boards.greenhouse.io/acme/jobs/4567890?gh_src=abc', 'greenhouse:4567890'),
    ('https://boards.greenhouse.io/embed/job_app?for=acme&token=4567890', 'greenhouse:4567890'),
    ('https://acme.com/careers/open-roles?gh_jid=4567890', 'greenhouse:4567890'),
    -- Lever / Ashby (UUIDs), with /apply suffixes
    ('https://jobs.lever.co/acme/0b5f6c2e-1234-4abc-9def-0123456789ab', 'lever:0b5f6c2e-1234-4abc-9def-0123456789ab'),
    ('https://jobs.lever.co/acme/0b5f6c2e-1234-4abc-9def-0123456789ab/apply?lever-source=LinkedIn', 'lever:0b5f6c2e-1234-4abc-9def-0123456789ab'),
    ('https://jobs.ashbyhq.com/acme/7c9e6679-7425-40de-944b-e07fc1f90ae7', 'ashby:7c9e6679-7425-40de-944b-e07fc1f90ae7'),
    ('https://jobs.ashbyhq.com/acme/7c9e6679-7425-40de-944b-e07fc1f90ae7/application', 'ashby:7c9e6679-7425-40de-944b-e07fc1f90ae7'),
    -- Workable / SmartRecruiters / Recruitee / BambooHR
    ('https://apply.workable.com/acme/j/A1B2C3D4E5/', 'workable:a1b2c3d4e5'),
    ('https://jobs.smartrecruiters.com/Acme/743999912345678-frontend-engineer', 'smartrecruiters:743999912345678'),
    ('https://acme.recruitee.com/o/frontend-engineer', 'recruitee:acme:frontend-engineer'),
    ('https://acme.bamboohr.com/careers/123', 'bamboohr:acme:123'),
    -- Workday: tenant + requisition, with /apply
    ('https://acme.wd5.myworkdayjobs.com/en-US/External/job/Bengaluru/Frontend-Engineer_R12345', 'workday:acme:r12345'),
    ('https://acme.wd5.myworkdayjobs.com/External/job/Bengaluru/Frontend-Engineer_R12345/apply', 'workday:acme:r12345'),
    ('https://acme.wd1.myworkdayjobs.com/Careers/job/Remote/SWE_JR-0042?source=LinkedIn', 'workday:acme:jr-0042'),
    -- Indian boards
    ('https://www.foundit.in/job/frontend-developer-acme-bengaluru-34567890', 'foundit:34567890'),
    ('https://www.instahyre.com/job-312345-frontend-engineer-at-acme-bangalore/', 'instahyre:312345'),
    ('https://www.iimjobs.com/j/acme-frontend-engineer-3-6-yrs-1234567.html', 'iimjobs:1234567'),
    ('https://www.hirist.tech/j/acme-react-developer-2-5-yrs-1234567.html', 'iimjobs:1234567'),
    ('https://internshala.com/job/detail/frontend-developer-job-in-bangalore-at-acme1701234567', 'internshala:1701234567'),
    -- Dice
    ('https://www.dice.com/job-detail/3f2504e0-4f89-11d3-9a0c-0305e82c3301', 'dice:3f2504e0-4f89-11d3-9a0c-0305e82c3301'),
    -- Big-company career sites
    ('https://www.google.com/about/careers/applications/jobs/results/123456789012345678-software-engineer', 'google:123456789012345678'),
    ('https://www.amazon.jobs/en/jobs/2712345/software-development-engineer', 'amazon:2712345'),
    ('https://jobs.careers.microsoft.com/global/en/job/1712345/Software-Engineer', 'microsoft:1712345'),
    ('https://jobs.apple.com/en-us/details/200589123-0836/software-engineer', 'apple:200589123-0836'),
    ('https://www.metacareers.com/jobs/1234567890123456/', 'meta:1234567890123456'),
    -- Any other site: www/case/trailing slash/tracking ignored, ID-like params kept
    ('https://careers.acme.com/jobs/frontend-engineer/', 'web:careers.acme.com/jobs/frontend-engineer'),
    ('https://WWW.Careers.Acme.com/jobs/frontend-engineer?utm_source=x&ref=y', 'web:careers.acme.com/jobs/frontend-engineer'),
    ('https://acme.com/careers/job?id=77&utm_source=x', 'web:acme.com/careers/job?id=77'),
    ('https://acme.com/careers/job?utm_source=x&jobId=88', 'web:acme.com/careers/job?jobid=88'),
    -- Different jobs stay different
    ('https://acme.com/careers/job?id=78', 'web:acme.com/careers/job?id=78')
  ) as t(url, expected)
  loop
    got := public.job_url_key(c.url);
    if got is distinct from c.expected then
      failures := failures + 1;
      raise warning 'job_url_key(%) = %, expected %', c.url, got, c.expected;
    end if;
  end loop;
  if failures > 0 then
    raise exception '% job_url_key case(s) failed', failures;
  end if;
  raise notice 'job_url_key: all cases passed';
end;
$$;
