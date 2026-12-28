-- The Google Sheets salary export now prices lessons like lib/lesson-pay.ts:
-- the middle attendance band, and riders divided between co-teaching
-- instructors. Everything else in the function is unchanged.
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
      -- Co-taught: the band goes by riders per instructor, rounded up.
      ceil(coalesce(s.present_count, 0)::numeric / greatest((
        select count(distinct x) from unnest(coalesce(s.instructor_ids, '{}'::uuid[]) || s.instructor_id) x
        where x is not null), 1)) as present_count,
      i.instructor_id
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
            then case when sp.attendance_rate_mid is not null and sp.attendance_threshold_2 is not null
                        and e.present_count >= coalesce(sp.attendance_threshold, 9)
                        and e.present_count < sp.attendance_threshold_2
                      then sp.attendance_rate_mid
                      when e.present_count >= coalesce(sp.attendance_threshold, 9)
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
