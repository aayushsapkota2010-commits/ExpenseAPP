
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const WARN_THRESHOLD = 0.75
const RETRY_AFTER_MS = 10 * 60 * 1000

type BudgetRow = {
  id: string
  household_id: string
  category_id: string
  amount: number | string
  period_start: string
  period_end: string
  categories: { name?: string } | Array<{ name?: string }> | null
}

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

function getDisplayName(user: { user_metadata?: Record<string, unknown> } | null, email: string) {
  const metadata = user?.user_metadata || {}
  const fullName = metadata.full_name || metadata.name
  if (typeof fullName === 'string' && fullName.trim()) return fullName.trim().split(' ')[0]
  return email.split('@')[0] || 'there'
}

function buildEmailHtml(params: {
  isExceeded: boolean
  displayName: string
  categoryName: string
  householdName: string
  spent: string
  limit: string
  difference: string
  periodStart: string
  periodEnd: string
  appUrl: string
}) {
  const heading = params.isExceeded ? 'Budget limit exceeded' : 'Budget nearing its limit'
  const summary = params.isExceeded
    ? `Spending for <strong>${escapeHtml(params.categoryName)}</strong> has exceeded the budget for ${escapeHtml(params.householdName)}.`
    : `Spending for <strong>${escapeHtml(params.categoryName)}</strong> has reached ${Math.round(WARN_THRESHOLD * 100)}% of the budget for ${escapeHtml(params.householdName)}.`
  const statusLabel = params.isExceeded ? 'Over budget by' : 'Remaining'
  const link = params.appUrl ? `${params.appUrl}/budgets` : '/budgets'
  const bannerColor = params.isExceeded ? '#C7442E' : '#A6630B'
  const bannerBg = params.isExceeded ? '#FDECEA' : '#FFF4E5'

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#F4F5F7;font-family:Arial,Helvetica,sans-serif;color:#1B1B1F;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;background:${bannerBg};border-bottom:2px solid ${bannerColor};">
          <h1 style="margin:0;font-size:22px;color:${bannerColor};">${heading}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">Hi ${escapeHtml(params.displayName)},</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.5;">${summary}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E3E5E9;border-radius:12px;">
            <tr>
              <td style="padding:14px 18px;font-size:14px;color:#565B66;">Spent</td>
              <td style="padding:14px 18px;font-size:15px;font-weight:bold;text-align:right;">${escapeHtml(params.spent)}</td>
            </tr>
            <tr>
              <td style="padding:14px 18px;font-size:14px;color:#565B66;border-top:1px solid #E3E5E9;">Budget limit</td>
              <td style="padding:14px 18px;font-size:15px;font-weight:bold;text-align:right;border-top:1px solid #E3E5E9;">${escapeHtml(params.limit)}</td>
            </tr>
            <tr>
              <td style="padding:14px 18px;font-size:14px;color:#565B66;border-top:1px solid #E3E5E9;">${statusLabel}</td>
              <td style="padding:14px 18px;font-size:15px;font-weight:bold;text-align:right;border-top:1px solid #E3E5E9;color:${bannerColor};">${escapeHtml(params.difference)}</td>
            </tr>
            <tr>
              <td style="padding:14px 18px;font-size:14px;color:#565B66;border-top:1px solid #E3E5E9;">Period</td>
              <td style="padding:14px 18px;font-size:14px;text-align:right;border-top:1px solid #E3E5E9;">${escapeHtml(params.periodStart)} - ${escapeHtml(params.periodEnd)}</td>
            </tr>
          </table>
          <p style="margin:24px 0 0;">
            <a href="${escapeHtml(link)}" style="display:inline-block;padding:11px 20px;background:#006A6A;color:#FFFFFF;text-decoration:none;border-radius:24px;font-size:14px;font-weight:bold;">Review budgets</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const resendKey = Deno.env.get('RESEND_API_KEY')
    const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') || 'Budget Alerts <onboarding@resend.dev>'
    const appUrl = (Deno.env.get('NOTIFICATION_APP_URL') || '').replace(/\/$/, '')

    if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase service credentials are missing')
    if (!resendKey) return json({ error: 'RESEND_API_KEY is not configured' }, 500)

    const authHeader = req.headers.get('Authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) return json({ error: 'Missing authorization' }, 401)

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const isServiceCall = token === serviceRoleKey
    let callerId: string | null = null
    if (!isServiceCall) {
      const { data, error } = await admin.auth.getUser(token)
      if (error || !data.user) return json({ error: 'Invalid authorization' }, 401)
      callerId = data.user.id
    }

    const body = await req.json().catch(() => ({}))
    const requestedHouseholdId = body?.householdId ? String(body.householdId) : null
    if (!isServiceCall && !requestedHouseholdId) return json({ error: 'householdId is required' }, 400)

    let householdIds: string[] = []
    if (requestedHouseholdId) {
      if (!isServiceCall) {
        const { data: membership, error } = await admin
          .from('household_members')
          .select('id')
          .eq('household_id', requestedHouseholdId)
          .eq('user_id', callerId!)
          .maybeSingle()
        if (error) throw error
        if (!membership) return json({ error: 'You are not a member of this household' }, 403)
      }
      householdIds = [requestedHouseholdId]
    } else {
      const { data, error } = await admin.from('households').select('id')
      if (error) throw error
      householdIds = ((data ?? []) as Array<{ id: string }>).map((h) => h.id)
    }

    if (!householdIds.length) return json({ budgetsChecked: 0, emailsSent: 0, errors: [] })

    const now = new Date()
    const today = now.toISOString().slice(0, 10)
    const monthStart = `${today.slice(0, 7)}-01`
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
    const [{ data: householdRows, error: householdsError }, { data: budgetRows, error: budgetsError }] = await Promise.all([
      admin.from('households').select('id, name, currency_code').in('id', householdIds),
      admin
        .from('budgets')
        .select('id, household_id, category_id, amount, period_start, period_end, categories(name)')
        .in('household_id', householdIds),
    ])
    if (householdsError) throw householdsError
    if (budgetsError) throw budgetsError

    type HouseholdRow = { id: string; name: string; currency_code: string }
    const householdById = new Map(((householdRows ?? []) as HouseholdRow[]).map((h) => [h.id, h]))
    const budgets = (budgetRows ?? []) as BudgetRow[]
    const errors: string[] = []
    let emailsSent = 0

    for (const budget of budgets) {
      const periodStart = budget.period_start || monthStart
      const periodEnd = budget.period_end || monthEnd
      if (periodStart > today || periodEnd < today) continue
      const limit = Number(budget.amount)
      if (!Number.isFinite(limit) || limit <= 0) continue

      const { data: expenseRows, error: expensesError } = await admin
        .from('expenses')
        .select('amount')
        .eq('household_id', budget.household_id)
        .eq('category_id', budget.category_id)
        .gte('expense_date', periodStart)
        .lte('expense_date', periodEnd)
      if (expensesError) {
        errors.push(`Expenses: ${expensesError.message}`)
        continue
      }

      const spent = ((expenseRows ?? []) as Array<{ amount: number | string }>).reduce(
        (sum, row) => sum + (Number(row.amount) || 0),
        0
      )
      const spentAmount = Math.round(spent * 100) / 100
      const alertType: 'warning' | 'exceeded' | null =
        spentAmount > limit ? 'exceeded' : spentAmount >= limit * WARN_THRESHOLD ? 'warning' : null
      if (!alertType) continue

      const categoryRelation = budget.categories
      const categoryName = Array.isArray(categoryRelation)
        ? categoryRelation[0]?.name || 'Category'
        : categoryRelation?.name || 'Category'
      const household = householdById.get(budget.household_id)
      const currencyCode = household?.currency_code || 'USD'
      const householdName = household?.name || 'Your household'
      const spentLabel = formatMoney(spentAmount, currencyCode)
      const limitLabel = formatMoney(limit, currencyCode)
      const differenceLabel = formatMoney(
        alertType === 'exceeded' ? spentAmount - limit : limit - spentAmount,
        currencyCode
      )

      const { data: memberRows, error: membersError } = await admin
        .from('household_members')
        .select('user_id')
        .eq('household_id', budget.household_id)
      if (membersError) {
        errors.push(`Members: ${membersError.message}`)
        continue
      }

      for (const member of (memberRows ?? []) as Array<{ user_id: string }>) {
        const { data: preference, error: preferenceError } = await admin
          .from('notification_preferences')
          .select('budget_email_alerts')
          .eq('user_id', member.user_id)
          .maybeSingle()
        if (preferenceError) {
          errors.push(`Preferences: ${preferenceError.message}`)
          continue
        }
        if (preference && preference.budget_email_alerts === false) continue

        const alertKey = {
          household_id: budget.household_id,
          budget_id: budget.id,
          user_id: member.user_id,
          period_start: periodStart,
          notification_type: alertType,
        }
        const logValues = {
          ...alertKey,
          spent_amount: spentAmount,
          status: 'pending',
          sent_at: null,
          budget_amount: limit,
          updated_at: new Date().toISOString(),
        }
        const isHandled = (log: any) => {
          if (!log) return false
          if (Number(log.spent_amount) !== spentAmount) return false
          const ageMs = log.created_at ? Date.now() - Date.parse(log.created_at) : RETRY_AFTER_MS + 1
          return log.status === 'sent' || (log.status === 'pending' && ageMs <= RETRY_AFTER_MS)
        }
        const { data: exactLog, error: exactLogError } = await admin
          .from('budget_notification_log')
          .select('id, status, created_at, spent_amount')
          .match({ ...alertKey, spent_amount: spentAmount })
          .maybeSingle()
        if (exactLogError) {
          errors.push(`Log: ${exactLogError.message}`)
          continue
        }
        if (isHandled(exactLog)) continue

        let claimId: string | undefined = exactLog?.id
        if (!claimId) {
          const { data: inserted, error: insertError } = await admin
            .from('budget_notification_log')
            .insert(logValues)
            .select('id')
            .maybeSingle()
          if (insertError) {
            if (String(insertError.code) !== '23505') {
              errors.push(`Log: ${insertError.message}`)
              continue
            }
            const { data: racedLog, error: racedLogError } = await admin
              .from('budget_notification_log')
              .select('id, status, created_at, spent_amount')
              .match({ ...alertKey, spent_amount: spentAmount })
              .maybeSingle()
            if (racedLogError) {
              errors.push(`Log: ${racedLogError.message}`)
              continue
            }
            if (isHandled(racedLog)) continue
            claimId = racedLog?.id
          } else {
            claimId = inserted?.id
          }
        }

        if (!claimId) {
          const { data: existingAlert, error: existingAlertError } = await admin
            .from('budget_notification_log')
            .select('id, status, created_at, spent_amount')
            .match(alertKey)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (existingAlertError) {
            errors.push(`Log: ${existingAlertError.message}`)
            continue
          }
          if (isHandled(existingAlert)) continue
          claimId = existingAlert?.id
        }

        if (claimId) {
          const { error: retryError } = await admin
            .from('budget_notification_log')
            .update(logValues)
            .eq('id', claimId)
          if (retryError) {
            errors.push(`Log: ${retryError.message}`)
            continue
          }
        }
        if (!claimId) continue

        const { data: userData, error: userError } = await admin.auth.admin.getUserById(member.user_id)
        const email = userData?.user?.email
        if (userError || !email) {
          await admin.from('budget_notification_log').update({
            status: 'failed',
            updated_at: new Date().toISOString(),
          }).eq('id', claimId)
          errors.push(`No email for user ${member.user_id}`)
          continue
        }

        const isExceeded = alertType === 'exceeded'
        const subject = isExceeded
          ? `Budget exceeded: ${categoryName} (${spentLabel})`
          : `Budget alert: ${categoryName} at ${Math.round(WARN_THRESHOLD * 100)}% (${spentLabel})`
        const html = buildEmailHtml({
          isExceeded,
          displayName: getDisplayName(userData.user as any, email),
          categoryName,
          householdName,
          spent: spentLabel,
          limit: limitLabel,
          difference: differenceLabel,
          periodStart,
          periodEnd,
          appUrl,
        })

        const delivery = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [email],
            subject,
            html,
          }),
        })

        if (!delivery.ok) {
          const detail = await delivery.text()
          await admin.from('budget_notification_log').update({
            status: 'failed',
            updated_at: new Date().toISOString(),
          }).eq('id', claimId)
          errors.push(`Delivery failed for user ${member.user_id}: ${detail.slice(0, 200)}`)
          continue
        }

        const { error: updateError } = await admin
          .from('budget_notification_log')
          .update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq('id', claimId)
        if (updateError) errors.push(`Log update: ${updateError.message}`)
        emailsSent++
      }
    }

    return json({ budgetsChecked: budgets.length, emailsSent, errors })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return json({ error: message }, 500)
  }
})
