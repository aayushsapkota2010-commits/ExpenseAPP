-- 010_monetization.sql
-- Week 5-6: billing, plan limits, referrals, admin

-- Profiles: lightweight app-level profile for billing/admin
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  is_admin boolean not null default false,
  referral_code text unique,
  referred_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, referral_code)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(excluded.full_name, ''), profiles.full_name),
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.handle_new_user_profile();

-- backfill existing users
insert into public.profiles (id, email, full_name, referral_code)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
  lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
from auth.users u
on conflict (id) do update
  set email = excluded.email,
      updated_at = now();

-- Subscriptions
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete', 'inactive')),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

create index if not exists idx_subscriptions_user on public.subscriptions(user_id);
create index if not exists idx_subscriptions_stripe_customer on public.subscriptions(stripe_customer_id);

-- Referral tracking
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  referred_user_id uuid not null unique references auth.users(id) on delete cascade,
  referral_code text not null,
  status text not null default 'signed_up' check (status in ('signed_up', 'activated', 'rewarded')),
  created_at timestamptz not null default now(),
  activated_at timestamptz
);

alter table public.referrals enable row level security;

create index if not exists idx_referrals_referrer on public.referrals(referrer_user_id);

-- Helper: is_admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;

-- RLS: profiles
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id and is_admin = public.is_admin());

-- RLS: subscriptions
drop policy if exists "Users can view own subscription" on public.subscriptions;
create policy "Users can view own subscription" on public.subscriptions
  for select using (user_id = auth.uid() or public.is_admin());

-- RLS: referrals
drop policy if exists "Users can view own referrals" on public.referrals;
create policy "Users can view own referrals" on public.referrals
  for select using (referrer_user_id = auth.uid() or referred_user_id = auth.uid() or public.is_admin());

drop policy if exists "Users can insert referral for self" on public.referrals;
create policy "Users can insert referral for self" on public.referrals
  for insert with check (referred_user_id = auth.uid());

