import { supabase } from '../../lib/supabase/client'

export type HouseholdMember = {
  id: string
  user_id: string
  role: string
  joined_at: string
  email: string
  display_name: string
  is_current_user: boolean
}

export type HouseholdInvitation = {
  id: string
  email: string
  role: string
  created_at: string
  invited_by_email: string
}

function isMissingRpc(error: any) {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    code === '42501' ||
    message.includes('could not find the function') ||
    message.includes('does not exist') ||
    message.includes('permission denied')
  )
}

function isMissingTable(error: any) {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  return code === 'PGRST205' || code === '42P01' || message.includes('does not exist')
}

function isRpcShapeError(error: any) {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  return code === '42804' || message.includes('structure of query does not match function result type')
}

function normalizeMembers(rows: any[], currentUserId: string, currentUserEmail?: string): HouseholdMember[] {
  return rows
    .map((row) => {
      const isCurrentUser = row.user_id === currentUserId
      return {
        id: String(row.id),
        user_id: String(row.user_id),
        role: String(row.role || 'member'),
        joined_at: String(row.joined_at || ''),
        email: isCurrentUser ? currentUserEmail || '' : '',
        display_name: isCurrentUser ? currentUserEmail?.split('@')[0] || 'You' : 'Member',
        is_current_user: isCurrentUser,
      }
    })
    .sort((a, b) => {
      const rank = (role: string) => (role === 'owner' ? 0 : role === 'admin' ? 1 : 2)
      return rank(a.role) - rank(b.role) || a.joined_at.localeCompare(b.joined_at)
    })
}

export async function listHouseholdMembers(
  householdId: string,
  currentUserId: string,
  currentUserEmail?: string
): Promise<HouseholdMember[]> {
  const { data, error } = await (supabase as any).rpc('list_household_members', {
    p_household_id: householdId,
  })

  if (!error) return normalizeMembers((data as any[]) || [], currentUserId, currentUserEmail)

  const direct = await (supabase.from('household_members') as any)
    .select('id, user_id, role, joined_at')
    .eq('household_id', householdId)
    .order('joined_at', { ascending: true })

  if (direct.error) throw direct.error
  return normalizeMembers((direct.data as any[]) || [], currentUserId, currentUserEmail)
}

export async function listHouseholdInvitations(householdId: string): Promise<HouseholdInvitation[]> {
  const { data, error } = await (supabase as any).rpc('list_household_invitations', {
    p_household_id: householdId,
  })

  if (!error) return (data as HouseholdInvitation[]) || []

  const direct = await (supabase.from('household_invitations') as any)
    .select('id, email, role, created_at, invited_by')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })

  if (direct.error) {
    if (isMissingTable(direct.error)) return []
    throw direct.error
  }

  return ((direct.data as any[]) || []).map((row) => ({
    id: String(row.id),
    email: String(row.email),
    role: String(row.role || 'member'),
    created_at: String(row.created_at || ''),
    invited_by_email: '',
  }))
}

export async function acceptHouseholdInvitations(): Promise<number> {
  const { data, error } = await (supabase as any).rpc('accept_household_invitations')
  if (error) {
    if (isMissingRpc(error)) return 0
    throw error
  }
  return Number(data) || 0
}

export async function inviteHouseholdMember(
  householdId: string,
  email: string,
  role: string
): Promise<string> {
  const { data, error } = await (supabase as any).rpc('invite_household_member', {
    p_household_id: householdId,
    p_email: email.trim(),
    p_role: role,
  })

  if (error) {
    if (isMissingRpc(error)) {
      throw new Error('Email invitations are not enabled on this project. Share the household ID below instead.')
    }
    throw new Error(error.message || 'Could not invite member')
  }

  return String(data)
}

export async function updateHouseholdDetails(
  householdId: string,
  name: string,
  currencyCode: string
): Promise<void> {
  const { error } = await (supabase as any).rpc('update_household_details', {
    p_household_id: householdId,
    p_name: name.trim(),
    p_currency_code: currencyCode.trim(),
  })

  if (!error) return
  if (!isMissingRpc(error)) throw new Error(error.message || 'Could not update household')

  const { error: updateError } = await (supabase.from('households') as any)
    .update({ name: name.trim(), currency_code: currencyCode.trim().toUpperCase(), updated_at: new Date().toISOString() })
    .eq('id', householdId)

  if (updateError) throw updateError
}

