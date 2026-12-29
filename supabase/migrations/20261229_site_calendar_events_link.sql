-- Registration page of a calendar event, set at /admin/coordinator/calendar.
-- A path on this site ('/open-session') or an https address. Events with a page
-- of their own in the code get their link from lib/calendar-site-events.ts.
alter table site_calendar_events
  add column if not exists link text
  check (link is null or link ~ '^(/([^/[:space:]][^[:space:]]*)?|https://[^[:space:]]+)$');
