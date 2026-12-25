-- Morzine youth 2027: each rider's face photo, needed to order the bike pass
-- (the lift operator requires one on every pass of 8 days or more).
--
-- Holds a storage path in the private "passports" bucket, next to the passport
-- scans. That bucket is not public and only is_salary_admin() can read it
-- (policy passports_salary_admin_all); trip_registrations has the same rule.
--
-- NOT applied yet. Run it BEFORE merging the code: the registration insert in
-- app/api/morzine-youth-register fails while the column is missing.
alter table public.trip_registrations
  add column if not exists face_photo_file text;
