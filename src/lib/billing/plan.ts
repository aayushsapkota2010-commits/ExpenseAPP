import { supabase } from '../supabase/client'
import { getWebBaseUrl, isNativeApp } from '../native/platform'

export type PlanInfo = {
  plan: 'free' | 'pro'
  status: string
  current_period_end: string | null
  cancel_at_period_end: boolean
  is_pro: boolean
  household_limit: number
  monthly_expense_limit: number
  ai_enabled: boolean
}

export type UsageInfo = {
  households_owned: number
  expenses_this_month: number
  month_start: string
}

export type ProPriceInfo = {
  amount: number | null
  currency: string
  interval: string
  interval_count: number
  label: string | null
}

export const FREE_PLAN: PlanInfo = {
  plan: 'free',
  status: 'active',
  current_period_end: null,
  cancel_at_period_end: false,
  is_pro: false,
  household_limit: 1,
  monthly_expense_limit: 100,
  ai_enabled: false,
}

export async function fetchMyPlan(): Promise<PlanInfo> {
  const { data, error } = await (supabase as any).rpc('get_my_plan')
  if (error) throw new Error(error.message || 'Could not load your plan')
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return FREE_PLAN
  return {
    plan: row.plan === 'pro' ? 'pro' : 'free',
    status: row.status || 'active',
    current_period_end: row.current_period_end ?? null,
    cancel_at_period_end: !!row.cancel_at_period_end,
    is_pro: !!row.is_pro,
    household_limit: Number(row.household_limit ?? 1),
    monthly_expense_limit: Number(row.monthly_expense_limit ?? 100),
    ai_enabled: !!row.ai_enabled,
  }
}

export async function fetchMyUsage(): Promise<UsageInfo> {
  const { data, error } = await (supabase as any).rpc('get_my_usage')
  if (error) {
    return { households_owned: 0, expenses_this_month: 0, month_start: new Date().toISOString().slice(0, 10) }
  }
  const row = Array.isArray(data) ? data[0] : data
  return {
    households_owned: Number(row?.households_owned ?? 0),
    expenses_this_month: Number(row?.expenses_this_month ?? 0),
    month_start: row?.month_start ?? new Date().toISOString().slice(0, 10),
  }
}

async function readFunctionError(error: any, fallback: string): Promise<never> {
  const ctx = error?.context
  if (ctx && typeof ctx.clone === 'function') {
    try {
      const payload = await ctx.clone().json()
      if (payload?.error) throw new Error(String(payload.error))
    } catch (e) {
      if (e instanceof Error && e.message && e.message !== error.message) throw e
    }
  }
  throw new Error(error?.message || fallback)
}

export async function fetchProPrice(): Promise<ProPriceInfo | null> {
  const { data, error } = await supabase.functions.invoke('get-pro-price')
  if (error) {
    console.warn('get-pro-price failed:', error.message)
    return null
  }
  const row = data as ProPriceInfo | null
  if (!row?.currency) return null
  return {
    amount: typeof row.amount === 'number' ? row.amount : null,
    currency: row.currency,
    interval: row.interval || 'month',
    interval_count: Number(row.interval_count ?? 1),
    label: typeof row.label === 'string' ? row.label : null,
  }
}

export function formatProPricePeriod(price: ProPriceInfo | null): string {
  if (!price) return '/mo'
  const count = price.interval_count || 1
  const unit = price.interval === 'year' ? 'yr' : price.interval === 'week' ? 'wk' : 'mo'
  return count === 1 ? `/${unit}` : `/${count} ${unit}s`
}

function billingReturnBody(): { siteUrl?: string } {
  if (isNativeApp() && import.meta.env.VITE_PUBLIC_WEB_URL) {
    return { siteUrl: getWebBaseUrl() }
  }
  return {}
}

export async function startCheckout(priceId?: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('create-checkout-session', {
    body: { priceId, ...billingReturnBody() },
  })
  if (error) await readFunctionError(error, 'Could not start checkout')
  const url = (data as any)?.url
  if (!url) throw new Error('Checkout URL missing')
  return url
}

export async function openBillingPortal(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('create-portal-session', {
    body: { ...billingReturnBody() },
  })
  if (error) await readFunctionError(error, 'Could not open billing portal')
  const url = (data as any)?.url
  if (!url) throw new Error('Portal URL missing')
  return url
}
