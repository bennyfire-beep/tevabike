-- Personal employment agreements and per-activity prices, signed in the app.
--
-- employment_agreements: one row per version per employee. Terms are frozen
-- once sent; a change is a new version. Signed rows are never edited.
-- activity_offers: one price for one activity for one employee (נספח ב').
--   The price is a fixed amount, or price_tiers by the number of riders who took
--   part: [{"riders": 15, "amount": 1200}, ...]. A tiered price is paid only
--   once rider_count was recorded after the activity.
-- signed_activity_pay: the only thing the pay screens read. Signed, and the
-- activity has ended.
--
-- Both tables are server only: RLS on, reads limited to the salary admins, no
-- write policy at all, so every write goes through app/api/admin/agreements or
-- app/api/my-agreements.

create table if not exists employment_agreements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- restrict: a staff row cannot be deleted while an agreement hangs on it.
  admin_role_id uuid not null references admin_roles (id) on delete restrict,
  version int not null check (version > 0),
  template_version text not null,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'changes_requested', 'signed', 'cancelled')),
  terms jsonb not null,

  employer_signed_name text,
  employer_signed_at timestamptz,
  employer_signature_path text,

  employee_note text check (char_length(employee_note) <= 2000),
  employee_note_at timestamptz,

  employee_details jsonb,
  signed_name text,
  signed_at timestamptz,
  signature_path text,
  signer_ip text,
  signer_user_agent text,
  contract_text text,
  contract_hash text,

  unique (admin_role_id, version),
  check (status not in ('sent', 'changes_requested', 'signed')
         or (employer_signed_at is not null and employer_signature_path is not null)),
  check (status <> 'signed'
         or (signed_at is not null and signature_path is not null and contract_text is not null and contract_hash is not null))
);
-- One open version per employee at a time.
create unique index if not exists employment_agreements_one_open
  on employment_agreements (admin_role_id) where status in ('draft', 'sent', 'changes_requested');

create table if not exists activity_offers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  admin_role_id uuid not null references admin_roles (id) on delete restrict,
  title text not null check (char_length(title) between 2 and 120),
  details text not null default '' check (char_length(details) <= 1000),
  start_date date not null,
  end_date date not null,
  amount numeric(10, 2) check (amount > 0 and amount <= 100000),
  price_tiers jsonb check (jsonb_typeof(price_tiers) = 'array'),
  rider_count int check (rider_count between 0 and 1000),
  status text not null default 'sent' check (status in ('sent', 'signed', 'declined', 'cancelled')),

  employer_signed_name text not null,
  employer_signed_at timestamptz not null,
  employer_signature_path text not null,

  employee_note text check (char_length(employee_note) <= 1000),
  signed_name text,
  signed_at timestamptz,
  signature_path text,
  signer_ip text,
  signer_user_agent text,
  contract_text text,
  contract_hash text,

  check (end_date >= start_date),
  check ((amount is null) <> (price_tiers is null)),
  check (status <> 'signed'
         or (signed_at is not null and signature_path is not null and contract_text is not null and contract_hash is not null))
);
create index if not exists activity_offers_role on activity_offers (admin_role_id, end_date);

-- A signed document cannot be rewritten or deleted, even by the server. Two
-- changes are allowed on a signed activity: cancelling it (it did not take
-- place) and recording how many riders took part. Neither touches what was signed.
create or replace function protect_signed_agreement() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.status <> 'signed' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' and tg_table_name = 'activity_offers' and new.status in ('signed', 'cancelled')
     and to_jsonb(new) - 'status' - 'rider_count' = to_jsonb(old) - 'status' - 'rider_count' then
    return new;
  end if;
  raise exception 'a signed agreement cannot be changed';
end $$;

drop trigger if exists employment_agreements_protect on employment_agreements;
create trigger employment_agreements_protect before update or delete on employment_agreements
  for each row execute function protect_signed_agreement();
drop trigger if exists activity_offers_protect on activity_offers;
create trigger activity_offers_protect before update or delete on activity_offers
  for each row execute function protect_signed_agreement();

alter table employment_agreements enable row level security;
alter table activity_offers enable row level security;
revoke all on employment_agreements, activity_offers from anon, authenticated;
grant select on activity_offers to authenticated;
drop policy if exists activity_offers_salary_admin_read on activity_offers;
create policy activity_offers_salary_admin_read on activity_offers
  for select to authenticated using (is_salary_admin());

create or replace view signed_activity_pay with (security_invoker = true) as
  select o.id, o.admin_role_id as instructor_id, o.title, o.end_date as pay_date,
    coalesce(o.amount, t.amount) as amount
  from activity_offers o
  -- The highest tier the recorded number of riders reached.
  left join lateral (
    select (x->>'amount')::numeric as amount
    from jsonb_array_elements(o.price_tiers) x
    where (x->>'riders')::int <= o.rider_count
    order by (x->>'riders')::int desc limit 1
  ) t on true
  where o.status = 'signed'
    and o.end_date <= (now() at time zone 'Asia/Jerusalem')::date
    and coalesce(o.amount, t.amount) is not null;
revoke all on signed_activity_pay from anon, authenticated;
grant select on signed_activity_pay to authenticated, service_role;

