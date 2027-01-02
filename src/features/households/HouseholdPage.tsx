import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { useHousehold, setHouseholdView, clearHouseholdView } from '../../shared/hooks/useHousehold'
import { AlertCircle, Check, Copy, Crown, Eye, LoaderCircle, LogOut, Pencil, Plus, Trash2, UserPlus, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { isNativeApp, shareText } from '../../lib/native/platform'

const NativeHouseholdView = lazy(() => import('../native/views/NativeHouseholdView'))
import {
  acceptHouseholdInvitations,
  cancelHouseholdInvitation,
  inviteHouseholdMember,
  joinHouseholdByCode,
  leaveHousehold,
  listHouseholdInvitations,
  listHouseholdMembers,
  removeHouseholdMember,
  transferHouseholdOwnership,
  updateHouseholdDetails,
  updateMemberRole,
} from './householdService'

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const pillDanger =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-xs rounded-full border border-light-error-container bg-light-error-container px-gutter-md py-1.5 font-label text-label-md text-light-on-error-container transition-colors duration-150 hover:bg-light-error-container/70 disabled:cursor-not-allowed disabled:opacity-60'
const inputBase =
  'w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'
const labelBase = 'font-label text-label-md text-light-on-surface'

function roleLabel(role: string) {
  return role === 'owner' ? 'Owner' : role === 'admin' ? 'Admin' : 'Member'
}

function roleBadge(role: string) {
  if (role === 'owner') return 'bg-light-primary-container/40 text-light-on-primary-container'
  if (role === 'admin') return 'bg-light-secondary-container/60 text-light-on-secondary-container'
  return 'bg-light-surface-container-low text-light-on-surface-variant'
}

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function HouseholdPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { householdId, household, role, isLoading, isError, error, refetch, myHouseholdId, myHousehold, myRole, isViewingShared, sharedView } = useHousehold()
  const [householdName, setHouseholdName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('member')
  const [detailName, setDetailName] = useState('')
  const [detailCurrency, setDetailCurrency] = useState('USD')
  const [editingDetails, setEditingDetails] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [showJoin, setShowJoin] = useState(false)
  const [viewMonth, setViewMonth] = useState(currentMonth())
  const [copiedHouseholdId, setCopiedHouseholdId] = useState(false)

  const effectiveHouseholdId = myHouseholdId ?? householdId
  const effectiveHousehold = myHousehold ?? household
  const effectiveRole = myRole ?? role
  const canManage = effectiveRole === 'owner' || effectiveRole === 'admin'

  const { data: members = [], isLoading: membersLoading, isError: membersError, error: membersQueryError } = useQuery({
    queryKey: ['household-members', effectiveHouseholdId, user?.id],
    enabled: !!effectiveHouseholdId && !!user?.id,
    queryFn: () => listHouseholdMembers(effectiveHouseholdId!, user!.id, user?.email || undefined),
  })

  const { data: invitations = [] } = useQuery({
    queryKey: ['household-invitations', effectiveHouseholdId],
    enabled: !!effectiveHouseholdId && canManage,
    queryFn: () => listHouseholdInvitations(effectiveHouseholdId!),
  })

  const { data: spend = { total: 0, byUser: {} as Record<string, number> } } = useQuery({
    queryKey: ['household-spend', effectiveHouseholdId],
    enabled: !!effectiveHouseholdId && !!user?.id,
    queryFn: async () => {
      const d = new Date()
      const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
      const { data, error } = await (supabase.from('expenses') as any)
        .select('amount_base, user_id')
        .eq('household_id', effectiveHouseholdId!)
        .gte('expense_date', start)
      if (error) throw error
      let total = 0
      const byUser: Record<string, number> = {}
      for (const row of (data as any[]) || []) {
        const amount = Number(row.amount_base) || 0
        total += amount
        const uid = String(row.user_id || 'unassigned')
        byUser[uid] = (byUser[uid] || 0) + amount
      }
      return { total, byUser }
    },
  })

  const invalidateHouseholdData = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['household'] }),
      queryClient.invalidateQueries({ queryKey: ['household-members'] }),
      queryClient.invalidateQueries({ queryKey: ['household-invitations'] }),
      queryClient.invalidateQueries({ queryKey: ['household-spend'] }),
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ])
  }, [queryClient])

  useEffect(() => {
    let cancelled = false

    const checkInvites = async () => {
      if (!user?.id || isLoading || effectiveHouseholdId) return
      try {
        const accepted = await acceptHouseholdInvitations()
        if (cancelled || accepted <= 0) return
        toast.success(`Joined ${accepted} household${accepted === 1 ? '' : 's'} from your invitation`)
        await invalidateHouseholdData()
      } catch {
        return
      }
    }

    void checkInvites()
    return () => {
      cancelled = true
    }
  }, [user?.id, isLoading, effectiveHouseholdId, invalidateHouseholdData])

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const { data, error: rpcError } = await (supabase as any).rpc('create_household_with_owner', {
        p_name: name.trim(),
        p_currency_code: 'USD',
      })
      if (rpcError) throw new Error(rpcError.message || 'Failed to create household')
      return data
    },
    onSuccess: async () => {
      await invalidateHouseholdData()
      setHouseholdName('')
      toast.success('Household created with default categories')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not create household'),
  })

  const joinMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Not authenticated')
      const targetHouseholdId = await joinHouseholdByCode(joinCode, user.id)
      return targetHouseholdId
    },
    onSuccess: async (targetHouseholdId) => {
      setJoinCode('')
      setShowJoin(false)
      setHouseholdView({ mode: 'shared', householdId: String(targetHouseholdId), month: viewMonth }, user?.id)
      await invalidateHouseholdData()
      toast.success('Viewing shared household for the selected month (your household is unchanged)')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not join household'),
  })

  const updateDetailsMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveHouseholdId) throw new Error('No household')
      await updateHouseholdDetails(effectiveHouseholdId, detailName, detailCurrency)
    },
    onSuccess: async () => {
      setEditingDetails(false)
      await invalidateHouseholdData()
      toast.success('Household details updated')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not update household'),
  })

  const inviteMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveHouseholdId) throw new Error('No household')
      return inviteHouseholdMember(effectiveHouseholdId, inviteEmail, inviteRole)
    },
    onSuccess: async (status) => {
      if (status === 'joined') toast.success('Member added to your household')
      else if (status === 'role_updated') toast.success('Member role updated')
      else if (status === 'invited') toast.success('Invitation recorded. They will join when they sign in with that email.')
      else toast.info('That person is already a member')
      setInviteEmail('')
      await invalidateHouseholdData()
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not invite member'),
  })

  const updateRoleMutation = useMutation({
    mutationFn: async ({ targetUserId, nextRole }: { targetUserId: string; nextRole: string }) => {
      if (!effectiveHouseholdId) throw new Error('No household')
      await updateMemberRole(effectiveHouseholdId, targetUserId, nextRole)
    },
    onSuccess: async () => {
      await invalidateHouseholdData()
      toast.success('Member role updated')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not update role'),
  })

  const transferOwnershipMutation = useMutation({
    mutationFn: async ({ targetUserId, targetLabel }: { targetUserId: string; targetLabel: string }) => {
      if (!effectiveHouseholdId || !user?.id) throw new Error('No household')
      await transferHouseholdOwnership(effectiveHouseholdId, targetUserId, user.id)
      return targetLabel
    },
    onSuccess: async (targetLabel) => {
      await invalidateHouseholdData()
      toast.success(`Ownership transferred to ${targetLabel}`)
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not transfer ownership'),
  })

  const removeMemberMutation = useMutation({
    mutationFn: async (targetUserId: string) => {
      if (!effectiveHouseholdId) throw new Error('No household')
      await removeHouseholdMember(effectiveHouseholdId, targetUserId)
    },
    onSuccess: async () => {
      await invalidateHouseholdData()
      toast.success('Member removed')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not remove member'),
  })

  const cancelInvitationMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      await cancelHouseholdInvitation(invitationId)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['household-invitations'] })
      toast.success('Invitation cancelled')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not cancel invitation'),
  })

  const leaveMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveHouseholdId || !user?.id) throw new Error('No household')
      await leaveHousehold(effectiveHouseholdId, user.id)
    },
    onSuccess: async () => {
      await invalidateHouseholdData()
      toast.success('You left the household')
    },
    onError: (mutationError: any) => toast.error(mutationError?.message || 'Could not leave household'),
  })

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!householdName.trim() || createMutation.isPending) return
    createMutation.mutate(householdName)
  }

  const submitJoin = () => {
    if (!joinCode.trim() || joinMutation.isPending) return
    joinMutation.mutate()
  }

  const copyHouseholdId = async () => {
    if (!effectiveHouseholdId) return
    try {
      await navigator.clipboard.writeText(effectiveHouseholdId)
      setCopiedHouseholdId(true)
      window.setTimeout(() => setCopiedHouseholdId(false), 1500)
    } catch {
      toast.error('Could not copy the household ID. Select and copy it manually.')
    }
  }

  const shareHousehold = async () => {
    if (!effectiveHouseholdId) return
    const text = `Join "${effectiveHousehold?.name || 'our household'}" in Expense Manager using this Household ID: ${effectiveHouseholdId}`
    try {
      await shareText({ title: effectiveHousehold?.name || 'Household ID', text, dialogTitle: 'Share household ID' })
      toast.success('Household ID ready to share')
    } catch {
      try {
        await copyHouseholdId()
        toast.success('Household ID copied to clipboard')
      } catch {
        toast.error('Could not share the household ID')
      }
    }
  }

  const householdViewProps = {
    isLoading,
    isError,
    errorMessage: (error as any)?.message || undefined,
    onRetry: () => refetch(),
    household: (effectiveHousehold as any) ?? null,
    householdId: (effectiveHouseholdId as string | null) ?? null,
    role: (effectiveRole as string | null) ?? null,
    canManage,
    isViewingShared,
    sharedMonth: sharedView?.month ?? null,
    onBackToMyHousehold: async () => { clearHouseholdView(user?.id); await invalidateHouseholdData(); toast.success('Back to your household') },
    householdName,
    onHouseholdNameChange: setHouseholdName,
    onCreateHousehold: () => { if (!householdName.trim() || createMutation.isPending) return; createMutation.mutate(householdName) },
    createPending: createMutation.isPending,
    createError: (createMutation.error as any)?.message || undefined,
    joinCode,
    onJoinCodeChange: setJoinCode,
    viewMonth,
    onViewMonthChange: setViewMonth,
    onJoin: submitJoin,
    joinPending: joinMutation.isPending,
    joinError: (joinMutation.error as any)?.message || undefined,
    editingDetails,
    onStartEdit: () => { setDetailName(effectiveHousehold?.name || ''); setDetailCurrency(effectiveHousehold?.currency_code || 'USD'); setEditingDetails(true) },
    onCancelEdit: () => { setEditingDetails(false); setDetailName(effectiveHousehold?.name || ''); setDetailCurrency(effectiveHousehold?.currency_code || 'USD') },
    detailName,
    onDetailNameChange: setDetailName,
    detailCurrency,
    onDetailCurrencyChange: setDetailCurrency,
    onSaveDetails: () => updateDetailsMutation.mutate(),
    saveDetailsPending: updateDetailsMutation.isPending,
    inviteEmail,
    onInviteEmailChange: setInviteEmail,
    inviteRole,
    onInviteRoleChange: setInviteRole,
    onInvite: () => { if (!inviteEmail.trim() || inviteMutation.isPending) return; inviteMutation.mutate() },
    invitePending: inviteMutation.isPending,
    copiedHouseholdId,
    onCopyHouseholdId: () => { void copyHouseholdId() },
    onShareHousehold: () => { void shareHousehold() },
    showJoin,
    onToggleJoin: () => setShowJoin((v) => !v),
    members: members as any,
    membersLoading,
    membersError: membersError ? ((membersQueryError as any)?.message || 'Could not load household members.') : undefined,
    onUpdateRole: (targetUserId: string, nextRole: string) => updateRoleMutation.mutate({ targetUserId, nextRole }),
    onTransferOwnership: (member: any) => { const label = member.display_name || member.email || 'this member'; if (confirm(`Transfer ownership to ${label}? You will become an admin and can then leave or switch households.`)) { transferOwnershipMutation.mutate({ targetUserId: member.user_id, targetLabel: label }) } },
    onRemoveMember: (member: any) => { if (confirm(`Remove ${member.display_name || member.email} from this household?`)) { removeMemberMutation.mutate(member.user_id) } },
    onLeave: () => { if (confirm('Leave this household? You will lose access to its shared data.')) leaveMutation.mutate() },
    leavePending: leaveMutation.isPending,
    invitations: invitations as any,
    onCancelInvitation: (inv: any) => { if (confirm(`Cancel the invitation for ${inv.email}?`)) { cancelInvitationMutation.mutate(inv.id) } },
    cancelInvitePending: cancelInvitationMutation.isPending,
    sharedSpend: spend.total,
    memberSpend: spend.byUser,
    currencyCode: effectiveHousehold?.currency_code || 'USD',
  }

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-44" /></div>}>
        <NativeHouseholdView {...householdViewProps} />
      </Suspense>
    )
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <div className="h-8 w-40 animate-pulse rounded-lg bg-light-surface-container-high" />
          <div className="h-4 w-64 animate-pulse rounded bg-light-surface-container-high" />
        </div>
        <div className="h-48 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Household</h1>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant">Manage your household and members</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-xl text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-light-error-container text-light-on-error-container">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-title text-title-md text-light-on-surface">Could not load your household</p>
            <p className="max-w-md font-body text-body-sm text-light-on-surface-variant">
              {(error as any)?.message || 'Please check your connection and try again.'}
            </p>
          </div>
          <button type="button" onClick={() => refetch()} className={pillSecondary}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (!effectiveHousehold) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Household</h1>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant">Manage your household and members</p>
        </div>
        <div className="max-w-xl rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
          <div className="mb-gutter-md flex h-11 w-11 items-center justify-center rounded-xl bg-light-surface-container-low text-light-on-surface-variant">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-headline text-headline-sm text-light-on-surface">Create a household</h2>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Set up a shared space to track expenses together.
          </p>

          <form onSubmit={onSubmit} className="mt-gutter-lg flex flex-col gap-gutter-md">
            <label htmlFor="householdName" className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Household name</span>
              <input
                id="householdName"
                value={householdName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHouseholdName(e.target.value)}
                placeholder="The Smith Family"
                className={inputBase}
                autoFocus
              />
            </label>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Default categories (Food, Transport, Shopping, Bills) are created automatically.
            </p>
            {createMutation.isError && (
              <div className="flex items-start gap-gutter-sm rounded-xl bg-light-error-container p-gutter-md font-body text-body-sm text-light-on-error-container" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{(createMutation.error as any)?.message || 'Could not create household'}</span>
              </div>
            )}
            <button type="submit" disabled={!householdName.trim() || createMutation.isPending} className={`${pillPrimary} w-full`}>
              {createMutation.isPending ? (
                <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
              {createMutation.isPending ? 'Creating...' : 'Create household'}
            </button>
          </form>
        </div>

        <div className="max-w-xl rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
          <h2 className="font-headline text-headline-sm text-light-on-surface">View a shared household</h2>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Have a household ID from another member? View their expenses for a specific month without leaving your own household.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              submitJoin()
            }}
            className="mt-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-md sm:flex-row">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Household ID"
                aria-label="Household ID"
                className={inputBase}
              />
              <input
                type="month"
                value={viewMonth}
                onChange={(e) => setViewMonth(e.target.value)}
                aria-label="Month to view"
                className={`${inputBase} sm:w-44`}
              />
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Temporary view only. Your own household and data stay unchanged.
            </p>
            <div>
              <button type="submit" disabled={!joinCode.trim() || joinMutation.isPending} className={pillSecondary}>
                {joinMutation.isPending ? 'Opening...' : 'View shared household'}
              </button>
            </div>
          </form>
          {joinMutation.isError && (
            <div className="mt-gutter-md flex items-start gap-gutter-sm rounded-xl bg-light-error-container p-gutter-md font-body text-body-sm text-light-on-error-container" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{(joinMutation.error as any)?.message || 'Could not join household'}</span>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col justify-between gap-gutter-sm sm:flex-row sm:items-center">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Household</h1>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant">Manage your household and members</p>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          {isViewingShared && (
            <button
              type="button"
              onClick={async () => { clearHouseholdView(user?.id); await invalidateHouseholdData(); toast.success('Back to your household') }}
              className={pillSecondary}
            >
              <X className="h-[18px] w-[18px]" aria-hidden="true" />
              Back to my household
            </button>
          )}
          <button type="button" onClick={() => setShowJoin((value) => !value)} className={pillSecondary}>
            <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
            {showJoin ? 'Hide view form' : 'View shared household'}
          </button>
        </div>
      </div>

      {isViewingShared && (
        <div className="flex flex-wrap items-center gap-gutter-sm rounded-2xl border border-light-primary/20 bg-light-primary-container/15 p-gutter-md font-body text-body-sm text-light-on-surface">
          <Eye className="h-4 w-4 text-light-primary" aria-hidden="true" />
          <span>
            Viewing <span className="font-label text-label-lg">{household?.name || 'shared household'}</span>
            {sharedView?.month ? ` for ${sharedView.month}` : ''}. Your own household and data are unchanged.
          </span>
        </div>
      )}

      {showJoin && (
        <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
          <h2 className="font-headline text-headline-sm text-light-on-surface">View a shared household</h2>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Enter a household ID to temporarily view its expenses for a selected month. This does not leave or change your own household.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              submitJoin()
            }}
            className="mt-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-md sm:flex-row">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Household ID"
                aria-label="Household ID"
                className={inputBase}
              />
              <input
                type="month"
                value={viewMonth}
                onChange={(e) => setViewMonth(e.target.value)}
                aria-label="Month to view"
                className={`${inputBase} sm:w-44`}
              />
            </div>
            <div>
              <button type="submit" disabled={!joinCode.trim() || joinMutation.isPending} className={pillSecondary}>
                {joinMutation.isPending ? 'Opening...' : 'View shared household'}
              </button>
            </div>
          </form>
          {joinMutation.isError && (
            <div className="mt-gutter-md flex items-start gap-gutter-sm rounded-xl bg-light-error-container p-gutter-md font-body text-body-sm text-light-on-error-container" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{(joinMutation.error as any)?.message || 'Could not join household'}</span>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-2">
        <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
          <div className="flex items-start justify-between gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Household details</h2>
            {role === 'owner' && !editingDetails && (
              <button
                type="button"
                onClick={() => {
                  setDetailName(household.name || '')
                  setDetailCurrency(household.currency_code || 'USD')
                  setEditingDetails(true)
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 font-label text-label-md text-light-primary transition-colors duration-150 hover:bg-light-surface-container-low"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </button>
            )}
          </div>

          {editingDetails ? (
            <div className="mt-gutter-lg flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className={labelBase}>Household name</span>
                <input value={detailName} onChange={(e) => setDetailName(e.target.value)} className={inputBase} />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className={labelBase}>Currency code</span>
                <input
                  value={detailCurrency}
                  onChange={(e) => setDetailCurrency(e.target.value.toUpperCase().slice(0, 3))}
                  maxLength={3}
                  className={inputBase}
                />
              </label>
              <div className="flex flex-wrap gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => updateDetailsMutation.mutate()}
                  disabled={updateDetailsMutation.isPending || !detailName.trim() || detailCurrency.length !== 3}
                  className={pillPrimary}
                >
                  {updateDetailsMutation.isPending ? 'Saving...' : 'Save details'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingDetails(false)
                    setDetailName(household.name || '')
                    setDetailCurrency(household.currency_code || 'USD')
                  }}
                  className={pillSecondary}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-gutter-lg flex items-center gap-gutter-md">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-light-primary font-headline text-headline-sm text-light-on-primary">
                {(household.name || 'H').charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-title text-title-md text-light-on-surface">{household.name}</p>
                <p className="flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                  Currency
                  <span className="rounded-full bg-light-surface-container-low px-2 py-0.5 font-label text-label-md text-light-on-surface">
                    {household.currency_code}
                  </span>
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Invite member</h2>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Add someone by email, or share the household ID below so they can join themselves.
          </p>
          {canManage ? (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (!inviteEmail.trim() || inviteMutation.isPending) return
                inviteMutation.mutate()
              }}
              className="mt-gutter-lg flex flex-col gap-gutter-sm sm:flex-row"
            >
              <input
                placeholder="email@example.com"
                type="email"
                required
                value={inviteEmail}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInviteEmail(e.target.value)}
                className={inputBase}
              />
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} className={`${inputBase} sm:w-32`} aria-label="Invite role">
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button type="submit" disabled={!inviteEmail.trim() || inviteMutation.isPending} className={`${pillSecondary} shrink-0`}>
                {inviteMutation.isPending ? (
                  <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
                Invite
              </button>
            </form>
          ) : (
            <p className="mt-gutter-lg rounded-xl bg-light-surface-container-low p-gutter-md font-body text-body-sm text-light-on-surface-variant">
              Only owners and admins can invite members by email. You can still share the household ID below.
            </p>
          )}

          <div className="mt-gutter-lg border-t border-light-outline-variant/25 pt-gutter-md">
            <p className="font-label text-label-md text-light-on-surface-variant">Household ID</p>
            <div className="mt-gutter-xs flex flex-wrap items-center gap-gutter-sm">
              <code className="min-w-0 flex-1 truncate rounded-xl bg-light-surface-container-low px-3 py-2 font-mono text-mono-sm text-light-on-surface">
                {householdId}
              </code>
              <button type="button" onClick={() => void copyHouseholdId()} className={pillSecondary}>
                {copiedHouseholdId ? <Check className="h-[18px] w-[18px]" aria-hidden="true" /> : <Copy className="h-[18px] w-[18px]" aria-hidden="true" />}
                {copiedHouseholdId ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant">
              Anyone with this ID can join from Household → Join a household.
            </p>
          </div>
        </section>
      </div>

      <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Members</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">{members.length} people in this household</p>
          </div>
          {role !== 'owner' && (
            <button
              type="button"
              onClick={() => {
                if (confirm('Leave this household? You will lose access to its shared data.')) leaveMutation.mutate()
              }}
              disabled={leaveMutation.isPending}
              className={pillSecondary}
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
              Leave household
            </button>
          )}
        </div>

        {membersLoading ? (
          <div className="mt-gutter-lg h-24 animate-pulse rounded-xl bg-light-surface-container-low" />
        ) : membersError ? (
          <div className="mt-gutter-lg flex items-start gap-gutter-sm rounded-xl bg-light-error-container p-gutter-md font-body text-body-sm text-light-on-error-container">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Could not load household members. {(membersQueryError as any)?.message || 'Please try again.'}
            </span>
          </div>
        ) : (
          <div className="mt-gutter-lg flex flex-col gap-gutter-sm">
            {members.map((member) => {
              const isOwner = member.role === 'owner'
              const canEdit = role === 'owner' && !member.is_current_user && !isOwner
              return (
                <div key={member.id} className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-xl border border-light-outline-variant/40 p-gutter-md">
                  <div className="flex min-w-0 items-center gap-gutter-sm">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low font-label text-label-lg text-light-on-surface-variant">
                      {(member.display_name || member.email || 'M').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="truncate font-label text-label-lg text-light-on-surface">{member.display_name || 'Member'}</span>
                        {member.is_current_user && (
                          <span className="rounded-full bg-light-surface-container-low px-2 py-0.5 font-label text-label-md text-light-on-surface-variant">You</span>
                        )}
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-label text-label-md ${roleBadge(member.role)}`}>
                          {isOwner && <Crown className="h-3 w-3" aria-hidden="true" />}
                          {roleLabel(member.role)}
                        </span>
                      </div>
                      <p className="truncate font-body text-body-sm text-light-on-surface-variant">{member.email || 'Email unavailable'}</p>
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <select
                        value={member.role}
                        onChange={(e) => updateRoleMutation.mutate({ targetUserId: member.user_id, nextRole: e.target.value })}
                        disabled={updateRoleMutation.isPending}
                        aria-label={`Role for ${member.display_name || member.email}`}
                        className={`${inputBase} w-auto py-1.5`}
                      >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const label = member.display_name || member.email || 'this member'
                          if (confirm(`Transfer ownership to ${label}? You will become an admin and can then leave or switch households.`)) {
                            transferOwnershipMutation.mutate({ targetUserId: member.user_id, targetLabel: label })
                          }
                        }}
                        disabled={transferOwnershipMutation.isPending}
                        className={pillSecondary}
                        aria-label={`Transfer ownership to ${member.display_name || member.email}`}
                      >
                        <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                        Make owner
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Remove ${member.display_name || member.email} from this household?`)) {
                            removeMemberMutation.mutate(member.user_id)
                          }
                        }}
                        disabled={removeMemberMutation.isPending}
                        className={pillDanger}
                        aria-label={`Remove ${member.display_name || member.email}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
            {members.length === 0 && (
              <p className="rounded-xl bg-light-surface-container-low p-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                No members found.
              </p>
            )}
          </div>
        )}
      </section>

      {canManage && invitations.length > 0 && (
        <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Pending invitations</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            These people will be added automatically when they sign up with the invited email.
          </p>
          <div className="mt-gutter-lg flex flex-col gap-gutter-sm">
            {invitations.map((invitation) => (
              <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-xl border border-light-outline-variant/40 p-gutter-md">
                <div className="min-w-0">
                  <p className="truncate font-label text-label-lg text-light-on-surface">{invitation.email}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {roleLabel(invitation.role)} · Invited {new Date(invitation.created_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Cancel the invitation for ${invitation.email}?`)) {
                      cancelInvitationMutation.mutate(invitation.id)
                    }
                  }}
                  disabled={cancelInvitationMutation.isPending}
                  className={pillSecondary}
                >
                  <X className="h-[18px] w-[18px]" aria-hidden="true" />
                  Cancel invite
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
