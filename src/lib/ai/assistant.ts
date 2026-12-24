import { supabase } from '../supabase/client'

export type AiScanResult = {
  insights: Array<{
    title: string
    description: string
    insight_type: string
    severity: 'info' | 'warning' | 'critical'
    amount_impact: number
  }>
  flags: Array<{
    expense_id: string | null
    reason: string
    confidence_score: number
    suggested_action: string | null
    alternative_amount: number | null
  }>
  recs: Array<{
    title: string
    description: string
    recommendation_type: string
    potential_savings: number
  }>
  currency: string
}

export type ReceiptExtraction = {
  merchant: string | null
  amount: number | null
  date: string | null
  currency: string | null
  category: string | null
  notes: string | null
}

async function readInvokeError(error: { message?: string; context?: unknown }): Promise<string> {
  const ctx = error.context
  if (ctx && typeof ctx === 'object') {
    // supabase-js returns the raw Response as context for non-2xx
    const res = ctx as Response
    if (typeof res.clone === 'function') {
      try {
        const payload = await res.clone().json()
        if (payload && typeof payload.error === 'string' && payload.error) return payload.error
        if (payload && typeof payload.message === 'string' && payload.message) return payload.message
      } catch {
        try {
          const text = await res.clone().text()
          if (text) return text.slice(0, 300)
        } catch {
          /* ignore */
        }
      }
    }
    if ('error' in ctx && typeof (ctx as { error?: unknown }).error === 'string') {
      return String((ctx as { error: string }).error)
    }
  }
  return error.message || 'AI request failed'
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai-assistant', { body })
  if (error) {
    throw new Error(await readInvokeError(error as { message?: string; context?: unknown }))
  }
  if (!data || typeof data !== 'object') throw new Error('AI request returned no data')
  if ('error' in data && data.error) throw new Error(String(data.error))
  return data as T
}

export function requestAiScan(householdId: string) {
  return invoke<AiScanResult>({ action: 'scan', householdId })
}

export async function askAiCoach(householdId: string, question: string): Promise<string> {
  const result = await invoke<{ text: string }>({ action: 'chat', householdId, question })
  return String(result.text || '').trim()
}

export async function extractReceipt(file: File): Promise<ReceiptExtraction> {
  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '')
    reader.onerror = () => reject(new Error('Could not read the receipt image'))
    reader.readAsDataURL(file)
  })

  const result = await invoke<ReceiptExtraction>({
    action: 'ocr',
    mediaType: file.type,
    imageBase64,
  })

  return {
    merchant: result.merchant ? String(result.merchant) : null,
    amount: Number.isFinite(Number(result.amount)) && Number(result.amount) > 0 ? Number(result.amount) : null,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(result.date || '')) ? String(result.date) : null,
    currency: /^[A-Za-z]{3}$/.test(String(result.currency || '')) ? String(result.currency).toUpperCase() : null,
    category: result.category ? String(result.category) : null,
    notes: result.notes ? String(result.notes) : null,
  }
}
