import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const LOOKAHEAD_DAYS = 7

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function formatMoney(value: number, currencyCode: string) {
  const code = /^[A-Za-z]{3}$/.test(currencyCode) ? currencyCode.toUpperCase() : 'USD'
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(value)
  } catch {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
  }
}

function dateLabel(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  }).format(date)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!url || !serviceKey) throw new Error('Supabase service role is not configured')

    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || ''
    if (!token) throw new Error('Missing Authorization header')

    let userId: string | null = null
    if (token !== serviceKey) {
      if (!anonKey) throw new Error('Supabase anon key is not configured')
      const userClient = createClient(url, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
      const { data, error } = await userClient.auth.getUser(token)
      if (error || !data.user) throw new Error('Unauthorized')
      userId = data.user.id
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    const body = await req.json().catch(() => ({}))
    let householdId = typeof body?.householdId === 'string' ? body.householdId : ''

    if (userId && !householdId) {
      const { data: member } = await admin
        .from('household_members')
        .select('household_id')
        .eq('user_id', userId)
        .order('joined_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      householdId = member?.household_id || ''
    }

    if (userId && householdId) {
      const { data: membership } = await admin
        .from('household_members')
        .select('role')
        .eq('household_id', householdId)
        .eq('user_id', userId)
        .maybeSingle()
      if (!membership) throw new Error('You are not a member of this household')
    }

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) throw new Error('RESEND_API_KEY is not configured')

    const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') || 'Budget Alerts <onboarding@resend.dev>'
    const appUrl = Deno.env.get('NOTIFICATION_APP_URL') || ''

    const today = new Date().toISOString().slice(0, 10)
    const horizon = new Date(Date.now() + LOOKAHEAD_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    let query = admin
      .from('recurring_rules')
      .select('id, household_id, name, amount, currency_code, frequency, next_run_date')
      .eq('is_active', true)
      .gte('next_run_date', today)
      .lte('next_run_date', horizon)
    if (householdId) query = query.eq('household_id', householdId)

    const { data: rules, error: rulesError } = await query
    if (rulesError) throw rulesError

    let emailsSent = 0
    const errors: string[] = []

    for (const rule of (rules || []) as any[]) {
      const dueDate = String(rule.next_run_date || '').slice(0, 10)
      if (!dueDate) continue

      const { data: members } = await admin
        .from('household_members')
        .select('user_id')
        .eq('household_id', rule.household_id)
      if (!members?.length) continue

      for (const member of members as Array<{ user_id: string }>) {
        const { data: prefs } = await admin
          .from('notification_preferences')
          .select('bill_renewal_email_alerts')
          .eq('user_id', member.user_id)
          .maybeSingle()
        if (prefs?.bill_renewal_email_alerts === false) continue

        const { data: existing } = await admin
          .from('bill_reminder_log')
          .select('id')
          .eq('rule_id', rule.id)
          .eq('user_id', member.user_id)
          .eq('due_date', dueDate)
          .maybeSingle()
        if (existing) continue

        const { data: userData } = await admin.auth.admin.getUserById(member.user_id)
        const email = userData?.user?.email
        if (!email) continue

        const { error: logError } = await admin.from('bill_reminder_log').insert({
          household_id: rule.household_id,
          rule_id: rule.id,
          user_id: member.user_id,
          due_date: dueDate,
          status: 'pending',
        })
        if (logError) {
          errors.push(`Could not queue reminder for ${email}: ${logError.message}`)
          continue
        }

        const { data: queued } = await admin
          .from('bill_reminder_log')
          .select('id')
          .eq('rule_id', rule.id)
          .eq('user_id', member.user_id)
          .eq('due_date', dueDate)
          .maybeSingle()

        const amountLabel = formatMoney(Number(rule.amount) || 0, rule.currency_code)
        const subject = `Upcoming renewal: ${rule.name}`
        const html = `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1f2937">
            <h2 style="color:#0f766e">Upcoming bill renewal</h2>
            <p><strong>${escapeHtml(rule.name)}</strong> is scheduled to renew on <strong>${escapeHtml(dateLabel(dueDate))}</strong>.</p>
            <p>Amount: <strong>${escapeHtml(amountLabel)}</strong> · Frequency: ${escapeHtml(rule.frequency)}</p>
            ${appUrl ? `<p><a href="${escapeHtml(appUrl)}/recurring" style="color:#0f766e">Review this bill in Expense Manager</a></p>` : ''}
            <p style="font-size:12px;color:#6b7280">You can disable bill renewal emails in Settings → Notifications.</p>
          </div>`

        const delivery = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ from: fromEmail, to: [email], subject, html }),
        })

        if (!delivery.ok) {
          const detail = await delivery.text()
          if (queued) {
            await admin.from('bill_reminder_log').update({ status: 'failed' }).eq('id', queued.id)
          }
          errors.push(`Delivery failed for ${email}: ${detail.slice(0, 200)}`)
          continue
        }

        if (queued) {
          await admin.from('bill_reminder_log').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', queued.id)
        }
        emailsSent++
      }
    }

    return json({ billsChecked: (rules || []).length, emailsSent, errors })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Bill reminder check failed'
    return json({ error: message }, message.includes('Unauthorized') ? 401 : 500)
  }
})
