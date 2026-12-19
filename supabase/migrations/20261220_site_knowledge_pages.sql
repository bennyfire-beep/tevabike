-- The WhatsApp bot's "brain" from the website: one row per public page of
-- tevabike.com, refreshed by app/api/cron/site-knowledge-sync (daily, plus an
-- on-demand refresh when the data is older than 12 hours — see
-- lib/site-knowledge.ts). A page that is no longer linked from the site gets
-- is_active = false on the next full crawl, so promotions that come down stop
-- reaching the bot by themselves.
-- Written only by the service role (cron + bot routes bypass RLS); the select
-- policy lets coordinators see what the bot knows.
create table if not exists public.site_knowledge_pages (
  path text primary key,
  title text not null default '',
  content text not null default '',
  content_hash text not null default '',
  is_active boolean not null default true,
  fetched_at timestamptz not null default now(),
  last_changed_at timestamptz not null default now()
);

create index if not exists site_knowledge_pages_active_idx
  on public.site_knowledge_pages (is_active, fetched_at desc);

alter table public.site_knowledge_pages enable row level security;

drop policy if exists site_knowledge_pages_select_coordinator on public.site_knowledge_pages;
create policy site_knowledge_pages_select_coordinator
  on public.site_knowledge_pages for select
  to authenticated
  using (is_coordinator());