-- Signatures: private, no storage policy. Only the server reads or writes them.
insert into storage.buckets (id, name, public)
values ('employment-agreements', 'employment-agreements', false)
on conflict (id) do nothing;

-- The Google Sheets salary export: add the signed activities as their own
-- column and into the total. Everything else is unchanged.
CREATE OR REPLACE FUNCTION public.salary_report_json(p_month text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_from date := (p_month || '-01')::date;
  v_to   date := (v_from + interval '1 month - 1 day')::date;
  v_result json;
begin
  with expanded as (
    select distinct s.id as session_id, s.type, s.duration, s.session_date,
      coalesce(s.present_count, 0) as present_count, i.instructor_id
    from class_sessions s
    cross join lateral (
      select s.instructor_id
      union
      select unnest(coalesce(s.instructor_ids, '{}'::uuid[]))
    ) i(instructor_id)
    where s.session_date between v_from and v_to
      and i.instructor_id is not null
  ),
  tally as (
    select e.instructor_id,
      count(*) filter (where e.type is distinct from 'special')          as lessons,
      coalesce(sum(
        case when e.type is distinct from 'special' then
          case when coalesce(sp.lesson_pay_model,'flat') = 'by_attendance'
            then case when e.present_count >= coalesce(sp.attendance_threshold, 9)
                      then coalesce(sp.attendance_rate_high, 150)
                      else coalesce(sp.attendance_rate_low, 90) end
            else coalesce(sp.rate_per_lesson, 150)
          end
        else 0 end
      ), 0)                                                              as lesson_pay,
      coalesce(sum(e.duration) filter (where e.type = 'special'), 0)     as special_hours,
      count(distinct e.session_date)                                     as working_days
    from expanded e
    left join staff_pay sp on sp.admin_role_id = e.instructor_id
    group by e.instructor_id
  ),
  daily as (
    select instructor_id, sum(km) as km_sum
    from instructor_travel_days
    where travel_date between v_from and v_to
    group by instructor_id
  ),
  per_role as (
    select ar.name,
      coalesce(sp.monthly_base, 0)                                       as base_pay,
      coalesce(t.lessons, 0)                                             as lessons,
      coalesce(t.lesson_pay, 0)                                          as lesson_pay,
      coalesce(t.special_hours, 0)                                       as special_hours,
      coalesce(t.special_hours, 0) * coalesce(sp.hourly_rate, 90)        as special_pay,
      case
        when sp.travel_type in ('per_km','monthly_fixed') and it.amount is not null then it.amount
        when sp.travel_type = 'per_km' and d.km_sum is not null
          then round(d.km_sum * coalesce(sp.travel_rate, 0), 2)
        when sp.travel_type = 'per_km'
          then round(coalesce(t.working_days,0) * coalesce(sp.travel_km,0) * coalesce(sp.travel_rate,0), 2)
        when sp.travel_type = 'monthly_fixed' then coalesce(sp.travel_monthly_amount, 0)
        else 0
      end                                                                as travel_pay,
      case
        when sp.travel_type = 'per_km' and it.km is not null then it.km
        when sp.travel_type = 'per_km' and d.km_sum is not null then d.km_sum
        when sp.travel_type = 'per_km'
          then round(coalesce(t.working_days,0) * coalesce(sp.travel_km,0), 2)
        else null
      end                                                                as travel_km
    from admin_roles ar
    inner join staff_pay sp        on sp.admin_role_id = ar.id
    left join tally t              on t.instructor_id = ar.id
    left join instructor_travel it on it.instructor_id = ar.id and it.month = p_month
    left join daily d              on d.instructor_id = ar.id
  ),
  -- Signed activity prices. A separate row per person, so someone without a
  -- staff_pay row is still paid what was agreed and signed.
  activities as (
    select ar.name, sum(a.amount) as activity_pay
    from signed_activity_pay a
    join admin_roles ar on ar.id = a.instructor_id
    where a.pay_date between v_from and v_to
    group by ar.name
  ),
  all_rows as (
    select name, base_pay, lessons, lesson_pay, special_hours, special_pay, travel_pay, travel_km, 0::numeric as activity_pay
    from per_role
    union all
    select name, 0, 0, 0, 0, 0, 0, null, activity_pay from activities
  ),
  grouped as (
    select name,
      sum(base_pay)      as base_pay,
      sum(lessons)       as lessons,
      sum(lesson_pay)    as lesson_pay,
      sum(special_hours) as special_hours,
      sum(special_pay)   as special_pay,
      sum(travel_pay)    as travel_pay,
      max(travel_km)     as travel_km,
      sum(activity_pay)  as activity_pay,
      sum(base_pay + lesson_pay + special_pay + travel_pay + activity_pay) as total
    from all_rows
    group by name
    having sum(base_pay + lesson_pay + special_pay + travel_pay + activity_pay) > 0
    order by name
  )
  select coalesce(json_agg(json_build_object(
    'name', name,
    'base_pay', round(base_pay),
    'lessons', lessons,
    'lesson_pay', round(lesson_pay),
    'special_hours', special_hours,
    'special_pay', round(special_pay),
    'travel_pay', round(travel_pay),
    'travel_km', travel_km,
    'activity_pay', round(activity_pay),
    'total', round(total)
  )), '[]'::json)
  into v_result
  from grouped;

  return json_build_object('month', p_month, 'instructors', v_result);
end;
$function$;
