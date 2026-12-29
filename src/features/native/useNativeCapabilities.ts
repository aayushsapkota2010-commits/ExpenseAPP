import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../app/providers'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { supabase } from '../../lib/supabase/client'
import { DEFAULT_NOTIFICATION_PREFS, loadNotificationPrefs } from '../../lib/notifications/preferences'
import {
  addNativeNotificationListener,
  cancelNativeNotifications,
  syncNativeNotifications,
} from '../../lib/native/notifications'
import { isAppLockEnabled } from '../../lib/native/appLock'
import { isNativeApp } from '../../lib/native/platform'

export function useNativeCapabilities() {
  const { user } = useAuth()
  const { householdId, household } = useHousehold()
  const navigate = useNavigate()
  const [appLocked, setAppLocked] = useState(false)

  const { data: lockEnabled = false, refetch: refreshLockState } = useQuery({
    queryKey: ['native-app-lock'],
    enabled: isNativeApp(),
    queryFn: isAppLockEnabled,
  })

  const { data: prefs = DEFAULT_NOTIFICATION_PREFS } = useQuery({
    queryKey: ['native-notification-prefs', user?.id],
    enabled: isNativeApp(),
    queryFn: () => loadNotificationPrefs(user?.id),
  })

  const { data: budgets = [] } = useQuery({
    queryKey: ['budgets', householdId],
    enabled: isNativeApp() && !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('budgets')
        .select('*, categories(name)')
        .eq('household_id', householdId!)
      return (data as any[]) || []
    },
  })

  const { data: expenses = [] } = useQuery({
    queryKey: ['budgets', 'expenses', householdId],
    enabled: isNativeApp() && !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('expenses')
        .select('category_id, amount, expense_date')
        .eq('household_id', householdId!)
      return (data as any[]) || []
    },
  })

  const { data: recurringRules = [] } = useQuery({
    queryKey: ['recurring', householdId],
    enabled: isNativeApp() && !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('recurring_rules')
        .select('*')
        .eq('household_id', householdId!)
        .eq('is_active', true)
      return (data as any[]) || []
    },
  })

  useEffect(() => {
    if (!isNativeApp()) return
    let active = true
    void addNativeNotificationListener((href) => {
      if (active) navigate(href)
    })
    return () => {
      active = false
    }
  }, [navigate])

  useEffect(() => {
    if (!isNativeApp()) return
    const handle = CapApp.addListener('pause', () => {
      void isAppLockEnabled().then((enabled) => {
        if (enabled) setAppLocked(true)
      })
    })
    return () => {
      void handle.then((subscription) => subscription.remove())
    }
  }, [])

  useEffect(() => {
    if (!isNativeApp()) return
    if (!user || !householdId) {
      void cancelNativeNotifications()
      return
    }
    void syncNativeNotifications({
      prefs,
      budgets,
      expenses,
      recurringRules,
      currencyCode: household?.currency_code || 'USD',
    })
  }, [user, householdId, household?.currency_code, prefs, budgets, expenses, recurringRules])

  return {
    appLocked,
    setAppLocked,
    lockEnabled,
    refreshLockState,
  }
}
