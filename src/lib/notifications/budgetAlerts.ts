import { toast } from 'sonner'
import { supabase } from '../supabase/client'

export type BudgetAlertResult = {
  budgetsChecked?: number
  emailsSent?: number
  errors?: string[]
  error?: string
}

export type BudgetAlertOutcome = {
  ok: boolean
  result: BudgetAlertResult | null
  message: string | null
}

function describeError(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const value = error as { message?: unknown; error?: unknown; error_description?: unknown }
    return String(value.message || value.error || value.error_description || 'Unknown error')
  }
  return 'Unknown error'
}

async function readFunctionError(error: any) {
  const context = error?.context
  if (context instanceof Response) {
    const text = await context.text().catch(() => '')
    if (text) {
      try {
        const parsed = JSON.parse(text)
        return String(parsed.error || parsed.message || text)
      } catch {
        return text
      }
    }
  }
  return describeError(error)
}

function friendlyMessage(detail: string) {
  const lower = detail.toLowerCase()
  if (lower.includes('not found') || lower.includes('404')) {
    return 'Budget alert service is not deployed. Ask the administrator to deploy the budget-alerts function.'
  }
  if (lower.includes('resend_api_key') || lower.includes('api key')) {
    return 'Budget alert email service is not configured. Ask the administrator to set the Resend key.'
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Budget alert service is unreachable. Check your internet connection and try again.'
  }
  if (lower.includes('invalid authorization') || lower.includes('401')) {
    return 'Budget alert service denied the request. Please sign in again.'
  }
  return detail
}

function showTopAlert(title: string, description: string) {
  window.dispatchEvent(new CustomEvent('app-alert', { detail: { title, description } }))
}

function notify(title: string, detail: string) {
  const message = friendlyMessage(detail)
  console.warn(title, detail)
  toast.error(title, { description: message.slice(0, 300) })
  showTopAlert(title, message)
  return message
}

export async function checkBudgetAlerts(householdId?: string | null): Promise<BudgetAlertOutcome> {
  if (!householdId) {
    return { ok: false, result: null, message: 'No household is selected, so budget alerts were not checked.' }
  }

  try {
    const { data, error } = await supabase.functions.invoke('budget-alerts', {
      body: { householdId },
    })
    if (error) {
      const detail = await readFunctionError(error)
      return { ok: false, result: null, message: notify('Budget alert check failed', detail) }
    }

    const result = (data || null) as BudgetAlertResult | null
    if (result?.error) {
      return { ok: false, result, message: notify('Budget alert check failed', result.error) }
    }
    if (result?.errors?.length) {
      return {
        ok: false,
        result,
        message: notify('Budget alert delivery failed', result.errors.join('; ')),
      }
    }
    return { ok: true, result, message: null }
  } catch (error) {
    return { ok: false, result: null, message: notify('Budget alert check failed', describeError(error)) }
  }
}
