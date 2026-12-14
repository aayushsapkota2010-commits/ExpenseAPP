-- ============================================================================
-- 004_create_household_rpc.sql
-- Creates a SECURITY DEFINER RPC function to atomically create a household,
-- add the current user as owner, and seed default categories without
-- triggering the households SELECT RLS policy before membership exists.
-- ============================================================================

create or replace function public.create_household_with_owner(
  p_name text,
  p_currency_code text default 'USD'
)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_household public.households;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.households (name, currency_code)
  values (trim(p_name), coalesce(nullif(trim(p_currency_code), ''), 'USD'))
  returning * into v_household;

  insert into public.household_members (household_id, user_id, role)
  values (v_household.id, v_user_id, 'owner');

  insert into public.categories (household_id, name, icon, color, sort_order, is_default)
  values
    (v_household.id, 'Food & Dining', 'Utensils', '#ef4444', 0, true),
    (v_household.id, 'Transportation', 'Car', '#3b82f6', 1, true),
    (v_household.id, 'Shopping', 'ShoppingBag', '#8b5cf6', 2, true),
    (v_household.id, 'Bills & Utilities', 'FileText', '#f59e0b', 3, true),
    (v_household.id, 'Entertainment', 'GameController2', '#ec4899', 4, true),
    (v_household.id, 'Healthcare', 'Heart', '#10b981', 5, true),
    (v_household.id, 'Income', 'ArrowUpRight', '#22c55e', 6, true),
    (v_household.id, 'Other', 'MoreHorizontal', '#6b7280', 7, true);

  return v_household;
end;
$$;

grant execute on function public.create_household_with_owner(text, text) to authenticated;
