import { supabase } from '../supabase/client'

export type ExchangeRateResult = {
  base: string
  target: string
  rate: number
  fetchedAt: string
}

export type ResolvedRate = {
  rate: number
  source: 'same' | 'live' | 'cached' | 'fallback'
}

export async function resolveExchangeRate(from: string, to: string, liveRate?: number | null): Promise<ResolvedRate> {
  if (from === to) return { rate: 1, source: 'same' }
  if (liveRate && Number.isFinite(liveRate) && liveRate > 0) return { rate: liveRate, source: 'live' }

  try {
    return { rate: await fetchExchangeRate(from, to), source: 'live' }
  } catch {
    try {
      const response = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      if (response.ok) {
        const payload = await response.json()
        const providerRate = Number(payload?.rates?.[to])
        if (Number.isFinite(providerRate) && providerRate > 0) return { rate: providerRate, source: 'live' }
      }
    } catch {
      return readCachedRate(from, to)
    }
    return readCachedRate(from, to)
  }
}

async function readCachedRate(from: string, to: string): Promise<ResolvedRate> {
  const { data } = await supabase
    .from('exchange_rates')
    .select('rate')
    .eq('base_currency', from)
    .eq('target_currency', to)
    .order('fetched_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const cached = Number((data as { rate?: unknown } | null)?.rate)
  if (Number.isFinite(cached) && cached > 0) return { rate: cached, source: 'cached' }
  return { rate: 1, source: 'fallback' }
}

export async function fetchExchangeRate(from: string, to: string): Promise<number> {
  if (from === to) return 1
  const { data, error } = await supabase.functions.invoke('exchange-rates', {
    body: { from, to },
  })
  if (error) {
    const details = typeof error.context === 'object' && error.context && 'error' in error.context
      ? String((error.context as { error?: unknown }).error || error.message)
      : error.message
    throw new Error(details || 'Exchange rate lookup failed')
  }
  if (!data || 'error' in data) {
    throw new Error(String((data as { error?: unknown })?.error || 'Exchange rate lookup failed'))
  }
  const rate = Number((data as ExchangeRateResult).rate)
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('Invalid exchange rate received')
  return rate
}
