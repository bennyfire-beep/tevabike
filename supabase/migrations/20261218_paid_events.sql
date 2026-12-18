-- Paid events managed from the coordinator screen (/admin/coordinator/paid-events).
--
-- One row per event that is paid on the site through iCredit. The coordinator
-- edits the prices and the WhatsApp group invite link here, not in code.
-- The group link is sent ONLY after iCredit verified the payment and the
-- חשבונית מס קבלה was issued (confirmation email + thank-you page). An empty
-- link means no group invite at all.
--
-- prices: [{ "key": "double", "label": "חדר זוגי", "price": 1690 }, ...]
-- The keys are fixed by the event's form code; label and price are editable.
--
-- RLS: coordinators read/update. The public site reads through the service
-- role on the server, so the group link is never exposed to anonymous users.

create table if not exists paid_events (
  slug text primary key,
  title text not null,
  whatsapp_group_url text
    check (whatsapp_group_url is null or whatsapp_group_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$'),
  prices jsonb not null default '[]'::jsonb check (jsonb_typeof(prices) = 'array'),
  updated_at timestamptz not null default now()
);

alter table paid_events enable row level security;

create policy paid_events_select_coordinator on paid_events
  for select to authenticated using (is_coordinator());

create policy paid_events_update_coordinator on paid_events
  for update to authenticated using (is_coordinator()) with check (is_coordinator());

insert into paid_events (slug, title, whatsapp_group_url, prices) values (
  'darom-2027',
  'טיול הדרום',
  'https://chat.whatsapp.com/JCrXM4jWSwA8BS7HM1ngEe',
  '[{"key":"double","label":"חדר זוגי","price":1690},{"key":"single","label":"חדר יחיד","price":2060}]'::jsonb
) on conflict (slug) do nothing;

-- Registration additions: trip-update WhatsApp consent, the public sale token
-- iCredit appends to the thank-you URL (?Token=), and when the rider's
-- confirmation email went out.
alter table darom_2027_registrations
  add column if not exists whatsapp_consent boolean not null default false,
  add column if not exists whatsapp_consent_at timestamptz,
  add column if not exists icredit_public_sale_token text,
  add column if not exists confirmation_sent_at timestamptz;

create unique index if not exists darom_2027_registrations_public_token
  on darom_2027_registrations (icredit_public_sale_token);

-- One-time ₪1 test link (/darom-2027?test=<test_code>). Null = no test payments.
alter table paid_events add column if not exists test_code text;