-- Helper: current plan (defaults to free)
create or replace function public.get_my_plan()
returns table (
  plan text,
  status text,
  current_period_end timestamptz,
  cancel_at_period_end boolean,
  is_pro boolean,
  household_limit int,
  monthly_expense_limit int,
  ai_enabled boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s record;
  pro boolean;
begin
  select * into s from public.subscriptions where user_id = auth.uid();
  pro := s.user_id is not null and s.plan = 'pro' and s.status in ('active', 'trialing');
  return query select
    case when pro then 'pro' else 'free' end,
    coalesce(s.status, 'active'),
    s.current_period_end,
    coalesce(s.cancel_at_period_end, false),
    pro,
    case when pro then 999999 else 1 end,
    case when pro then 999999 else 100 end,
    pro;
end;
$$;

-- Usage snapshot
create or replace function public.get_my_usage()
returns table (
  households_owned int,
  expenses_this_month int,
  month_start date
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  start_date date := date_trunc('month', now())::date;
  hh_count int;
  exp_count int;
begin
  select count(*)::int into hh_count
  from public.household_members
  where user_id = auth.uid() and role = 'owner';

  select count(*)::int into exp_count
  from public.expenses e
  join public.household_members hm on hm.household_id = e.household_id and hm.user_id = auth.uid()
  where e.created_at >= date_trunc('month', now());

  return query select hh_count, exp_count, start_date;
end;
$$;

-- Enforce free-tier household limit (owner creating households)
create or replace function public.enforce_household_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_pro boolean;
  owned_count int;
begin
  if new.role <> 'owner' then
    return new;
  end if;

  select exists (
    select 1 from public.subscriptions s
    where s.user_id = new.user_id and s.plan = 'pro' and s.status in ('active', 'trialing')
  ) into is_pro;

  if is_pro then
    return new;
  end if;

  select count(*) into owned_count
  from public.household_members
  where user_id = new.user_id and role = 'owner';

  if owned_count >= 1 then
    raise exception 'Free plan allows 1 household. Upgrade to Pro for unlimited households.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_household_limit on public.household_members;
create trigger trg_enforce_household_limit
  before insert on public.household_members
  for each row execute procedure public.enforce_household_limit();

-- Enforce free-tier monthly expense limit
create or replace function public.enforce_expense_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_pro boolean;
  exp_count int;
begin
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = auth.uid() and s.plan = 'pro' and s.status in ('active', 'trialing')
  ) into is_pro;

  if is_pro then
    return new;
  end if;

  select count(*) into exp_count
  from public.expenses e
  join public.household_members hm on hm.household_id = e.household_id and hm.user_id = auth.uid()
  where e.created_at >= date_trunc('month', now());

  if exp_count >= 100 then
    raise exception 'Free plan allows 100 expenses per month. Upgrade to Pro for unlimited expenses.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_expense_limit on public.expenses;
create trigger trg_enforce_expense_limit
  before insert on public.expenses
  for each row execute procedure public.enforce_expense_limit();

-- Admin view helpers
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  is_admin boolean,
  plan text,
  status text,
  current_period_end timestamptz,
  households_owned int,
  expenses_this_month int,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    p.id,
    p.email,
    p.full_name,
    p.is_admin,
    case when s.plan = 'pro' and s.status in ('active','trialing') then 'pro' else 'free' end as plan,
    coalesce(s.status, 'active') as status,
    s.current_period_end,
    (select count(*)::int from public.household_members hm where hm.user_id = p.id and hm.role = 'owner') as households_owned,
    (select count(*)::int from public.expenses e join public.household_members hm2 on hm2.household_id = e.household_id and hm2.user_id = p.id where e.created_at >= date_trunc('month', now())) as expenses_this_month,
    p.created_at
  from public.profiles p
  left join public.subscriptions s on s.user_id = p.id
  order by p.created_at desc;
end;
$$;

create or replace function public.admin_set_plan(target_user_id uuid, new_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if new_plan not in ('free','pro') then
    raise exception 'Invalid plan';
  end if;

  insert into public.subscriptions (user_id, plan, status, current_period_end, cancel_at_period_end, updated_at)
  values (
    target_user_id,
    new_plan,
    'active',
    case when new_plan = 'pro' then now() + interval '30 days' else null end,
    false,
    now()
  )
  on conflict (user_id) do update
    set plan = excluded.plan,
        status = 'active',
        current_period_end = excluded.current_period_end,
        cancel_at_period_end = false,
        updated_at = now();
end;
$$;

-- Referral application (called after signup when code present)
create or replace function public.apply_referral_code(code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  ref_owner uuid;
begin
  if auth.uid() is null or code is null or length(trim(code)) = 0 then
    return false;
  end if;

  select id into ref_owner from public.profiles where referral_code = lower(trim(code));
  if ref_owner is null or ref_owner = auth.uid() then
    return false;
  end if;

  insert into public.referrals (referrer_user_id, referred_user_id, referral_code, status)
  values (ref_owner, auth.uid(), lower(trim(code)), 'signed_up')
  on conflict (referred_user_id) do nothing;

  update public.profiles set referred_by = ref_owner, updated_at = now()
    where id = auth.uid() and referred_by is null;

  return true;
end;
$$;

-- Referral stats
create or replace function public.get_my_referral_stats()
returns table (
  referral_code text,
  total_invited int,
  activated_count int
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select
    p.referral_code,
    (select count(*)::int from public.referrals r where r.referrer_user_id = auth.uid()),
    (select count(*)::int from public.referrals r where r.referrer_user_id = auth.uid() and r.status in ('activated','rewarded'))
  from public.profiles p
  where p.id = auth.uid();
end;
$$;

grant select, update on public.profiles to authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert on public.referrals to authenticated;
revoke all on public.profiles from anon;
revoke all on public.subscriptions from anon;
revoke all on public.referrals from anon;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.get_my_plan() to authenticated;
grant execute on function public.get_my_usage() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_plan(uuid, text) to authenticated;
grant execute on function public.apply_referral_code(text) to authenticated;
grant execute on function public.get_my_referral_stats() to authenticated;

notify pgrst, 'reload schema';
