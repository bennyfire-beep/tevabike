-- Jumps day 25.12.2026: the form now asks for the registering parent's phone
-- (existing `phone` column) and the rider's own phone (new column).
alter table public.hakpatzot_registrations
  add column if not exists rider_phone text;
