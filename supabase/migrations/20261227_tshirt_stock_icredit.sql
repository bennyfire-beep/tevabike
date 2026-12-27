-- Shirts from stock + iCredit payment for the clothing tab of /shop.
--
-- Until now every clothing order was a pre-order paid through Arbox links. The
-- shirts have arrived: a product whose preorder_active is off is now sold from
-- stock, per size, and a size that ran out cannot be ordered. Every clothing
-- order gets one payment link (payment_links, /pay/<code>, iCredit) for its
-- full amount, instead of one Arbox link per product.
--
-- "Available" is never stored. It is:
--   quantity - (stock order lines that are paid, or still holding a place)
-- An unpaid order holds its shirts for a limited time (stock_hold_until), then
-- they go back on sale by themselves, with no cron.
--
-- Existing orders are pre-orders: from_stock stays false, so they never count
-- against the stock. Safe to run before the new code is deployed.

create table if not exists tshirt_stock (
  product_slug text not null references tshirt_products(slug),
  size text not null check (size in ('XXS','XS','S','M','L','XL','XXL','XXXL')),
  quantity integer not null check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (product_slug, size)
);

-- RLS on with no policies: all access goes through the server (service role).
alter table tshirt_stock enable row level security;
revoke all on tshirt_stock from anon, authenticated;

alter table tshirt_orders
  add column if not exists from_stock boolean not null default false,
  add column if not exists stock_hold_until timestamptz,
  add column if not exists payment_link_id uuid references payment_links(id);

create index if not exists tshirt_orders_payment_link on tshirt_orders (payment_link_id);
create index if not exists tshirt_orders_from_stock on tshirt_orders (product_slug, size) where from_stock;

-- How many of a size are taken, optionally ignoring one order.
create or replace function tshirt_stock_taken(p_slug text, p_size text, p_except uuid default null)
returns integer language sql stable set search_path = public as $$
  select coalesce(sum(quantity), 0)::int
  from tshirt_orders
  where from_stock and product_slug = p_slug and size = p_size
    and cancelled_at is null
    and (payment_status = 'confirmed' or stock_hold_until > now())
    and (p_except is null or payment_link_id is distinct from p_except)
$$;

-- For the shop and the admin panel. available can be negative (oversold).
create or replace function tshirt_stock_status()
returns table (product_slug text, size text, available integer, sold integer, held integer)
language sql stable set search_path = public as $$
  select s.product_slug, s.size,
    s.quantity - tshirt_stock_taken(s.product_slug, s.size),
    coalesce(o.sold, 0)::int,
    coalesce(o.held, 0)::int
  from tshirt_stock s
  left join lateral (
    select sum(quantity) filter (where payment_status = 'confirmed') as sold,
           sum(quantity) filter (where payment_status <> 'confirmed' and stock_hold_until > now()) as held
    from tshirt_orders t
    where t.from_stock and t.cancelled_at is null
      and t.product_slug = s.product_slug and t.size = s.size
  ) o on true
$$;

-- Benny types how many can be sold NOW; what is already sold is added back.
-- p_items: [{"product_slug","size","available"}]
create or replace function tshirt_set_stock(p_items jsonb)
returns void language plpgsql set search_path = public as $$
declare r record;
begin
  for r in
    select x.product_slug, x.size, x.available
    from jsonb_to_recordset(p_items) as x(product_slug text, size text, available int)
    order by 1, 2
  loop
    if r.available is null or r.available < 0 then raise exception 'bad_quantity'; end if;
    insert into tshirt_stock (product_slug, size, quantity) values (r.product_slug, r.size, 0)
      on conflict (product_slug, size) do nothing;
    perform 1 from tshirt_stock s where s.product_slug = r.product_slug and s.size = r.size for update;
    update tshirt_stock s
      set quantity = r.available + tshirt_stock_taken(r.product_slug, r.size), updated_at = now()
      where s.product_slug = r.product_slug and s.size = r.size;
  end loop;
end $$;

-- Places an order: checks the stock, opens the payment link and saves the lines,
-- all or nothing. The stock rows are locked first (always in the same order), so
-- two customers cannot both buy the last shirt.
-- Returns {ok, order_id, link_id} or {ok:false, short:[{product_slug,size,available}]}.
create or replace function tshirt_place_order(
  p_lines jsonb, p_code text, p_amount numeric, p_description text, p_hold_minutes integer
) returns jsonb language plpgsql set search_path = public as $$
declare
  v_short jsonb;
  v_link uuid;
  v_order uuid;
  v_first jsonb := p_lines -> 0;
