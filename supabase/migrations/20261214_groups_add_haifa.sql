-- New branch: Haifa kids enduro group (ages 8–11), winter 2026 campaign.
-- Allows 'חיפה' in groups.branch so the coordinator can create the Haifa
-- group(s) once days/hours are set. No group row is inserted here on purpose:
-- schedule, hours and capacity are not decided yet.
alter table public.groups drop constraint if exists groups_branch_check;
alter table public.groups add constraint groups_branch_check
  check (branch = any (array['משגב', 'ביריה', 'מטה אשר', 'פרוד-אמירים', 'צורית-גילון', 'חיפה', 'כללי']));
