-- Enquiries from the public /schools page ("טבע בייק בבית הספר"): a principal,
-- inclusion coordinator or counsellor asking about the Gefen programme
-- (28999). Same convention as the other public forms: the page only talks to
-- Supabase through app/api/school-leads (service role, bypasses RLS); the
-- select policy is for coordinators in the admin.
create table if not exists public.school_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  school text not null,
  role text,
  phone text not null,
  message text,
  source text not null default 'schools_page',
  utm_source text,
  utm_medium text,
  utm_campaign text
);

create index if not exists school_leads_created_idx on public.school_leads (created_at desc);

alter table public.school_leads enable row level security;

drop policy if exists school_leads_select_coordinator on public.school_leads;
create policy school_leads_select_coordinator
  on public.school_leads for select
  to authenticated
  using (is_coordinator());
