-- Shared task board (/admin/coordinator/tasks) and the personal AI keys that
-- let a coordinator's own assistant work with it (app/api/team-sync/[key]).
--
-- A key stands for one person. Only its SHA-256 is stored, it can be revoked at
-- any time, and it stops working when the person is no longer a coordinator.
--
-- RLS is on with NO policies: every read and write goes through the server
-- (service role) after a coordinator check or a key check.

create table if not exists team_tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 200),
  details text not null default '' check (char_length(details) <= 4000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done')),
  due_date date,
  assignee_id uuid,
  created_by uuid not null,
  -- 'none' is an ordinary task. The rest are requests that only Benny decides.
  approval text not null default 'none' check (approval in ('none', 'pending', 'approved', 'rejected')),
  decided_at timestamptz
);
create index if not exists team_tasks_updated_at on team_tasks (updated_at desc);

create table if not exists team_task_notes (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references team_tasks (id) on delete cascade,
  created_at timestamptz not null default now(),
  author_id uuid not null,
  via_ai boolean not null default false,
  body text not null check (char_length(body) between 1 and 1000)
);
create index if not exists team_task_notes_task on team_task_notes (task_id, created_at);

create table if not exists staff_ai_keys (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null,
  key_hash text not null unique,
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists staff_ai_keys_user on staff_ai_keys (user_id);

alter table team_tasks enable row level security;
alter table team_task_notes enable row level security;
alter table staff_ai_keys enable row level security;
revoke all on team_tasks, team_task_notes, staff_ai_keys from anon, authenticated;
