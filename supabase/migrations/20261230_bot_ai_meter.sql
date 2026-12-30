-- The customer bot's AI meter (app/api/bot-meter). NOT applied yet: it goes in
-- together with the smart bot, after Benny says so.
--
-- One row for one paid answer: when, how much, and a code for the visitor that
-- changes every day. No question, no answer, no name, no address.
-- RLS is on with NO policies: only the server's meter reads or writes here.

create table if not exists bot_ai_usage (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  visitor text not null check (visitor ~ '^[0-9a-f]{16}$'),
  usd numeric(10, 6) not null check (usd >= 0 and usd < 1),
  settled boolean not null default false
);
create index if not exists bot_ai_usage_at on bot_ai_usage (at);

-- One alert for each loaded amount.
create table if not exists bot_ai_alerts (
  budget numeric(10, 2) primary key,
  at timestamptz not null default now()
);

alter table bot_ai_usage enable row level security;
alter table bot_ai_alerts enable row level security;
revoke all on bot_ai_usage, bot_ai_alerts from anon, authenticated;

create or replace function bot_ai_reserve(p_visitor text, p_hold numeric, p_budget numeric, p_day numeric, p_visitor_max int)
returns jsonb language plpgsql set search_path = public as $$
declare
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem';
  new_id uuid;
begin
  -- One at a time, so two questions together can't pass the ceiling.
  perform pg_advisory_xact_lock(hashtext('bot_ai_usage'));
  if (select coalesce(sum(usd), 0) from bot_ai_usage) + p_hold > p_budget then
    return jsonb_build_object('ok', false, 'why', 'budget');
  end if;
  if (select coalesce(sum(usd), 0) from bot_ai_usage where at >= today) + p_hold > p_day then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if (select count(*) from bot_ai_usage where at >= today and visitor = p_visitor) >= p_visitor_max then
    return jsonb_build_object('ok', false, 'why', 'visitor');
  end if;
  insert into bot_ai_usage (visitor, usd) values (p_visitor, p_hold) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;

-- Writes the real cost. `alert` is true once for a loaded amount, when 80% of it is used.
create or replace function bot_ai_settle(p_id uuid, p_usd numeric, p_budget numeric)
returns jsonb language plpgsql set search_path = public as $$
declare
  spent numeric; answers bigint; first_at timestamptz; week_usd numeric; week_answers bigint; is_new int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('bot_ai_usage'));
  update bot_ai_usage set usd = p_usd, settled = true where id = p_id and not settled;
  if not found then return jsonb_build_object('ok', false); end if;
  select sum(usd), count(*) filter (where usd > 0), min(at) into spent, answers, first_at from bot_ai_usage;
  select coalesce(sum(usd), 0), count(*) filter (where usd > 0) into week_usd, week_answers from bot_ai_usage where at > now() - interval '7 days';
  if spent >= p_budget * 0.8 then
    insert into bot_ai_alerts (budget) values (p_budget) on conflict do nothing;
    get diagnostics is_new = row_count;
  end if;
  return jsonb_build_object('ok', true, 'alert', is_new = 1, 'spent', spent, 'answers', answers,
    'days', greatest(1, extract(epoch from now() - first_at) / 86400), 'week_usd', week_usd, 'week_answers', week_answers);
end $$;

revoke execute on function bot_ai_reserve(text, numeric, numeric, numeric, int) from public, anon, authenticated;
revoke execute on function bot_ai_settle(uuid, numeric, numeric) from public, anon, authenticated;
grant execute on function bot_ai_reserve(text, numeric, numeric, numeric, int) to service_role;
grant execute on function bot_ai_settle(uuid, numeric, numeric) to service_role;
