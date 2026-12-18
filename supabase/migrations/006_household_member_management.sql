create table if not exists public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, email)
);

alter table public.household_invitations enable row level security;

drop policy if exists "household_invitations_select" on public.household_invitations;
create policy "household_invitations_select" on public.household_invitations
  for select using (public.is_household_member(household_id, auth.uid()));

revoke all on public.household_invitations from anon;
grant select on public.household_invitations to authenticated;

create or replace function public.is_household_admin(p_household_id uuid, p_user_id uuid)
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
      and role in ('owner', 'admin')
  );
$$;

drop function if exists public.list_household_members(uuid);

create or replace function public.list_household_members(p_household_id uuid)
returns table (
  id uuid,
  user_id uuid,
  role text,
  joined_at timestamptz,
  email text,
  display_name text,
  is_current_user boolean
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_household_member(p_household_id, auth.uid()) then
    raise exception 'You are not a member of this household';
  end if;

  return query
  select
    hm.id,
    hm.user_id,
    hm.role,
    hm.joined_at,
    coalesce(u.email, '') as email,
    coalesce(
      nullif(u.raw_user_meta_data ->> 'full_name', ''),
      nullif(u.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Member'
    ) as display_name,
    hm.user_id = auth.uid() as is_current_user
  from public.household_members hm
  left join auth.users u on u.id = hm.user_id
  where hm.household_id = p_household_id
  order by
    case hm.role when 'owner' then 0 when 'admin' then 1 else 2 end,
    hm.joined_at asc,
    u.email asc;
end;
$$;

drop function if exists public.list_household_invitations(uuid);

create or replace function public.list_household_invitations(p_household_id uuid)
returns table (
  id uuid,
  email text,
  role text,
  created_at timestamptz,
  invited_by_email text
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_household_admin(p_household_id, auth.uid()) then
    raise exception 'Only household owners and admins can view invitations';
  end if;

  return query
  select
    hi.id,
    hi.email,
    hi.role,
    hi.created_at,
    coalesce(u.email, '') as invited_by_email
  from public.household_invitations hi
  left join auth.users u on u.id = hi.invited_by
  where hi.household_id = p_household_id
  order by hi.created_at desc;
end;
$$;

create or replace function public.invite_household_member(
  p_household_id uuid,
  p_email text,
  p_role text default 'member'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_role text := lower(btrim(coalesce(p_role, 'member')));
  v_user_id uuid;
  v_previous_role text;
begin
  if auth.uid() is null or not public.is_household_admin(p_household_id, auth.uid()) then
    raise exception 'Only household owners and admins can invite members';
  end if;

  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter a valid email address';
  end if;

  if v_role not in ('admin', 'member') then
    raise exception 'Invalid member role';
  end if;

  select id into v_user_id
  from auth.users
  where lower(coalesce(email, '')) = v_email
  limit 1;

  delete from public.household_invitations
  where household_id = p_household_id and email = v_email;

  if v_user_id is not null then
    select role into v_previous_role
    from public.household_members
    where household_id = p_household_id and user_id = v_user_id;

    insert into public.household_members (household_id, user_id, role)
    values (p_household_id, v_user_id, v_role)
    on conflict (household_id, user_id) do update
      set role = excluded.role
      where public.household_members.role <> excluded.role
        and public.household_members.role <> 'owner';

    if found then
      insert into public.audit_logs (household_id, user_id, action, entity_type, new_data)
      values (
        p_household_id,
        auth.uid(),
        case when v_previous_role is null then 'member_added' else 'member_role_updated' end,
        'household_member',
        jsonb_build_object('email', v_email, 'previous_role', v_previous_role, 'role', v_role)
      );
      if v_previous_role is null then
        return 'joined';
      end if;
      return 'role_updated';
    end if;

    return 'already_member';
  end if;

  insert into public.household_invitations (household_id, email, role, invited_by)
  values (p_household_id, v_email, v_role, auth.uid())
  on conflict (household_id, email) do update
    set role = excluded.role,
        invited_by = excluded.invited_by,
        created_at = now()
    where public.household_invitations.role is distinct from excluded.role
       or public.household_invitations.invited_by is distinct from excluded.invited_by;

  insert into public.audit_logs (household_id, user_id, action, entity_type, new_data)
  values (p_household_id, auth.uid(), 'member_invited', 'household_invitation', jsonb_build_object('email', v_email, 'role', v_role));

  return 'invited';
end;
$$;

create or replace function public.accept_household_invitations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_accepted integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select lower(coalesce(email, '')) into v_email
  from auth.users
  where id = auth.uid();

  if v_email is null or v_email = '' then
    return 0;
  end if;

  insert into public.household_members (household_id, user_id, role)
  select hi.household_id, auth.uid(), hi.role
  from public.household_invitations hi
  where hi.email = v_email
  on conflict (household_id, user_id) do nothing;

  get diagnostics v_accepted = row_count;

  delete from public.household_invitations where email = v_email;

  return v_accepted;
end;
$$;

create or replace function public.accept_pending_household_invites()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.household_members (household_id, user_id, role)
  select hi.household_id, new.id, hi.role
  from public.household_invitations hi
  where hi.email = lower(coalesce(new.email, ''))
  on conflict (household_id, user_id) do nothing;

  delete from public.household_invitations
  where email = lower(coalesce(new.email, ''));

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_accept_household_invites on auth.users;
create trigger on_auth_user_created_accept_household_invites
  after insert on auth.users
  for each row execute function public.accept_pending_household_invites();

create or replace function public.update_household_member_role(
  p_household_id uuid,
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if auth.uid() is null or not public.is_household_owner(p_household_id, auth.uid()) then
    raise exception 'Only household owners can change roles';
  end if;

  if lower(btrim(coalesce(p_role, ''))) not in ('admin', 'member') then
    raise exception 'Invalid member role';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Owners cannot change their own role';
  end if;

  select role into v_role
  from public.household_members
  where household_id = p_household_id and user_id = p_user_id;

  if not found then
    raise exception 'Member not found';
  end if;

  if v_role = 'owner' then
    raise exception 'The household owner role cannot be changed';
  end if;

  update public.household_members
  set role = lower(btrim(p_role))
  where household_id = p_household_id and user_id = p_user_id;

  insert into public.audit_logs (household_id, user_id, action, entity_type, old_data, new_data)
  values (
    p_household_id,
    auth.uid(),
    'member_role_updated',
    'household_member',
    jsonb_build_object('user_id', p_user_id, 'role', v_role),
    jsonb_build_object('user_id', p_user_id, 'role', lower(btrim(p_role)))
  );
end;
$$;

drop function if exists public.transfer_household_ownership(uuid, uuid);

create or replace function public.transfer_household_ownership(
  p_household_id uuid,
  p_new_owner_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_role text;
  v_new_owner_role text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select role into v_current_role
  from public.household_members
  where household_id = p_household_id and user_id = auth.uid();

  if not found or v_current_role <> 'owner' then
    raise exception 'Only the household owner can transfer ownership';
  end if;

  if p_new_owner_user_id = auth.uid() then
    raise exception 'You are already the owner';
  end if;

  select role into v_new_owner_role
  from public.household_members
  where household_id = p_household_id and user_id = p_new_owner_user_id;

  if not found then
    raise exception 'Member not found';
  end if;

  update public.household_members
  set role = 'admin'
  where household_id = p_household_id and user_id = auth.uid();

  update public.household_members
  set role = 'owner'
  where household_id = p_household_id and user_id = p_new_owner_user_id;

  insert into public.audit_logs (household_id, user_id, action, entity_type, old_data, new_data)
  values (
    p_household_id,
    auth.uid(),
    'ownership_transferred',
    'household_member',
    jsonb_build_object('user_id', auth.uid(), 'role', 'owner'),
    jsonb_build_object('user_id', p_new_owner_user_id, 'previous_role', v_new_owner_role, 'role', 'owner')
  );
end;
$$;

create or replace function public.remove_household_member(p_household_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if auth.uid() is null or not public.is_household_owner(p_household_id, auth.uid()) then
    raise exception 'Only household owners can remove members';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Use leave household instead of removing yourself';
  end if;

  select role into v_role
  from public.household_members
  where household_id = p_household_id and user_id = p_user_id;

  if not found then
    raise exception 'Member not found';
  end if;

  if v_role = 'owner' then
    raise exception 'The household owner cannot be removed';
  end if;

  delete from public.household_members
  where household_id = p_household_id and user_id = p_user_id;

  insert into public.audit_logs (household_id, user_id, action, entity_type, old_data)
  values (
    p_household_id,
    auth.uid(),
    'member_removed',
    'household_member',
    jsonb_build_object('user_id', p_user_id, 'role', v_role)
  );
end;
$$;

create or replace function public.leave_household(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select role into v_role
  from public.household_members
  where household_id = p_household_id and user_id = auth.uid();

  if not found then
    raise exception 'You are not a member of this household';
  end if;

  if v_role = 'owner' then
    select count(*) into v_owner_count
    from public.household_members
    where household_id = p_household_id and role = 'owner';

    if v_owner_count <= 1 then
      raise exception 'Transfer ownership to another member before leaving';
    end if;
  end if;

  delete from public.household_members
  where household_id = p_household_id and user_id = auth.uid();

  insert into public.audit_logs (household_id, user_id, action, entity_type, old_data)
  values (
    p_household_id,
    auth.uid(),
    'member_left',
    'household_member',
    jsonb_build_object('role', v_role)
  );
end;
$$;

create or replace function public.cancel_household_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select household_id into v_household_id
  from public.household_invitations
  where id = p_invitation_id;

  if not found then
    return;
  end if;

  if not public.is_household_admin(v_household_id, auth.uid()) then
    raise exception 'Only household owners and admins can cancel invitations';
  end if;

  delete from public.household_invitations where id = p_invitation_id;
end;
$$;

create or replace function public.update_household_details(
  p_household_id uuid,
  p_name text,
  p_currency_code text default null
)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household public.households;
  v_name text := btrim(coalesce(p_name, ''));
  v_currency text;
begin
  if auth.uid() is null or not public.is_household_owner(p_household_id, auth.uid()) then
    raise exception 'Only household owners can update household details';
  end if;

  if v_name = '' then
    raise exception 'Household name is required';
  end if;

  select currency_code into v_currency from public.households where id = p_household_id;
  if not found then
    raise exception 'Household not found';
  end if;

  if p_currency_code is not null and btrim(p_currency_code) <> '' then
    v_currency := upper(btrim(p_currency_code));
  end if;

  if length(v_currency) <> 3 then
    raise exception 'Currency code must be 3 characters';
  end if;

  update public.households
  set name = v_name,
      currency_code = v_currency,
      updated_at = now()
  where id = p_household_id
  returning * into v_household;

  return v_household;
end;
$$;

revoke all on function public.is_household_admin(uuid, uuid) from public, anon;
revoke all on function public.list_household_members(uuid) from public, anon;
revoke all on function public.list_household_invitations(uuid) from public, anon;
revoke all on function public.invite_household_member(uuid, text, text) from public, anon;
revoke all on function public.accept_household_invitations() from public, anon;
revoke all on function public.update_household_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.transfer_household_ownership(uuid, uuid) from public, anon;
revoke all on function public.remove_household_member(uuid, uuid) from public, anon;
revoke all on function public.leave_household(uuid) from public, anon;
revoke all on function public.cancel_household_invitation(uuid) from public, anon;
revoke all on function public.update_household_details(uuid, text, text) from public, anon;

grant execute on function public.is_household_admin(uuid, uuid) to authenticated;
grant execute on function public.list_household_members(uuid) to authenticated;
grant execute on function public.list_household_invitations(uuid) to authenticated;
grant execute on function public.invite_household_member(uuid, text, text) to authenticated;
grant execute on function public.accept_household_invitations() to authenticated;
grant execute on function public.update_household_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.transfer_household_ownership(uuid, uuid) to authenticated;
grant execute on function public.remove_household_member(uuid, uuid) to authenticated;
grant execute on function public.leave_household(uuid) to authenticated;
grant execute on function public.cancel_household_invitation(uuid) to authenticated;
grant execute on function public.update_household_details(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
