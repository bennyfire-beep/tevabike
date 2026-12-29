-- Activities in people's own calendars: who asked for them, what was sent to whom.
-- Read and written only by the server (service role). See lib/activity-updates-server.ts.

-- Whose calendar an event goes to. Null = as the site's own page says, or everyone's.
alter table site_calendar_events
  add column if not exists audience text check (audience is null or audience in ('all', 'adults', 'kids'));

create table if not exists activity_subscribers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null unique check (email = lower(email) and length(email) <= 200),
  audience text not null check (audience in ('all', 'adults', 'kids')),
  -- The key in the links of the mails: confirm, change, unsubscribe.
  token uuid not null unique default gen_random_uuid(),
  asked_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unsubscribed_at timestamptz
);

-- Each activity as it was last announced. sequence grows with every change.
create table if not exists activity_versions (
  uid text primary key,
  sequence integer not null default 0,
  data jsonb not null,
  cancelled boolean not null default false,
  -- Left the site before its day because registration closed, and still takes place.
  closed boolean not null default false,
  changed_at timestamptz not null default now()
);

-- What each person already has in the calendar.
create table if not exists activity_deliveries (
  subscriber_id uuid not null references activity_subscribers (id) on delete cascade,
  uid text not null references activity_versions (uid) on delete cascade,
  sequence integer not null,
  data jsonb not null,
  sent_at timestamptz not null default now(),
  primary key (subscriber_id, uid)
);

-- No policies: the browser never touches these tables.
alter table activity_subscribers enable row level security;
alter table activity_versions enable row level security;
alter table activity_deliveries enable row level security;
