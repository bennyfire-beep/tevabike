<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Teva Bike (טבע בייק) — project memory

Site for Teva Bike, a mountain-bike club in the Galilee (Misgav, Biriya, Mateh
Asher, Metzuba): kids/adult classes, camps, trips, workshops, bike rental, shop,
plus an internal admin/payroll system. Live at https://tevabike.com (Vercel).
Owner: Benny. All user-facing text is **Hebrew, RTL** (`<html lang="he" dir="rtl">`,
font Heebo). Commit messages and code comments are in English (some older
comments are Hebrew — fine either way).

## Stack
- Next.js 16 (App Router, React 19, React Compiler on), Tailwind 4, TypeScript.
  Type errors fail `next build` (and therefore the Vercel deploy) — keep
  `npx tsc --noEmit` at zero errors. Lint is not part of the build; the repo has
  ~190 pre-existing ESLint errors, so lint only the files you touch.
- `proxy.ts` (not `middleware.ts` — renamed in Next 16) guards `/admin` and `/student`.
- Supabase (Postgres + auth). `lib/supabase.ts` = anon client for the browser;
  `lib/admin-api.ts` → `adminDb()` = service-role client for API routes,
  `requireCoordinator(req, db)` for coordinator/admin-only routes.
- Resend for email, Meta WhatsApp Cloud API (`lib/whatsapp-*.ts`), web-push,
  Gemini / Groq for AI reply suggestions. Payments are **not** on the site —
  they go through **Arbox** payment links (`arbox.link/...`) stored as constants.
- Vercel crons in `vercel.json` hit `app/api/cron/*` (and `/api/salary/report`),
  authenticated with `CRON_SECRET`.
- Secrets live only in Vercel env vars: `SUPABASE_SERVICE_ROLE_KEY`,
  `RESEND_API_KEY`, `WHATSAPP_*`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `VAPID_*`,
  `CRON_SECRET`. Never commit them. Compare secrets with `safeEqual` from
  `lib/security.ts`, not `===`.

## Layout
- `app/<slug>/page.tsx` — public pages (camps, trips, events). Many are
  `'use client'` with inline styles and a brand-color const block at the top.
- `app/api/<feature>/route.ts` — one route per form/feature.
- `app/admin/{coordinator,instructor,accountant,...}` — staff dashboards.
  Coordinator nav items are listed in `app/admin/coordinator/layout.tsx`.
- `lib/<feature>.ts` — **single source of truth** for each feature's config
  (dates, prices, groups, Arbox links, instructors), shared by the public page,
  the API route and the coordinator screen. Change prices/dates there, not in
  the page.
- `supabase/migrations/YYYYMMDD_<name>.sql` — schema changes (hand-applied to
  Supabase; `supabase/schema.sql` is an older snapshot). Header comment explains
  the table; public forms write via the API route with the service role, RLS
  policies exist for the coordinator screens.
- `components/SiteNav.tsx` — public nav (add/remove event links here).
- `public/` — images/flyers (flyers are versioned: `-v2`, `-v3`). `publi/` is a
  stray typo folder — don't put new files there.
- `.claude/skills/` — HyperFrames video skills (for promo videos in `videos/`).
  `/tevabike-reel` edits real footage into branded Hebrew reels (uses ffmpeg-skill);
  `/new-event` builds an event registration.

## Recipe: new event / camp registration
Run the `/new-event` skill (`.claude/skills/new-event/SKILL.md`) — it has the full checklist.
Copy the most recent similar feature (e.g. Hanukkah Misgav camp, club opening).
Typical files:
1. `lib/<event>.ts` — config constants + helpers.
2. `app/<slug>/page.tsx` (+ `layout.tsx` for share-preview metadata / OG image).
3. `app/api/<event>-register/route.ts` — validate, insert with `adminDb()`,
   send confirmation email via Resend.
4. `supabase/migrations/<date>_<event>_registrations.sql` with
   `payment_status` (pending/paid/cancelled), consent and `whatsapp_optin*` columns.
5. `app/admin/coordinator/<event>/page.tsx` + a nav entry in the coordinator layout.
6. Add a source to `WHATSAPP_OPTIN_SOURCES` in `lib/whatsapp-optin.ts` and use
   `whatsappOptinFields()`; the checkbox is optional and unchecked by default.
7. Add facts to `lib/whatsapp-knowledge.ts` so AI WhatsApp suggestions know it.
8. Link it from `components/SiteNav.tsx` if it should be public.

## Domain rules worth remembering
- `admin_roles` has **one row per job**, and some people hold several
  (coordinator + instructor). Never `.single()` on it — use `lib/roles.ts`
  (`primaryRow`, `rolesOf`, `rowForRole`). Pay/groups/registers key off the
  **instructor** row id.
- Payroll / lesson pay rules live in `lib/lesson-pay.ts` (flat vs.
  by-attendance models from `staff_pay`); per-person exceptions go there with a
  comment saying why. Pay is displayed in several places that must agree:
  `app/admin/accountant`, `app/admin/coordinator/payroll`,
  `app/admin/salaries`, `app/api/instructor/my-salary`, `app/api/salary/report`.
- Rental (`lib/rental*.ts`, `docs/rental/`): partnership with Timo Pan's shop,
  Arbox links per product, ID photo required and auto-deleted 90 days after a
  closed rental (cron `rental-id-cleanup`).
- Times/dates are Israel time (`Asia/Jerusalem`); don't rely on server UTC for
  "current month" logic.
- A spot is confirmed only after Arbox payment; `payment_status` is updated by
  the coordinator manually.

## Workflow
- Small, focused PRs; commit subject format: `<Feature>: <what changed>`
  (e.g. `Rental: 4-hour price 270`). Benny merges via GitHub.
- No test suite exists. Verify with `npx tsc --noEmit`, `npx eslint <files>`, and
  for UI changes run `npm run dev` and look at the page (RTL, mobile width).
- Guards: a Claude Code Stop hook (`.claude/hooks/typecheck.sh`) type-checks
  before a turn ends when TS files changed; GitHub Actions (`.github/workflows/check.yml`)
  runs `tsc` (blocking) and ESLint on changed files (non-blocking) on every PR.
- When a fact here goes stale (new feature pattern, changed rule), update this
  file in the same PR.
