-- Morzine youth 2027: face photo for the bike pass, the length each rider chose,
-- and a clean-up of old dates and flights in the trip's row.
--
-- NOT applied yet. Run it BEFORE merging the code: the registration insert in
-- app/api/morzine-youth-register fails while the columns are missing.

-- 1. face_photo_file: a storage path in the private "passports" bucket, next to
--    the passport scans. That bucket is not public and only is_salary_admin()
--    can read it (policy passports_salary_admin_all); trip_registrations has
--    the same rule.
-- 2. trip_option: two_weeks (5-19.7) or nineteen_days (5-23.7). Dates and prices
--    are in lib/morzine-youth.ts. Null for the other trips.
alter table public.trip_registrations
  add column if not exists face_photo_file text,
  add column if not exists trip_option text
    check (trip_option in ('two_weeks', 'nineteen_days'));

-- 3. The row still described an earlier plan (25.6-9.7 via Milan, flights
--    included). final_details goes out in the last reminder email.
update public.trips set
  riding_start = '2027-07-06',
  riding_end   = '2027-07-18',
  price_small_group = 10900,
  price_large_group = 13900,
  includes = array_remove(includes,
    (select i from unnest(includes) i where i like 'טיסות אל על%' limit 1)),
  flights_note = 'טיסות אל על ישירות, תל אביב ⇄ ז''נבה. הלוך: שני 5.7.2027. חזור: שני 19.7.2027 (שבועיים) או שישי 23.7.2027 (19 יום).' || E'\n' ||
                 'כרטיס הטיסה אינו כלול במחיר.',
  final_details =
    '--------------------------------------------' || E'\n' ||
    'טיסות (אל על)' || E'\n' ||
    '--------------------------------------------' || E'\n' ||
    'הלוך: יום שני, 05.07.2027, LY345, תל אביב לז''נבה' || E'\n\n' ||
    'חזור, לנרשמים לשבועיים: יום שני, 19.07.2027, LY346, ז''נבה לתל אביב' || E'\n' ||
    'חזור, לנרשמים ל-19 יום: יום שישי, 23.07.2027, LY346, ז''נבה לתל אביב' || E'\n\n' ||
    'את השעות יש לבדוק בכרטיס הטיסה. מומלץ להגיע לנתב"ג 3 שעות לפני ההמראה.' || E'\n' ||
    'בז''נבה מחכה לנו הסעה למורזין, ובסיום הסעה ממורזין לשדה בז''נבה.'
where slug = 'morzine-2027-youth';
