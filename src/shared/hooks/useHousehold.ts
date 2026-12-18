import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'

export type HouseholdViewMode = 'my' | 'shared'

export type HouseholdView = {
  mode: HouseholdViewMode
  householdId: string | null
  month: string | null // YYYY-MM, only for shared view
}

const STORAGE_KEY = 'household-view'

function storageKey(userId?: string | null) {
  return `${STORAGE_KEY}:${userId || 'anonymous'}`
}

function readView(userId?: string | null): HouseholdView {
  if (typeof window === 'undefined') return { mode: 'my', householdId: null, month: null }
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (!raw) return { mode: 'my', householdId: null, month: null }
    const parsed = JSON.parse(raw)
    if (parsed?.mode === 'shared' && typeof parsed?.householdId === 'string' && parsed.householdId) {
      return { mode: 'shared', householdId: parsed.householdId, month: typeof parsed.month === 'string' ? parsed.month : null }
    }
  } catch { /* ignore */ }
  return { mode: 'my', householdId: null, month: null }
}

export function getHouseholdView(userId?: string | null): HouseholdView {
  return readView(userId)
}

export function setHouseholdView(view: HouseholdView, userId?: string | null) {
  if (typeof window === 'undefined') return
  if (view.mode === 'shared' && view.householdId) {
    window.localStorage.setItem(storageKey(userId), JSON.stringify({ mode: 'shared', householdId: view.householdId, month: view.month || null }))
  } else {
    window.localStorage.removeItem(storageKey(userId))
  }
  window.dispatchEvent(new CustomEvent('household-view-changed'))
}

export function clearHouseholdView(userId?: string | null) {
  setHouseholdView({ mode: 'my', householdId: null, month: null }, userId)
}

export function useHousehold() {
  const { user } = useAuth()
  const [view, setView] = useState<HouseholdView>(() => readView(user?.id))

  useEffect(() => {
    const syncView = () => setView(readView(user?.id))
    syncView()
    window.addEventListener('household-view-changed', syncView)
    window.addEventListener('storage', syncView)
    return () => {
      window.removeEventListener('household-view-changed', syncView)
      window.removeEventListener('storage', syncView)
    }
  }, [user?.id])

  const query = useQuery({
    queryKey: ['household', user?.id],
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data: member, error } = (await supabase
        .from('household_members')
        .select('household_id, role, households(*)')
        .eq('user_id', user!.id)
        .order('joined_at', { ascending: true })
        .limit(1)
        .maybeSingle()) as any

      if (error) throw error
      return {
        householdId: member?.household_id ? String(member.household_id) : null,
        household: member?.households ?? null,
        role: member?.role ?? null,
      }
    },
  })

  const isViewingShared = view.mode === 'shared' && !!view.householdId
  const activeHouseholdId = isViewingShared ? view.householdId : (query.data?.householdId ?? null)

  const sharedQuery = useQuery({
    queryKey: ['household-view', user?.id, view.householdId],
    enabled: !!user?.id && isViewingShared,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data, error } = await (supabase.from('households') as any)
        .select('id, name, currency_code')
        .eq('id', view.householdId!)
        .maybeSingle()
      if (error) throw error
      return data ?? null
    },
  })

  return {
    // active context (what pages should display)
    householdId: activeHouseholdId,
    household: isViewingShared ? (sharedQuery.data ?? null) : (query.data?.household ?? null),
    role: isViewingShared ? 'viewer' : (query.data?.role ?? null),
    // real membership (never lost)
    myHouseholdId: query.data?.householdId ?? null,
    myHousehold: query.data?.household ?? null,
    myRole: query.data?.role ?? null,
    isViewingShared,
    sharedView: isViewingShared ? view : null,
    isLoading: query.isLoading || (isViewingShared && sharedQuery.isLoading),
    isError: query.isError || (isViewingShared && sharedQuery.isError),
    error: query.error || sharedQuery.error,
    refetch: async () => {
      await query.refetch()
      if (isViewingShared) await sharedQuery.refetch()
    },
  }
}
