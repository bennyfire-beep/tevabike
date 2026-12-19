-- When the school's attendance email for this גפן lesson went out
-- (app/api/gefen/notify-school). Set once; a second call for the same
-- session sees it and does not email the school again.
alter table public.class_sessions
  add column if not exists gefen_school_notified_at timestamptz;