begin
  perform 1 from tshirt_stock s
    where (s.product_slug, s.size) in (
      select l ->> 'product_slug', l ->> 'size' from jsonb_array_elements(p_lines) l
      where (l ->> 'from_stock')::boolean)
    order by s.product_slug, s.size
    for update;

  select jsonb_agg(jsonb_build_object('product_slug', w.slug, 'size', w.size, 'available', greatest(w.available, 0)))
    into v_short
  from (
    select n.slug, n.size, n.wanted,
      coalesce((select s.quantity from tshirt_stock s where s.product_slug = n.slug and s.size = n.size), 0)
        - tshirt_stock_taken(n.slug, n.size) as available
    from (
      select l ->> 'product_slug' as slug, l ->> 'size' as size, sum((l ->> 'quantity')::int) as wanted
      from jsonb_array_elements(p_lines) l
      where (l ->> 'from_stock')::boolean
      group by 1, 2
    ) n
  ) w
  where w.available < w.wanted;

  if v_short is not null then
    return jsonb_build_object('ok', false, 'short', v_short);
  end if;

  insert into payment_links (code, amount, description, customer_name, customer_phone, customer_email)
  values (p_code, p_amount, p_description,
          v_first ->> 'customer_name', v_first ->> 'customer_phone', v_first ->> 'customer_email')
  returning id into v_link;

  with ins as (
    insert into tshirt_orders (
      order_group, product_slug, product_name, size, back_name, quantity, unit_price, is_preorder, line_total,
      customer_name, customer_phone, customer_email, fulfillment, delivery_address, shipping_fee, referral_code,
      from_stock, stock_hold_until, payment_link_id)
    select x.order_group, x.product_slug, x.product_name, x.size, x.back_name, x.quantity, x.unit_price,
      x.is_preorder, x.line_total, x.customer_name, x.customer_phone, x.customer_email, x.fulfillment,
      x.delivery_address, x.shipping_fee, x.referral_code, x.from_stock,
      case when x.from_stock then now() + make_interval(mins => p_hold_minutes) end, v_link
    from jsonb_to_recordset(p_lines) as x(
      order_group text, product_slug text, product_name text, size text, back_name text, quantity int,
      unit_price numeric, is_preorder boolean, line_total numeric, customer_name text, customer_phone text,
      customer_email text, fulfillment text, delivery_address text, shipping_fee numeric, referral_code text,
      from_stock boolean)
    returning id
  )
  select id into v_order from ins limit 1;

  return jsonb_build_object('ok', true, 'order_id', v_order, 'link_id', v_link);
end $$;

-- Called just before the iCredit page opens, maybe hours after the order: takes
-- the shirts again if the hold ran out. false = someone else bought them.
create or replace function tshirt_renew_hold(p_link uuid, p_hold_minutes integer)
returns boolean language plpgsql set search_path = public as $$
begin
  perform 1 from tshirt_stock s
    where (s.product_slug, s.size) in (
      select o.product_slug, o.size from tshirt_orders o where o.payment_link_id = p_link and o.from_stock)
    order by s.product_slug, s.size
    for update;

  if exists (
    select 1 from (
      select o.product_slug, o.size, sum(o.quantity) as wanted
      from tshirt_orders o where o.payment_link_id = p_link and o.from_stock
      group by 1, 2
    ) n
    where n.wanted > coalesce((select s.quantity from tshirt_stock s where s.product_slug = n.product_slug and s.size = n.size), 0)
                     - tshirt_stock_taken(n.product_slug, n.size, p_link)
  ) then
    return false;
  end if;

  update tshirt_orders set stock_hold_until = now() + make_interval(mins => p_hold_minutes)
    where payment_link_id = p_link and from_stock;
  return true;
end $$;

-- An order that was cancelled, deleted or marked paid by hand (cash, Bit) must
-- not stay payable by card; restoring it makes it payable again. A link that was
-- paid by card is 'paid' and is never touched here.
-- SECURITY DEFINER: coordinators edit orders directly and cannot see payment_links.
create or replace function tshirt_orders_sync_link()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update payment_links set status = 'cancelled' where id = old.payment_link_id and status = 'open';
    return old;
  end if;
  if new.cancelled_at is not null or new.payment_status = 'confirmed' then
    update payment_links set status = 'cancelled' where id = new.payment_link_id and status = 'open';
  elsif old.cancelled_at is not null or old.payment_status = 'confirmed' then
    update payment_links set status = 'open' where id = new.payment_link_id and status = 'cancelled';
  end if;
  return new;
end $$;

drop trigger if exists tshirt_orders_sync_link on tshirt_orders;
create trigger tshirt_orders_sync_link
  after delete or update of cancelled_at, payment_status on tshirt_orders
  for each row execute function tshirt_orders_sync_link();

revoke all on function tshirt_stock_taken(text, text, uuid) from public, anon, authenticated;
revoke all on function tshirt_stock_status() from public, anon, authenticated;
revoke all on function tshirt_set_stock(jsonb) from public, anon, authenticated;
revoke all on function tshirt_place_order(jsonb, text, numeric, text, integer) from public, anon, authenticated;
revoke all on function tshirt_renew_hold(uuid, integer) from public, anon, authenticated;
revoke all on function tshirt_orders_sync_link() from public, anon, authenticated;
grant execute on function tshirt_stock_taken(text, text, uuid) to service_role;
grant execute on function tshirt_stock_status() to service_role;
grant execute on function tshirt_set_stock(jsonb) to service_role;
grant execute on function tshirt_place_order(jsonb, text, numeric, text, integer) to service_role;
grant execute on function tshirt_renew_hold(uuid, integer) to service_role;
