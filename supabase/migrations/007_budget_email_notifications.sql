create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  budget_email_alerts boolean not null default true,
  ai_anomaly_email_alerts boolean not null default false,
  weekly_summary_email_alerts boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "Users can view own notification preferences" on public.notification_preferences;
create policy "Users can view own notification preferences" on public.notification_preferences
  for select using (auth.uid() = user_id);

drop policy if exists "Users can insert own notification preferences" on public.notification_preferences;
create policy "Users can insert own notification preferences" on public.notification_preferences
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users can update own notification preferences" on public.notification_preferences;
create policy "Users can update own notification preferences" on public.notification_preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.notification_preferences from anon;
grant select, insert, update on public.notification_preferences to authenticated;

create table if not exists public.budget_notification_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  budget_id uuid not null references public.budgets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  notification_type text not null check (notification_type in ('warning', 'exceeded')),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  spent_amount numeric(12, 2) not null default 0,
  budget_amount numeric(12, 2) not null default 0,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (budget_id, user_id, period_start, notification_type)
);

alter table public.budget_notification_log enable row level security;

drop policy if exists "Users can view household budget notification log" on public.budget_notification_log;
create policy "Users can view household budget notification log" on public.budget_notification_log
  for select using (
    exists (
      select 1
      from public.household_members hm
      where hm.household_id = budget_notification_log.household_id
        and hm.user_id = auth.uid()
    )
  );

revoke all on public.budget_notification_log from anon;
grant select on public.budget_notification_log to authenticated;

create index if not exists idx_budget_notification_log_household
  on public.budget_notification_log(household_id, created_at desc);

notify pgrst, 'reload schema';
