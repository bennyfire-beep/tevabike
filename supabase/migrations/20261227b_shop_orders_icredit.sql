-- Accessory orders from /shop are paid with iCredit too: one payment_links row
-- per order (order_group), like clothing orders. Existing rows are not touched.
alter table shop_orders
  add column if not exists payment_link_id uuid references payment_links(id) on delete set null;
create index if not exists shop_orders_payment_link_idx on shop_orders (payment_link_id);

-- An order deleted or marked paid by hand must not be payable any more. A link
-- paid with iCredit is already 'paid' here, so it is never changed.
create or replace function shop_orders_sync_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update payment_links set status = 'cancelled' where id = old.payment_link_id and status = 'open';
    return old;
  end if;
  if new.payment_link_id is null or new.payment_status = old.payment_status then return new; end if;
  if new.payment_status = 'confirmed' then
    update payment_links set status = 'cancelled' where id = new.payment_link_id and status = 'open';
  else
    update payment_links set status = 'open' where id = new.payment_link_id and status = 'cancelled';
  end if;
  return new;
end $$;
revoke all on function shop_orders_sync_link() from public, anon, authenticated;

drop trigger if exists shop_orders_sync_link on shop_orders;
create trigger shop_orders_sync_link
  after delete or update of payment_status on shop_orders
  for each row execute function shop_orders_sync_link();
