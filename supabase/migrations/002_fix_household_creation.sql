-- ============================================================================
-- 002_fix_household_creation.sql
-- Fixes household creation and the recursively self-referencing RLS policies.
-- Run this in the Supabase SQL editor (or `supabase db push`).
-- Safe to run more than once.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper functions. SECURITY DEFINER lets the policy read membership rows
-- without re-triggering RLS on household_members (which caused recursion).
-- ----------------------------------------------------------------------------
create or replace function public.is_household_member(p_household_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = p_household_id
      and user_id = p_user_id
  );
$$;

create or replace function public.is_household_owner(p_household_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = p_household_id
      and user_id = p_user_id
      and role = 'owner'
  );
$$;

grant execute on function public.is_household_member(uuid, uuid) to authenticated;
grant execute on function public.is_household_owner(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Drop the old policies from 001 so we can recreate them without recursion.
-- ----------------------------------------------------------------------------
drop policy if exists "Users can view their households" on public.households;
drop policy if exists "Users can insert households" on public.households;
drop policy if exists "Owners can update households" on public.households;

drop policy if exists "Users can view household members" on public.household_members;
drop policy if exists "Owners can manage members" on public.household_members;

drop policy if exists "Users can view categories in their households" on public.categories;
drop policy if exists "Users can manage categories in their households" on public.categories;

drop policy if exists "Users can view tags in their households" on public.tags;
drop policy if exists "Users can manage tags in their households" on public.tags;

drop policy if exists "Users can view household expenses" on public.expenses;
drop policy if exists "Users can insert own expenses" on public.expenses;
drop policy if exists "Users can update own expenses" on public.expenses;
drop policy if exists "Admins can manage all household expenses" on public.expenses;

drop policy if exists "Users can manage expense tags for their expenses" on public.expense_tags;

drop policy if exists "Users can view budgets in their households" on public.budgets;
drop policy if exists "Users can manage budgets in their households" on public.budgets;

drop policy if exists "Users can view recurring rules in their households" on public.recurring_rules;
drop policy if exists "Users can manage recurring rules in their households" on public.recurring_rules;

drop policy if exists "Users can view audit logs in their households" on public.audit_logs;

-- ----------------------------------------------------------------------------
-- Households
-- ----------------------------------------------------------------------------
create policy "households_select" on public.households
  for select using (public.is_household_member(id, auth.uid()));

create policy "households_insert" on public.households
  for insert with check (auth.uid() is not null);

create policy "households_update" on public.households
  for update
  using (public.is_household_owner(id, auth.uid()))
  with check (public.is_household_owner(id, auth.uid()));

create policy "households_delete" on public.households
  for delete using (public.is_household_owner(id, auth.uid()));

-- ----------------------------------------------------------------------------
-- Household members
-- ----------------------------------------------------------------------------
create policy "household_members_select" on public.household_members
  for select using (
    user_id = auth.uid()
    or public.is_household_member(household_id, auth.uid())
  );

create policy "household_members_insert" on public.household_members
  for insert with check (user_id = auth.uid());

create policy "household_members_update" on public.household_members
  for update
  using (public.is_household_owner(household_id, auth.uid()))
  with check (public.is_household_owner(household_id, auth.uid()));

create policy "household_members_delete" on public.household_members
  for delete using (
    user_id = auth.uid()
    or public.is_household_owner(household_id, auth.uid())
  );

-- ----------------------------------------------------------------------------
-- Categories
-- ----------------------------------------------------------------------------
create policy "categories_select" on public.categories
  for select using (public.is_household_member(household_id, auth.uid()));

create policy "categories_insert" on public.categories
  for insert with check (public.is_household_member(household_id, auth.uid()));

create policy "categories_update" on public.categories
  for update
  using (public.is_household_member(household_id, auth.uid()))
  with check (public.is_household_member(household_id, auth.uid()));

create policy "categories_delete" on public.categories
  for delete using (public.is_household_member(household_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- Tags
-- ----------------------------------------------------------------------------
create policy "tags_select" on public.tags
  for select using (public.is_household_member(household_id, auth.uid()));

create policy "tags_insert" on public.tags
  for insert with check (public.is_household_member(household_id, auth.uid()));

create policy "tags_update" on public.tags
  for update
  using (public.is_household_member(household_id, auth.uid()))
  with check (public.is_household_member(household_id, auth.uid()));

create policy "tags_delete" on public.tags
  for delete using (public.is_household_member(household_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- Expenses
-- ----------------------------------------------------------------------------
create policy "expenses_select" on public.expenses
  for select using (public.is_household_member(household_id, auth.uid()));

create policy "expenses_insert" on public.expenses
  for insert with check (
    user_id = auth.uid()
    and public.is_household_member(household_id, auth.uid())
  );

create policy "expenses_update" on public.expenses
  for update
  using (
    user_id = auth.uid()
    or public.is_household_owner(household_id, auth.uid())
  )
  with check (
    user_id = auth.uid()
    or public.is_household_owner(household_id, auth.uid())
  );

create policy "expenses_delete" on public.expenses
  for delete using (
    user_id = auth.uid()
    or public.is_household_owner(household_id, auth.uid())
  );

-- ----------------------------------------------------------------------------
-- Expense tags
-- ----------------------------------------------------------------------------
create policy "expense_tags_all" on public.expense_tags
  for all
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_tags.expense_id
        and (e.user_id = auth.uid() or public.is_household_member(e.household_id, auth.uid()))
    )
  )
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_tags.expense_id
        and (e.user_id = auth.uid() or public.is_household_member(e.household_id, auth.uid()))
    )
  );

-- ----------------------------------------------------------------------------
-- Budgets
-- ----------------------------------------------------------------------------
create policy "budgets_select" on public.budgets
  for select using (public.is_household_member(household_id, auth.uid()));

create policy "budgets_insert" on public.budgets
  for insert with check (public.is_household_member(household_id, auth.uid()));

create policy "budgets_update" on public.budgets
  for update
  using (public.is_household_member(household_id, auth.uid()))
  with check (public.is_household_member(household_id, auth.uid()));

create policy "budgets_delete" on public.budgets
  for delete using (public.is_household_member(household_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- Recurring rules
-- ----------------------------------------------------------------------------
create policy "recurring_rules_select" on public.recurring_rules
  for select using (public.is_household_member(household_id, auth.uid()));

create policy "recurring_rules_insert" on public.recurring_rules
  for insert with check (public.is_household_member(household_id, auth.uid()));

create policy "recurring_rules_update" on public.recurring_rules
  for update
  using (public.is_household_member(household_id, auth.uid()))
  with check (public.is_household_member(household_id, auth.uid()));

create policy "recurring_rules_delete" on public.recurring_rules
  for delete using (public.is_household_member(household_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- Audit logs (read-only for household members)
-- ----------------------------------------------------------------------------
create policy "audit_logs_select" on public.audit_logs
  for select using (public.is_household_member(household_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- Atomic household creation: household + owner membership + default categories
-- Runs as definer so all inserts succeed regardless of per-statement RLS.
-- ----------------------------------------------------------------------------
create or replace function public.create_household(p_name text, p_currency text default 'USD')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_household_id uuid;
begin
  if v_user is null then
    raise exception 'You must be signed in to create a household';
  end if;

  if p_name is null or length(btrim(p_name)) = 0 then
    raise exception 'Household name is required';
  end if;

  insert into public.households (name, currency_code)
  values (btrim(p_name), coalesce(nullif(btrim(p_currency), ''), 'USD'))
  returning id into v_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (v_household_id, v_user, 'owner');

  insert into public.categories (household_id, name, icon, color, sort_order, is_default)
  values
    (v_household_id, 'Food & Dining', 'Utensils', '#ef4444', 0, true),
    (v_household_id, 'Transportation', 'Car', '#3b82f6', 1, true),
    (v_household_id, 'Shopping', 'ShoppingBag', '#8b5cf6', 2, true),
    (v_household_id, 'Bills & Utilities', 'FileText', '#f59e0b', 3, true),
    (v_household_id, 'Entertainment', 'GameController2', '#ec4899', 4, true),
    (v_household_id, 'Healthcare', 'Heart', '#10b981', 5, true),
    (v_household_id, 'Income', 'ArrowUpRight', '#22c55e', 6, true),
    (v_household_id, 'Other', 'MoreHorizontal', '#6b7280', 7, true);

  return v_household_id;
end;
$$;

revoke all on function public.create_household(text, text) from public;
grant execute on function public.create_household(text, text) to authenticated;
