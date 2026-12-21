-- "Sleep & Ride" — overnight riding camp at the Teva Bike club in Rakefet,
-- Thursday 21.1.2027 14:30 → Friday 22.1.2027 12:00 (/sleep-and-ride-2027).
-- Config: lib/sleep-ride-2027.ts.
--
-- Same flow as darom_2027_registrations: a parent fills the form, a row is
-- saved as 'pending', and they are sent to an iCredit payment page for the
-- tier they picked (member / guest, prices in paid_events). iCredit calls
-- app/api/sleep-and-ride-2027/ipn; that route verifies the sale with iCredit
-- and only then marks the row 'paid'. iCredit issues the חשבונית מס קבלה.
--
-- Cap: CAPACITY (20) across both tiers, counted by the API from paid rows plus
-- pending rows younger than PENDING_HOLD_MINUTES. is_test rows never count.
--
-- Access: the public page goes only through the API with the service role.
-- Medical and emergency details are readable by coordinators only.
create table if not exists sleep_ride_2027_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- rider
  rider_first_name text not null,
  rider_last_name text not null,
  rider_age text not null,
  rider_group text,
  tier text not null check (tier in ('member', 'guest')),
  -- parent (payer, receives the invoice)
  parent_name text not null,
  parent_phone text not null,
  parent_email text not null,
  city text not null,
  -- emergency contact other than the parent
  emergency_name text not null,
  emergency_phone text not null,
  -- health
  allergies text not null,
  medical_notes text not null,
  photo_consent boolean not null,
  consent_parent_name text not null,
  consent_approved boolean not null default false,
  amount numeric(10, 2) not null,
  is_test boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  -- iCredit
  icredit_private_sale_token text,
  icredit_public_sale_token text,
  icredit_sale_id text,
  paid_at timestamptz,
  paid_amount numeric(10, 2),
  -- Rivhit document issued by iCredit (type 2 = חשבונית מס קבלה)
  document_type int,
  document_number text,
  document_url text,
  confirmation_sent_at timestamptz,
  whatsapp_consent boolean not null default false,
  whatsapp_consent_at timestamptz,
  whatsapp_optin boolean not null default false,
  whatsapp_optin_at timestamptz,
  whatsapp_optin_source text
);

create unique index if not exists sleep_ride_2027_registrations_sale_id
  on sleep_ride_2027_registrations (icredit_sale_id) where icredit_sale_id is not null;

create unique index if not exists sleep_ride_2027_registrations_public_token
  on sleep_ride_2027_registrations (icredit_public_sale_token);

alter table sleep_ride_2027_registrations enable row level security;

create policy sleep_ride_2027_registrations_select_coordinator
  on sleep_ride_2027_registrations for select
  to authenticated
  using (is_coordinator());

create policy sleep_ride_2027_registrations_update_coordinator
  on sleep_ride_2027_registrations for update
  to authenticated
  using (is_coordinator())
  with check (is_coordinator());

-- Prices per participant, VAT included, final. Editable at
-- /admin/coordinator/paid-events; the keys are fixed by the form code.
insert into paid_events (slug, title, whatsapp_group_url, prices) values (
  'sleep-and-ride-2027',
  'מחנה Sleep & Ride',
  null,
  '[{"key":"member","label":"חבר/ת מועדון טבע בייק","price":390},{"key":"guest","label":"רוכב/ת שאינו/ה חבר/ת המועדון","price":450}]'::jsonb
) on conflict (slug) do nothing;
