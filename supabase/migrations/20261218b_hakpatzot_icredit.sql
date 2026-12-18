-- hakpatzot_registrations gains an iCredit payment flow, same shape as
-- darom_2027_registrations: the rider fills the form (now with email, needed
-- for the invoice), a row is saved per date as 'pending', and the API opens
-- an iCredit payment page for PRICE * number of dates. iCredit's IPN
-- (app/api/hakpatzot/ipn) verifies the sale and marks the row(s) 'paid'.
--
-- Unlike darom (one row per registration), one hakpatzot submission can
-- insert several rows (one per selected date) that all share ONE iCredit
-- sale — so icredit_public_sale_token and icredit_sale_id are NOT unique
-- here: several rows legitimately carry the same value. Idempotency on IPN
-- replay comes from the status = 'paid' guard instead.
alter table hakpatzot_registrations
  add column if not exists email text,
  add column if not exists amount numeric(10, 2) not null default 0,
  add column if not exists icredit_private_sale_token text,
  add column if not exists icredit_public_sale_token text,
  add column if not exists icredit_sale_id text,
  add column if not exists paid_at timestamptz,
  add column if not exists paid_amount numeric(10, 2),
  add column if not exists document_type int,
  add column if not exists document_number text,
  add column if not exists document_url text,
  add column if not exists confirmation_sent_at timestamptz;

create index if not exists hakpatzot_registrations_public_token
  on hakpatzot_registrations (icredit_public_sale_token);

-- Prices and the WhatsApp group invite link, edited at
-- /admin/coordinator/paid-events like every other iCredit event.
insert into paid_events (slug, title, whatsapp_group_url, prices) values (
  'hakpatzot',
  'הקפצות יער שווייץ',
  null,
  '[{"key":"spot","label":"מקום ליום הקפצות","price":150}]'::jsonb
) on conflict (slug) do nothing;
