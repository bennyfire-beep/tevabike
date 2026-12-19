-- גפן attendance: from now on every גפן report must carry the names of the
-- children who were present (school pupils — they are not in `riders`, so a
-- plain text array on the session itself, not attendance rows).
--
-- "At least one name" is enforced in createGefenSession (lib/gefen-access.ts),
-- not by a CHECK constraint: 30 גפן rows were logged before names existed, and
-- a constraint would make any later update to them (present_count etc.) fail.
alter table public.class_sessions
  add column if not exists gefen_children text[];

-- Same column-level grant story as is_gefen (20260907_gefen_special_activity.sql).
grant select (gefen_children), update (gefen_children) on public.class_sessions to authenticated, anon;
