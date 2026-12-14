-- New branch: Haifa kids enduro group (ages 8–11), opens early January 2027.
-- Monday 16:00–17:30, ₪300/month, meeting point: Ramat Alon park,
-- up to 8 kids per instructor (lib/haifa.ts holds the same details).
--
-- 1) Allow 'חיפה' in groups.branch.
alter table public.groups drop constraint if exists groups_branch_check;
alter table public.groups add constraint groups_branch_check
  check (branch = any (array['משגב', 'ביריה', 'מטה אשר', 'פרוד-אמירים', 'צורית-גילון', 'חיפה', 'כללי']));

-- 2) The first Haifa group, so it appears on the coordinator attendance
--    screen. max_riders = 8 (one instructor); raise it, or add a second group,
--    when another instructor joins.
insert into public.groups (name, branch, level, days, start_time, end_time, type, days_of_week, max_riders, is_active)
select 'אנדורו חיפה', 'חיפה', 'מתחילים', 'שני 16:00–17:30', '16:00', '17:30', 'kids', array[1]::smallint[], 8, true
where not exists (select 1 from public.groups where branch = 'חיפה' and name = 'אנדורו חיפה');
