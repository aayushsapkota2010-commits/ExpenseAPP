import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import { isNativeApp } from './platform'
import type { NotificationPrefs } from '../notifications/preferences'
import { formatCurrency } from '../../shared/utils/currency'

const ASKED_KEY = 'expense_native_notifications_asked'
const BUDGET_ID_START = 1000
const BILL_ID_START = 1100
const MAX_ID = 1199

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function addDaysIso(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function nextDueDate(rule: any, today: string): string | null {
  if (typeof rule?.next_due_date === 'string' && rule.next_due_date) return rule.next_due_date.slice(0, 10)
  if (typeof rule?.start_date !== 'string' || !rule.start_date) return null
  let date = new Date(`${rule.start_date.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return null
  const limit = new Date(`${today}T00:00:00`)
  let guard = 0
  while (date < limit && guard < 240) {
    const frequency = String(rule.frequency || 'monthly').toLowerCase()
    if (frequency === 'daily') date.setDate(date.getDate() + 1)
    else if (frequency === 'weekly') date.setDate(date.getDate() + 7)
    else if (frequency === 'yearly') date.setFullYear(date.getFullYear() + 1)
    else date.setMonth(date.getMonth() + 1)
    guard += 1
  }
  return date.toISOString().slice(0, 10)
}

function atMorning(dateIso: string): Date {
  const date = new Date(`${dateIso}T09:00:00`)
  if (date.getTime() <= Date.now()) date.setTime(Date.now() + 60_000)
  return date
}

export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    const { display } = await LocalNotifications.requestPermissions()
    return display === 'granted'
  } catch {
    return false
  }
}

export async function maybeAskNativeNotificationPermission(prefs: NotificationPrefs): Promise<boolean> {
  if (!isNativeApp()) return false
  if (!prefs.budgetAlerts && !prefs.billRenewals) return false
  try {
    const { value } = await Preferences.get({ key: ASKED_KEY })
    if (value === 'denied') return false
    if (value !== 'granted') {
      const granted = await requestNativeNotificationPermission()
      await Preferences.set({ key: ASKED_KEY, value: granted ? 'granted' : 'denied' })
      if (!granted) return false
    }
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted'
  } catch {
    return false
  }
}

export async function cancelNativeNotifications(): Promise<void> {
  if (!isNativeApp()) return
  try {
    const { notifications } = await LocalNotifications.getPending()
    const ids = notifications
      .map((item) => Number(item.id))
      .filter((id) => id >= BUDGET_ID_START && id <= MAX_ID)
    if (ids.length) await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) })
  } catch {
    // Ignore cancellation errors.
  }
}

export async function syncNativeNotifications(input: {
  prefs: NotificationPrefs
  budgets: any[]
  expenses: any[]
  recurringRules: any[]
  currencyCode: string
}): Promise<void> {
  if (!isNativeApp()) return
  const allowed = await maybeAskNativeNotificationPermission(input.prefs)
  if (!allowed) {
    await cancelNativeNotifications()
    return
  }

  await cancelNativeNotifications()
  const today = todayIso()
  const notifications: Array<{ id: number; title: string; body: string; schedule: { at: Date }; extra?: Record<string, string> }> = []

  if (input.prefs.budgetAlerts) {
    let id = BUDGET_ID_START
    for (const budget of input.budgets || []) {
      if (id >= BILL_ID_START) break
      if (budget.period_start && budget.period_start > today) continue
      if (budget.period_end && budget.period_end < today) continue
      const limit = Number(budget.amount)
      if (!limit || limit <= 0) continue
      const spent = (input.expenses || [])
        .filter((expense) => expense.category_id === budget.category_id)
        .filter((expense) => !budget.period_start || String(expense.expense_date || '') >= budget.period_start)
        .filter((expense) => !budget.period_end || String(expense.expense_date || '') <= budget.period_end)
        .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)
      const ratio = spent / limit
      if (ratio < 0.75) continue
      const name = budget.categories?.name || 'Budget'
      notifications.push({
        id: id++,
        title: ratio >= 1 ? 'Budget limit reached' : 'Budget almost reached',
        body: `${name} is ${Math.round(ratio * 100)}% of ${formatCurrency(limit, input.currencyCode)}.`,
        schedule: { at: atMorning(addDaysIso(1)) },
        extra: { href: '/budgets' },
      })
    }
  }

  if (input.prefs.billRenewals) {
    let id = BILL_ID_START
    for (const rule of input.recurringRules || []) {
      if (id > MAX_ID) break
      if (rule.is_active === false) continue
      const due = nextDueDate(rule, today)
      if (!due || due < today || due > addDaysIso(3)) continue
      const amount = Number(rule.amount)
      const body = amount > 0
        ? `${rule.name} renews on ${due} for ${formatCurrency(amount, rule.currency_code || input.currencyCode)}.`
        : `${rule.name} renews on ${due}.`
      notifications.push({
        id: id++,
        title: 'Upcoming bill renewal',
        body,
        schedule: { at: atMorning(due) },
        extra: { href: '/recurring' },
      })
    }
  }

  if (!notifications.length) return
  try {
    await LocalNotifications.schedule({ notifications })
  } catch {
    // Scheduling may fail if the OS blocks notifications for this app.
  }
}

export async function addNativeNotificationListener(onOpen: (href: string) => void): Promise<() => void> {
  if (!isNativeApp()) return () => {}
  try {
    const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const href = event.notification?.extra?.href
      onOpen(typeof href === 'string' && href ? href : '/budgets')
    })
    return () => {
      void handle.remove()
    }
  } catch {
    return () => {}
  }
}
