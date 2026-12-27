-- "Open for orders" switch per clothing product, separate from pre-order: stock can
-- be entered while the product is still closed (the shop shows "בקרוב במלאי").
alter table tshirt_products add column if not exists on_sale boolean not null default true;

-- 'test' products appear only at /shop?tab=tshirts&test=1, for a real payment test.
alter table tshirt_products drop constraint if exists tshirt_products_category_check;
alter table tshirt_products add constraint tshirt_products_category_check
  check (category in ('clothing', 'accessories', 'test'));
