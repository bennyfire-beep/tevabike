-- "Open Session & Burger": a monthly afternoon jump session for all Teva Bike
-- groups, then hamburgers at the club in Rakefet (/open-session).
-- Config: lib/open-session.ts. Each monthly date is an `edition` (YYYY-MM-DD).
--
-- Riders: same flow as sleep_ride_2027_registrations. A parent fills the
-- form, the row is saved 'pending', the parent pays on iCredit, and
-- app/api/open-session/ipn verifies the sale and marks the row 'paid'.
-- iCredit issues the חשבונית מס קבלה. Cap (25) is per edition, counted by the
-- API from paid rows plus fresh pending rows; is_test rows never count.
--
-- Volunteer parents: no payment. Either a ticked box in the rider form
-- (parent_volunteer on the registration) or the short volunteer form
-- (open_session_volunteers: name + phone).
--
-- Access: the public page goes only through the API with the service role.
-- Coordinators read and update.

create table if not exists open_session_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  edition date not null,
  -- rider
  rider_first_name text not null,
  rider_last_name text not null,
  rider_age text not null,
  rider_group text,
  -- parent (payer, receives the invoice)
  parent_name text not null,
  parent_phone text not null,
  parent_email text not null,
  parent_volunteer boolean not null default false,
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

create index if not exists open_session_registrations_edition
  on open_session_registrations (edition, status);

create unique index if not exists open_session_registrations_sale_id
  on open_session_registrations (icredit_sale_id) where icredit_sale_id is not null;

create unique index if not exists open_session_registrations_public_token
  on open_session_registrations (icredit_public_sale_token);

alter table open_session_registrations enable row level security;

create policy open_session_registrations_select_coordinator
  on open_session_registrations for select to authenticated
  using (is_coordinator());

create policy open_session_registrations_update_coordinator
  on open_session_registrations for update to authenticated
  using (is_coordinator()) with check (is_coordinator());

create table if not exists open_session_volunteers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  edition date not null,
  parent_name text not null,
  parent_phone text not null,
  rider_name text,
  note text
);

create index if not exists open_session_volunteers_edition
  on open_session_volunteers (edition);

alter table open_session_volunteers enable row level security;

create policy open_session_volunteers_select_coordinator
  on open_session_volunteers for select to authenticated
  using (is_coordinator());

create policy open_session_volunteers_delete_coordinator
  on open_session_volunteers for delete to authenticated
  using (is_coordinator());

-- Price per rider, VAT included, final (session + hamburger). Editable at
-- /admin/coordinator/paid-events; the key is fixed by the form code.
insert into paid_events (slug, title, whatsapp_group_url, prices) values (
  'open-session',
  'Open Session & Burger',
  null,
  '[{"key":"rider","label":"רוכב/ת (סשן + המבורגר)","price":118}]'::jsonb
) on conflict (slug) do nothing;
