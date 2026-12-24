insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "Authenticated users can upload receipts" on storage.objects;
create policy "Authenticated users can upload receipts" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts');

alter table public.notification_preferences
  add column if not exists bill_renewal_email_alerts boolean not null default true;

create table if not exists public.bill_reminder_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  rule_id uuid not null references public.recurring_rules(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (rule_id, user_id, due_date)
);

alter table public.bill_reminder_log enable row level security;

drop policy if exists "Users can view household bill reminders" on public.bill_reminder_log;
create policy "Users can view household bill reminders" on public.bill_reminder_log
  for select using (
    exists (
      select 1 from public.household_members hm
      where hm.household_id = bill_reminder_log.household_id
        and hm.user_id = auth.uid()
    )
  );

revoke all on public.bill_reminder_log from anon;
grant select on public.bill_reminder_log to authenticated;

create index if not exists idx_bill_reminder_log_household
  on public.bill_reminder_log(household_id, created_at desc);

notify pgrst, 'reload schema';
