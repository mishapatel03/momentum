# momentum

A personal daily-missions tracker: streaks, challenges and progress stats.

## Stack

Next.js (App Router) · TypeScript (strict) · Tailwind CSS + shadcn/ui · Supabase · Vitest · Vercel

## Getting started

Requires Node 22 (`nvm use`).

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

## Scripts

| Script                 | What it does                                   |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | Start the dev server                           |
| `npm run build`        | Production build                               |
| `npm run lint`         | ESLint (zero warnings allowed)                 |
| `npm run typecheck`    | Generate route types + `tsc`                   |
| `npm test`             | Run unit tests once                            |
| `npm run format`       | Format with Prettier                           |
| `npm run format:check` | Check formatting (used in CI)                  |
| `npm run db:link`      | Link the Supabase CLI to the project (once)    |
| `npm run db:push`      | Apply new migrations to Supabase               |
| `npm run db:types`     | Regenerate `database.types.ts` from the schema |

## Database

Schema lives in `supabase/migrations/`. Never edit tables in the dashboard: add a new migration instead.

One-time setup:

```bash
npx supabase login
npm run db:link        # pick the momentum project
```

After adding a migration, regenerate the types and commit them:

```bash
npm run db:types
```

Migrations are applied by CI (`.github/workflows/migrations.yml`): a PR that adds one shows a
**dry run**, and merging to `main` **applies** it. It needs two repo secrets:
`SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF`. `npm run db:push` still works for manual runs.

## Deployment (Vercel)

1. Import the GitHub repo in Vercel (framework: Next.js, defaults are fine).
2. Add the env vars from `.env.example` under **Settings → Environment Variables**.
3. In Supabase → **Authentication → URL Configuration**, set **Site URL** to the Vercel URL.
4. Every push to `main` deploys to production; every PR gets a preview URL.

Security: `next.config.ts` sets clickjacking, MIME-sniffing, referrer and permissions
headers, plus `noindex` (with `robots.txt`): it's a personal app.

## Job identity

A job is identified by its **link**, reduced to the posting's own ID by `public.job_url_key()`
(LinkedIn, Indeed, Naukri, Wellfound, Glassdoor, Greenhouse, Lever, Ashby, Workable,
SmartRecruiters, Recruitee, BambooHR, Workday, foundit, Instahyre, iimjobs/hirist, Internshala,
Dice, Google, Amazon, Microsoft, Apple, Meta; any other site: host + path + ID-like parameters).
Titles are never compared. Cases live in `supabase/tests/job_url_key.sql`:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/job_url_key.sql
```

## Gmail job alerts

Job-alert emails (LinkedIn, Indeed, Naukri, Wellfound) become inbox jobs automatically:

```
Gmail ──(Apps Script in your Google account, hourly)──▶ POST /api/ingest/email ──▶ jobs inbox
```

- The endpoint is authenticated with a Bearer secret (`INGEST_SECRET`, compared in constant time)
  and writes with the server-only `SUPABASE_SECRET_KEY`, scoped to `OWNER_USER_ID`.
- Each email is imported once (`email_imports`); links already saved are never added twice.
- Setup steps are at the top of [`scripts/gmail-job-alerts.gs`](scripts/gmail-job-alerts.gs).
  Settings → Integrations shows the last import.

## Project structure

```
src/
  app/                 # routes only: thin pages and layouts
  components/ui/       # shadcn/ui primitives (generated)
  features/<name>/     # feature code: components/, actions.ts, queries.ts, schema.ts
  domain/              # pure business logic + tests (no React/Supabase imports)
  lib/                 # shared infrastructure (supabase clients, utils)
supabase/migrations/   # all schema changes, as SQL
```

## Conventions

- **Store facts, derive the rest.** Streaks, scores and XP are computed from logs, never stored.
- **One source of "today".** Any calendar-day logic goes through `toLocalDay()` in `src/domain/day.ts`.
- **Writes** go through server actions validated with Zod. **Reads** happen in Server Components.
- `domain/` code is pure and unit-tested.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
