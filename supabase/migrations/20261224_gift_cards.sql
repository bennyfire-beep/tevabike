-- Gift cards (/gift, /admin/coordinator/gift-cards).
--
-- A buyer picks an amount and pays on iCredit's page. The IPN (app/api/gift/ipn)
-- verifies the sale and turns the row from 'pending' to 'active'; from then on
-- /gift/<code> shows the card. Staff redeem it, in full or in parts.
--
-- Balance = amount - sum(redemptions). It is only changed by redeem_gift_card(),
-- which locks the card, so two people cannot spend the same money twice.
--
-- RLS is on with NO policies: every read and write goes through the server
-- (service role) after a coordinator check, or by the unguessable code.

create table if not exists gift_cards (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]{12}$'),
  created_at timestamptz not null default now(),
  amount numeric(10, 2) not null check (amount >= 50 and amount <= 5000),
  status text not null default 'pending' check (status in ('pending', 'active', 'cancelled')),
  buyer_name text not null,
  buyer_email text not null,
  buyer_phone text not null,
  recipient_name text not null check (char_length(recipient_name) between 1 and 40),
  from_name text not null check (char_length(from_name) between 1 and 40),
  message text check (char_length(message) <= 200),
  -- One sale can pay for one card only.
  icredit_sale_id text unique,
  paid_at timestamptz,
  -- The law asks for at least five years (תו קנייה).
  expires_at timestamptz,
  document_number text,
  document_url text
);

create index if not exists gift_cards_created_at on gift_cards (created_at desc);

create table if not exists gift_card_redemptions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references gift_cards (id),
  created_at timestamptz not null default now(),
  -- Negative = money put back on the card (a mistake, a cancelled booking).
  amount numeric(10, 2) not null check (amount <> 0),
  note text not null check (char_length(note) between 1 and 200)
);

create index if not exists gift_card_redemptions_card on gift_card_redemptions (card_id);

alter table gift_cards enable row level security;
alter table gift_card_redemptions enable row level security;
revoke all on gift_cards, gift_card_redemptions from anon, authenticated;

-- Returns the new balance.
create or replace function redeem_gift_card(p_card uuid, p_amount numeric, p_note text)
returns numeric language plpgsql set search_path = public as $$
declare
  c gift_cards;
  balance numeric;
begin
  select * into c from gift_cards where id = p_card for update;
  if not found or c.status <> 'active' then raise exception 'card_not_active'; end if;
  if c.expires_at < now() then raise exception 'card_expired'; end if;
  select c.amount - coalesce(sum(r.amount), 0) into balance from gift_card_redemptions r where r.card_id = p_card;
  balance := balance - p_amount;
  if balance < 0 then raise exception 'over_balance'; end if;
  if balance > c.amount then raise exception 'over_amount'; end if;
  insert into gift_card_redemptions (card_id, amount, note) values (p_card, p_amount, p_note);
  return balance;
end $$;

-- Only an unused card can be cancelled. The refund itself is made in iCredit.
create or replace function cancel_gift_card(p_card uuid)
returns void language plpgsql set search_path = public as $$
declare
  c gift_cards;
begin
  select * into c from gift_cards where id = p_card for update;
  if not found or c.status <> 'active' then raise exception 'card_not_active'; end if;
  if (select coalesce(sum(amount), 0) from gift_card_redemptions where card_id = p_card) <> 0 then
    raise exception 'card_used';
  end if;
  update gift_cards set status = 'cancelled' where id = p_card;
end $$;

revoke all on function redeem_gift_card(uuid, numeric, text) from public, anon, authenticated;
revoke all on function cancel_gift_card(uuid) from public, anon, authenticated;
grant execute on function redeem_gift_card(uuid, numeric, text) to service_role;
grant execute on function cancel_gift_card(uuid) to service_role;
