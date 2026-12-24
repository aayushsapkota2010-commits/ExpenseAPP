import { supabase } from '../supabase/client'

export interface NotificationPrefs {
  budgetAlerts: boolean
  aiAnomalies: boolean
  weeklySummary: boolean
  billRenewals: boolean
}

const PREFS_KEY = 'expense_app_notification_prefs'

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  budgetAlerts: true,
  aiAnomalies: true,
  weeklySummary: false,
  billRenewals: true,
}

export function readLocalNotificationPrefs(): NotificationPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_NOTIFICATION_PREFS }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS }
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>
    return {
      budgetAlerts: parsed.budgetAlerts !== false,
      aiAnomalies: parsed.aiAnomalies === true,
      weeklySummary: parsed.weeklySummary === true,
      billRenewals: parsed.billRenewals !== false,
    }
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS }
  }
}

export function writeLocalNotificationPrefs(prefs: NotificationPrefs) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
}

export async function loadNotificationPrefs(userId?: string | null): Promise<NotificationPrefs> {
  const local = readLocalNotificationPrefs()
  if (!userId) return local

  const { data, error } = await (supabase.from('notification_preferences') as any)
    .select('budget_email_alerts, ai_anomaly_email_alerts, weekly_summary_email_alerts, bill_renewal_email_alerts')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return local

  if (!data) {
    await (supabase.from('notification_preferences') as any).upsert(
      {
        user_id: userId,
        budget_email_alerts: local.budgetAlerts,
        ai_anomaly_email_alerts: local.aiAnomalies,
        weekly_summary_email_alerts: local.weeklySummary,
        bill_renewal_email_alerts: local.billRenewals,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    return local
  }

  const next: NotificationPrefs = {
    budgetAlerts: data.budget_email_alerts !== false,
    aiAnomalies: data.ai_anomaly_email_alerts === true,
    weeklySummary: data.weekly_summary_email_alerts === true,
    billRenewals: data.bill_renewal_email_alerts !== false,
  }
  writeLocalNotificationPrefs(next)
  return next
}

export async function saveNotificationPrefs(userId: string | null | undefined, prefs: NotificationPrefs) {
  writeLocalNotificationPrefs(prefs)
  if (!userId) return
  const { error } = await (supabase.from('notification_preferences') as any).upsert(
    {
      user_id: userId,
      budget_email_alerts: prefs.budgetAlerts,
      ai_anomaly_email_alerts: prefs.aiAnomalies,
      weekly_summary_email_alerts: prefs.weeklySummary,
      bill_renewal_email_alerts: prefs.billRenewals,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )
  if (error) throw error
}
