-- Club standing orders (הוראת קבע) through iCredit.
--
-- One row per registration that is paid on the site (app/api/register). The
-- registration itself stays in `registrations` with its own coordinator
-- workflow; this table only tracks the money:
--   awaiting_payment → the iCredit page was opened, no verified IPN yet
--   active           → iCredit verified the standing order
--   failed           → the payment page could not be opened
--   paused           → Benny stopped the charges (iCredit IsActive=false);
--                      can be resumed from /admin/coordinator/subscriptions
--   cancelled        → the standing order was cancelled (by hand in iCredit)
--
-- Every IPN iCredit sends (creation + each monthly charge) is kept in
-- club_subscription_events, so the ₪1 test shows exactly what iCredit sends
-- and the coordinator can see every charge. Card numbers are never stored.

create table if not exists club_subscriptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  registration_id uuid references registrations(id) on delete set null,
  registration_type text not null check (registration_type in ('kids', 'adults')),
  full_name text not null,
  child_name text,
  phone text not null,
  email text not null,
  branch text not null,
  plan_label text not null,
  amount_monthly numeric(10, 2) not null,
  is_test boolean not null default false,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'active', 'paused', 'failed', 'cancelled')),
  planned_charges int not null default 0, -- 0 = until cancelled (adults)
  charge_day int not null default 1,       -- day of the month iCredit charges
  paused_at timestamptz,
  icredit_private_sale_token text,
  icredit_public_sale_token text unique,
  icredit_sale_id text,
  icredit_recurring_id text,
  activated_at timestamptz,
  cancelled_at timestamptz,
  charge_count int not null default 0,
  last_charge_at timestamptz,
  document_number text,
  document_url text
);

create index if not exists club_subscriptions_registration on club_subscriptions (registration_id);
create index if not exists club_subscriptions_recurring on club_subscriptions (icredit_recurring_id);

create table if not exists club_subscription_events (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  subscription_id uuid references club_subscriptions(id) on delete cascade,
  kind text not null, -- 'created' | 'charge' | 'unverified' | 'unknown'
  verified boolean not null default false,
  sale_id text,
  amount numeric(10, 2),
  charge_number int,
  document_number text,
  document_url text,
  payload jsonb not null -- the IPN fields, minus anything card-like
);

create index if not exists club_subscription_events_sub on club_subscription_events (subscription_id, received_at);

-- Server routes use the service role. Coordinators read (and mark cancelled).
alter table club_subscriptions enable row level security;
alter table club_subscription_events enable row level security;

create policy club_subscriptions_select_coordinator
  on club_subscriptions for select
  to authenticated
  using (is_coordinator());

create policy club_subscriptions_update_coordinator
  on club_subscriptions for update
  to authenticated
  using (is_coordinator())
  with check (is_coordinator());

create policy club_subscription_events_select_coordinator
  on club_subscription_events for select
  to authenticated
  using (is_coordinator());
