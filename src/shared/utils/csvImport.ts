import { suggestCategory } from './aiExpenseParser'

export interface ImportedExpenseRow {
  expense_date: string
  description: string
  amount: number
  category_id: string | null
}

function splitCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

export function parseExpensesCsv(
  csvText: string,
  categories: Array<{ id: string; name: string }>
): ImportedExpenseRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return []

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase())
  const dateIdx = headers.findIndex((h) => h.includes('date'))
  const descIdx = headers.findIndex((h) => h.includes('desc') || h.includes('memo') || h.includes('merchant') || h.includes('name'))
  const amtIdx = headers.findIndex((h) => h.includes('amount') || h.includes('debit') || h.includes('total'))

  if (amtIdx === -1) return []

  const today = new Date().toISOString().split('T')[0]
  const rows: ImportedExpenseRow[] = []

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i])
    const rawAmt = (cols[amtIdx] || '').replace(/[^0-9.-]/g, '')
    const amount = Math.abs(Number(rawAmt))
    if (!amount || isNaN(amount)) continue

    const rawDate = dateIdx >= 0 ? cols[dateIdx] : ''
    const parsedDate = rawDate && !isNaN(Date.parse(rawDate))
      ? new Date(rawDate).toISOString().split('T')[0]
      : today

    const description = (descIdx >= 0 ? cols[descIdx] : '') || 'Imported expense'
    const cat = suggestCategory(description, categories)

    rows.push({
      expense_date: parsedDate,
      description,
      amount,
      category_id: cat.id,
    })
  }

  return rows
}