export async function updateMemberRole(householdId: string, targetUserId: string, nextRole: string): Promise<void> {
  if (nextRole === 'owner') throw new Error('The owner role cannot be assigned here')

  const { error } = await (supabase as any).rpc('update_household_member_role', {
    p_household_id: householdId,
    p_user_id: targetUserId,
    p_role: nextRole,
  })

  if (!error) return
  if (!isMissingRpc(error)) throw new Error(error.message || 'Could not update role')

  const { error: updateError } = await (supabase.from('household_members') as any)
    .update({ role: nextRole })
    .eq('household_id', householdId)
    .eq('user_id', targetUserId)

  if (updateError) throw new Error(updateError.message || 'Could not update role')
}

export async function transferHouseholdOwnership(
  householdId: string,
  newOwnerUserId: string,
  currentOwnerUserId: string
): Promise<void> {
  if (newOwnerUserId === currentOwnerUserId) return

  const { error } = await (supabase as any).rpc('transfer_household_ownership', {
    p_household_id: householdId,
    p_new_owner_user_id: newOwnerUserId,
  })

  if (!error) return
  if (!isMissingRpc(error) && !isRpcShapeError(error)) throw new Error(error.message || 'Could not transfer ownership')

  const { error: newOwnerError } = await (supabase.from('household_members') as any)
    .update({ role: 'owner' })
    .eq('household_id', householdId)
    .eq('user_id', newOwnerUserId)

  if (newOwnerError) throw new Error(newOwnerError.message || 'Could not transfer ownership')

  const { error: oldOwnerError } = await (supabase.from('household_members') as any)
    .update({ role: 'admin' })
    .eq('household_id', householdId)
    .eq('user_id', currentOwnerUserId)

  if (oldOwnerError) {
    throw new Error('Ownership transferred, but your old owner role could not be updated. Refresh and try again.')
  }
}

export async function removeHouseholdMember(householdId: string, targetUserId: string): Promise<void> {
  const { error } = await (supabase as any).rpc('remove_household_member', {
    p_household_id: householdId,
    p_user_id: targetUserId,
  })

  if (!error) return
  if (!isMissingRpc(error)) throw new Error(error.message || 'Could not remove member')

  const { error: deleteError } = await (supabase.from('household_members') as any)
    .delete()
    .eq('household_id', householdId)
    .eq('user_id', targetUserId)

  if (deleteError) throw new Error(deleteError.message || 'Could not remove member')
}

export async function leaveHousehold(householdId: string, currentUserId: string): Promise<void> {
  const { error } = await (supabase as any).rpc('leave_household', { p_household_id: householdId })

  if (!error) return
  if (!isMissingRpc(error)) throw new Error(error.message || 'Could not leave household')

  const { error: deleteError } = await (supabase.from('household_members') as any)
    .delete()
    .eq('household_id', householdId)
    .eq('user_id', currentUserId)

  if (deleteError) throw new Error(deleteError.message || 'Could not leave household')
}

export async function cancelHouseholdInvitation(invitationId: string): Promise<void> {
  const { error } = await (supabase as any).rpc('cancel_household_invitation', {
    p_invitation_id: invitationId,
  })

  if (!error) return
  if (!isMissingRpc(error)) throw new Error(error.message || 'Could not cancel invitation')

  const { error: deleteError } = await (supabase.from('household_invitations') as any)
    .delete()
    .eq('id', invitationId)

  if (deleteError && !isMissingTable(deleteError)) {
    throw new Error(deleteError.message || 'Could not cancel invitation')
  }
}

export async function joinHouseholdByCode(code: string, userId: string): Promise<string> {
  const householdId = code.trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(householdId)) {
    throw new Error('Enter a valid household ID')
  }

  const { error } = await (supabase.from('household_members') as any).insert({
    household_id: householdId,
    user_id: userId,
    role: 'member',
  })

  if (error) {
    if (error.code === '23505') throw new Error('You are already a member of this household')
    if (error.code === '23503') throw new Error('Household not found. Check the ID you pasted.')
    throw new Error(error.message || 'Could not join household')
  }

  return householdId
}
