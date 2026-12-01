---
name: new-event
description: Build a new Teva Bike event, camp or workshop registration end to end — public Hebrew signup page, API route with confirmation emails, Supabase table, coordinator screen, nav links, WhatsApp opt-in and AI-assistant knowledge. Use when Benny asks for a new camp/event/workshop/day registration page (e.g. "מחנה פסח", "סדנה", "חנוכת מועדון", "הרשמה ל...").
argument-hint: "<event name, dates, prices, groups/ages, Arbox links, location, instructors>"
---

# New event registration

Builds one registration feature the way every recent one was built. The
**reference implementation** is the Hanukkah Misgav day camp — copy its
structure, not its text:

| Piece | Reference file |
|---|---|
| Config (single source of truth) | `lib/camp-misgav.ts` |
| Public page | `app/camp-hanukkah-misgav/page.tsx` |
| Share preview metadata | `app/camp-hanukkah-misgav/layout.tsx` |
| API (GET counts, POST register) | `app/api/hanukkah-misgav-register/route.ts` |
| Table + RLS | `supabase/migrations/20261122_hanukkah_misgav_registrations.sql` |
| Coordinator screen | `app/admin/coordinator/camp-hanukkah-misgav/page.tsx` |

For a single-session event with a flat price (not per-day), the club opening
is a closer match: `lib/club-opening.ts`, `app/hanukat-moadon/`,
`app/api/club-opening/route.ts`, `app/admin/coordinator/club-opening/page.tsx`.
For a multi-day sleep-away camp with one price, look at `app/camp-hanukkah/`.

Read the reference files before writing. Also read `AGENTS.md` (project rules).

## Step 0 — collect the facts (ask once, in Hebrew)

From `$ARGUMENTS` and the conversation, fill this list. Ask Benny in **one**
message only for what is missing and can't be safely defaulted:

- Hebrew name + URL slug (Latin, kebab-case, e.g. `camp-pesach-biriya`)
- Dates (and whether registration is per day or for the whole event), hours
- Price(s); free days are `price: 0`
- Arbox payment link per price (empty string = "link will be sent separately")
- Target groups / ages, minimum (and maximum) riders
- Meeting point (+ Waze text), what to bring, mandatory gear
- Instructors, cancellation policy, rain policy
- Flyer image (goes in `public/`, versioned name like `<slug>-flyer-v1.jpg`)
- Who gets the admin notification email (default: Benny + Tal, as in the reference)

Never invent a price, date or Arbox link. Placeholders are not allowed in
anything that ships.

## Step 1 — files to create / edit

1. **`lib/<event>.ts`** — all constants + small helpers (`isXDay`, `xDayPrice`,
   `xPriceText`, `xDayLabel`). Header comment: what the event is, who it's
   for, and that the page, API and coordinator screen all read from here.
2. **`supabase/migrations/<YYYYMMDD>_<event>_registrations.sql`** — use today's
   date. Copy the reference columns (rider, parent, city, health_notes,
   `total_amount`, `payment_status` pending/paid/cancelled, consent columns,
   the three `whatsapp_optin*` columns), adjust event-specific ones. Enable RLS
   with `is_coordinator()` select + update policies only; the public form
   writes through the API with the service role.
3. **`app/api/<event>-register/route.ts`** — `export const dynamic = 'force-dynamic'`.
   GET returns live counts; POST trims + validates (required fields, phone ≥ 9
   digits, email regex, consent), computes the total **from the lib config, never
   from the client**, inserts with `...whatsappOptinFields(optin, '<source>')`,
   sets `payment_status` to `paid` when total is 0, emails the parent (RTL HTML,
   Arbox buttons, schedule, what to bring, cancellation, rain) and the admins.
   HTML-escape every user value (`esc`). Hebrew error messages.
4. **`app/<slug>/page.tsx`** — `'use client'`, brand colour consts at the top,
   RTL Hebrew, mobile-first. Form fields mirror the API body. Optional WhatsApp
   checkbox using `WHATSAPP_OPTIN_LABEL`, **unchecked by default**. After
   submit show the total and the Arbox links.
5. **`app/<slug>/layout.tsx`** — `metadata` with title, description and
   `openGraph.images` = the flyer (for the WhatsApp share preview).
6. **`app/admin/coordinator/<slug>/page.tsx`** — list with status badges,
   per-day counts vs. minimum, status change (pending/paid/cancelled), CSV
   export (`downloadCsv`), `WhatsappOptinBadge`, and a personal wa.me message
   to the parent including the pay links.
7. **`app/admin/coordinator/layout.tsx`** — add a nav item (href, Hebrew label, emoji).
8. **`lib/whatsapp-optin.ts`** — add a key to `WHATSAPP_OPTIN_SOURCES`.
9. **`lib/whatsapp-knowledge.ts`** — add a `# <name> (<dates>)` section in
   the same style as its neighbours (price, audience, schedule, meeting point,
   cancellation, signup link `https://www.tevabike.com/<slug>`), so the AI
   WhatsApp suggestions know about it.
10. **`components/SiteNav.tsx`** — add the public link (pink highlighted style
    like the other events) if Benny wants it in the menu. Default: yes.

## Step 2 — verify

- `npx tsc --noEmit` → zero errors (the build fails otherwise).
- `npx eslint` on the new/changed files → no new errors.
- `npm run dev`, open `/<slug>` at phone width: RTL layout, all prices/dates
  match the lib config, the form validates, the WhatsApp box starts unchecked.
  Without Supabase env vars the POST fails with the "תקלה בשרת" message — that
  is expected locally; don't fake data to get past it.
- Grep the new files for leftovers from the reference (e.g. `misgav`, `MISGAV`,
  `חנוכה`, old dates/prices) — none may remain.

## Step 3 — hand-off

- Commit as `<Event name>: registration page, API and coordinator screen`.
- The migration is **not** applied by deploying. Tell Benny it must be run in
  Supabase (SQL editor), or offer to apply it with the Supabase MCP tool —
  only after he confirms, since it changes the live database. The form will
  fail until the table exists.
- List anything still pending (Arbox links not ready, flyer missing).
- When a later change touches dates/prices, edit `lib/<event>.ts` and the
  `whatsapp-knowledge.ts` section together.
