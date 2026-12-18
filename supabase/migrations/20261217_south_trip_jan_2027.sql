-- "ינואר בדרום" — 3-day riding trip, 27–29.1.2027 (/yanuar-badarom).
-- Riders pick a room type and pay inside the form through iCredit (Rivhit's
-- clearing). iCredit issues the חשבונית מס קבלה itself, from the payment
-- page's Rivhit settings, and reports it in the IPN; the IPN handler
-- (app/api/yanuar-badarom/ipn) verifies the sale and marks the row paid.
--
-- Same access model as sovev_ramon_registrations: the public page goes only
-- through the API with the service-role key; the policies are for coordinators.
create table if not exists south_trip_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip text not null default 'yanuar-badarom-2027',
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  room text not null check (room in ('double', 'single', 'test')),
  roommate text,
  food text[] not null default '{}',
  food_other text,
  allergies text not null,
  health_ok boolean not null,
  medical_notes text not null,
  photo_consent boolean not null,
  terms_accepted boolean not null default false,
  terms_accepted_at timestamptz,
  amount numeric(10,2) not null,
  -- pending until iCredit's IPN is verified; cancelled is set by hand
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  icredit_mode text not null default 'test' check (icredit_mode in ('test', 'live')),
  icredit_sale_token text,
  icredit_sale_id text,
  paid_at timestamptz,
  paid_amount numeric(10,2),
  document_num text,
  document_url text,
  whatsapp_optin boolean not null default false,
  whatsapp_optin_at timestamptz,
  whatsapp_optin_source text
);

create unique index if not exists south_trip_registrations_sale_id
  on south_trip_registrations (icredit_sale_id) where icredit_sale_id is not null;

alter table south_trip_registrations enable row level security;

create policy south_trip_registrations_select_coordinator
  on south_trip_registrations for select
  to authenticated
  using (is_coordinator());

create policy south_trip_registrations_update_coordinator
  on south_trip_registrations for update
  to authenticated
  using (is_coordinator())
  with check (is_coordinator());
