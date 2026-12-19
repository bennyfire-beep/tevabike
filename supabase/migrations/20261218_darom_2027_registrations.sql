-- "טיול הדרום" — 3 riding days, 27–29.1.2027 (/darom-2027).
-- The rider fills the form, a row is saved as 'pending', and they are sent to
-- an iCredit payment page for the price of the room type they picked. iCredit
-- calls app/api/darom-2027/ipn when the payment goes through; that route
-- verifies the payment with iCredit and only then marks the row 'paid'. The
-- spot is held only once the row is 'paid'.
--
-- iCredit issues the חשבונית מס קבלה in Rivhit by itself and emails it to the
-- rider; its number and link are stored here for the coordinator.
--
-- Same access model as sovev_ramon_registrations: the public page only goes
-- through the API with the service-role key; the policies below are for the
-- coordinator only.
create table if not exists darom_2027_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  room text not null check (room in ('double', 'single')),
  roommate text,
  food text[] not null default '{}',
  allergies text not null,
  health_fit boolean not null,
  medical_notes text not null,
  photo_consent boolean not null,
  terms_consent boolean not null default false,
  amount numeric(10, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  -- iCredit
  icredit_private_sale_token text,
  icredit_sale_id text,
  paid_at timestamptz,
  paid_amount numeric(10, 2),
  -- Rivhit document issued by iCredit (type 2 = חשבונית מס קבלה)
  document_type int,
  document_number text,
  document_url text,
  whatsapp_optin boolean not null default false,
  whatsapp_optin_at timestamptz,
  whatsapp_optin_source text
);

create unique index if not exists darom_2027_registrations_sale_id
  on darom_2027_registrations (icredit_sale_id) where icredit_sale_id is not null;

alter table darom_2027_registrations enable row level security;

create policy darom_2027_registrations_select_coordinator
  on darom_2027_registrations for select
  to authenticated
  using (is_coordinator());

create policy darom_2027_registrations_update_coordinator
  on darom_2027_registrations for update
  to authenticated
  using (is_coordinator())
  with check (is_coordinator());

-- Regular or electric bike, asked on the form.
alter table darom_2027_registrations
  add column if not exists bike text check (bike in ('regular', 'electric'));

-- ₪1 end-to-end test payments from the hidden /darom-2027?test=1 link.
alter table darom_2027_registrations
  add column if not exists is_test boolean not null default false;

-- Double room: 'known' = partner named in roommate, 'open' = pair me with anyone.
alter table darom_2027_registrations add column if not exists double_with text check (double_with in ('known','open'));

-- Transport: 'van' = joins Teva Bike's van (from Misgav, or picked up on Route 6 /
-- along the way; where in `pickup`), 'self' = arrives independently.
-- VAN_SEATS (lib/darom-2027.ts) seats, first come first served by payment time.
alter table darom_2027_registrations
  add column if not exists transport text check (transport in ('van','self')),
  add column if not exists pickup text;
