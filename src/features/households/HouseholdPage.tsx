import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { AlertCircle, LoaderCircle, Plus, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const inputBase =
  'w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'
const labelBase = 'font-label text-label-md text-light-on-surface'

export default function HouseholdPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [householdName, setHouseholdName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')

  const { data: household, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['household'],
    enabled: !!user,
    queryFn: async () => {
      const { data: member, error: memberError } = await supabase
        .from('household_members')
        .select('*, households(*)')
        .eq('user_id', (user as any)?.id)
        .order('joined_at', { ascending: true })
        .limit(1)
        .maybeSingle() as any

      if (memberError) throw memberError
      return member?.households ?? null
    },
  })

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const { data, error: rpcError } = await (supabase as any).rpc('create_household_with_owner', {
        p_name: name.trim(),
        p_currency_code: 'USD',
      })

      if (rpcError) {
        throw new Error(rpcError?.message || 'Failed to create household')
      }

      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['household'] })
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats'] })
      setHouseholdName('')
      toast.success('Household created with default categories')
    },
    onError: (mutationError: any) => {
      const msg = mutationError?.message || 'Could not create household'
      toast.error(msg)
    },
  })

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!householdName.trim() || createMutation.isPending) return
    createMutation.mutate(householdName)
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

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Household</h1>
        <p className="mt-1 font-body text-body-md text-light-on-surface-variant">Manage your household and members</p>
      </div>

      {!household ? (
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
      ) : (
        <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-2">
          <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Household details</h2>
            <div className="mt-gutter-lg flex items-center gap-gutter-md">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-light-primary font-headline text-headline-sm text-light-on-primary">
                {household.name.charAt(0).toUpperCase()}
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
          </section>

          <section className="rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Invite member</h2>
            <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
              Invite someone to share this household.
            </p>
            <div className="mt-gutter-lg flex flex-col gap-gutter-sm sm:flex-row">
              <input
                placeholder="email@example.com"
                type="email"
                value={inviteEmail}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInviteEmail(e.target.value)}
                className={inputBase}
              />
              <button
                type="button"
                onClick={() => toast.info('Invite feature coming soon')}
                className={`${pillSecondary} shrink-0`}
              >
                <UserPlus className="h-[18px] w-[18px]" aria-hidden="true" />
                Invite
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
