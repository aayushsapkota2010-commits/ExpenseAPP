import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isCurrencyCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z]{3}$/.test(value.trim())
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || ''
    if (!token) throw new Error('Missing Authorization header')

    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!url || !anonKey) throw new Error('Supabase is not configured')

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const { data, error } = await userClient.auth.getUser(token)
    if (error || !data.user) throw new Error('Unauthorized')

    const body = await req.json()
    const from = isCurrencyCode(body?.from) ? body.from.toUpperCase() : ''
    const to = isCurrencyCode(body?.to) ? body.to.toUpperCase() : ''
    if (!from) throw new Error('A valid base currency is required')

    const target = to || from
    const requestUrl = from === target
      ? null
      : `https://api.frankfurter.app/latest?from=${from}&to=${target}`

    let rate = 1
    let fetchedAt = new Date().toISOString()

    if (requestUrl) {
      const response = await fetch(requestUrl)
      if (!response.ok) throw new Error(`Exchange rate provider returned ${response.status}`)
      const payload = await response.json()
      const providerRate = Number(payload?.rates?.[target])
      if (!Number.isFinite(providerRate) || providerRate <= 0) {
        throw new Error(`No exchange rate available for ${from} to ${target}`)
      }
      rate = providerRate
      if (payload?.date) fetchedAt = `${payload.date}T00:00:00.000Z`

      const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
      if (url && serviceKey) {
        const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
        await admin.from('exchange_rates').insert({
          base_currency: from,
          target_currency: target,
          rate,
          fetched_at: fetchedAt,
        })
      }
    }

    return json({ base: from, target, rate, fetchedAt })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Exchange rate lookup failed'
    return json({ error: message }, message.includes('Unauthorized') ? 401 : 400)
  }
})
