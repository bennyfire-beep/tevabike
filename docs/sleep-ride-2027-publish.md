# Sleep & Ride 2027 — publish checklist

Page: `/sleep-and-ride-2027` · config: `lib/sleep-ride-2027.ts` · status: **draft**
(`REGISTRATION_OPEN = false`; the page shows "ההרשמה נפתחת בקרוב" and the API refuses sign-ups).

## Needs Benny's approval before publishing
- [ ] Overnight stay at the club approved
- [ ] Insurance covers the overnight camp
- [ ] Night supervision (who stays the night) arranged
- [ ] Forest activity / single-track building on approved ground confirmed

## Technical steps to open registration
1. Apply `supabase/migrations/20261221_sleep_ride_2027_registrations.sql`
   (creates `sleep_ride_2027_registrations` and the `paid_events` row: member 390 ₪, guest 450 ₪).
2. Check the prices at `/admin/coordinator/paid-events` and, if wanted, paste the WhatsApp group link
   (sent only after a verified payment + invoice).
3. Set `REGISTRATION_OPEN = true` in `lib/sleep-ride-2027.ts`.
4. Optional ₪-test: there is no ₪1 test link for this event (iCredit is live; preview deployments
   cannot receive the IPN). The first real registration is the end-to-end check.
5. Merge to `main` (publishes the page, the home-page card and the /calendar card), then open the
   live link and check it.
6. Add the dates to the year calendar (no link column there; the linked card is on /calendar):

```sql
insert into site_calendar_events (start_date, end_date, type, title, note)
select '2027-01-21', '2027-01-22', 'camp', 'מחנה Sleep & Ride ברקפת', 'לינה במועדון · פרטים והרשמה באתר'
where not exists (select 1 from site_calendar_events where title = 'מחנה Sleep & Ride ברקפת');
```

## After editing the gear list
`node --experimental-strip-types scripts/build-sleep-ride-gear-pdf.mjs` (needs Playwright + Chromium)
rebuilds `public/trips/sleep-ride-2027-gear.pdf` from the same `GEAR` data the page uses.
