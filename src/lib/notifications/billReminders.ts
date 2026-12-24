import { supabase } from '../supabase/client'

export type BillReminderResult = {
  billsChecked: number
  emailsSent: number
  errors?: string[]
}

export async function sendBillReminders(householdId?: string | null): Promise<BillReminderResult> {
  const { data, error } = await supabase.functions.invoke('bill-reminders', {
    body: householdId ? { householdId } : {},
  })
  if (error) {
    const details = typeof error.context === 'object' && error.context && 'error' in error.context
      ? String((error.context as { error?: unknown }).error || error.message)
      : error.message
    throw new Error(details || 'Could not send bill reminders')
  }
  if (!data || 'error' in data) {
    throw new Error(String((data as { error?: unknown })?.error || 'Could not send bill reminders'))
  }
  return data as BillReminderResult
}
