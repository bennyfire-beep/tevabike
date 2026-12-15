-- Instructors-course registration collects age and Israeli ID number
-- (app/api/course-instructors-register). Already applied to production.
alter table public.leads add column if not exists age smallint;
alter table public.leads add column if not exists id_number text;
