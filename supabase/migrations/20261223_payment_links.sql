-- Free-amount payment links (/admin/coordinator/payment-links).
--
-- The coordinator types an amount and what it is for, and gets a link to send:
-- /pay/<code>. The customer fills in name and email for the invoice and pays on
-- iCredit's page. iCredit's IPN (app/api/pay/ipn) verifies the sale and marks
-- the row 'paid'; Rivhit issues the חשבונית מס קבלה by itself.
--
-- RLS is on with NO policies: every read and write goes through the server
-- (service role) after a coordinator check, or by the unguessable code.

create table if not exists payment_links (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]{12}$'),
  created_at timestamptz not null default now(),
  amount numeric(10, 2) not null check (amount >= 1 and amount <= 50000),
  description text not null check (char_length(description) between 1 and 100),
  status text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  -- Filled by the coordinator (optional), then by the customer when paying.
  customer_name text,
  customer_phone text,
  customer_email text,
  icredit_private_sale_token text,
  -- One sale can pay one link only.
  icredit_sale_id text unique,
  paid_at timestamptz,
  document_type int,
  document_number text,
  document_url text
);

create index if not exists payment_links_created_at on payment_links (created_at desc);

alter table payment_links enable row level security;
revoke all on payment_links from anon, authenticated;
