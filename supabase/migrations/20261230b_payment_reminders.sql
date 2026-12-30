-- Emails that remind someone who registered through the bot to pay
-- (lib/payment-reminder.ts). NOT applied yet: it goes in together with the new
-- bot, after Benny says so.
--
-- `who` is a one-way code of the address, only for the limit per person.
-- RLS is on with NO policies: only the server reads or writes here.

create table if not exists payment_reminders (
  ref text primary key,
  who text not null,
  email_id text,
  created_at timestamptz not null default now()
);
create index if not exists payment_reminders_created_at on payment_reminders (created_at);

alter table payment_reminders enable row level security;
revoke all on payment_reminders from anon, authenticated;
