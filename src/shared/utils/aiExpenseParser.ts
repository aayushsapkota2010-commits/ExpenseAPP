export interface ParsedExpense {
  amount: number | null
  currency_code: string
  description: string
  expense_date: string
  suggestedCategoryId: string | null
  suggestedCategoryName: string | null
  confidence: number
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'Food & Dining': [
    'food', 'coffee', 'starbucks', 'cafe', 'restaurant', 'dinner', 'lunch', 'breakfast',
    'pizza', 'burger', 'grocery', 'groceries', 'supermarket', 'fruit', 'meal', 'snack', 'eat',
  ],
  Transportation: [
    'uber', 'lyft', 'taxi', 'cab', 'bus', 'train', 'metro', 'flight', 'airport',
    'fuel', 'gas', 'petrol', 'parking', 'toll', 'trip', 'commute', 'car',
  ],
  Shopping: [
    'amazon', 'shopping', 'clothes', 'shoes', 'shirt', 'mall', 'store', 'walmart',
    'target', 'electronics', 'gift', 'order', 'buy', 'bought',
  ],
  'Bills & Utilities': [
    'bill', 'electricity', 'water', 'internet', 'wifi', 'phone', 'mobile', 'rent',
    'utility', 'utilities', 'gas bill', 'power', 'subscription', 'netflix', 'spotify',
  ],
  Entertainment: [
    'movie', 'cinema', 'game', 'concert', 'ticket', 'netflix', 'spotify', 'youtube',
    'party', 'bar', 'club', 'streaming', 'music',
  ],
  Healthcare: [
    'doctor', 'hospital', 'pharmacy', 'medicine', 'medical', 'dental', 'clinic',
    'health', 'gym', 'fitness', 'therapy',
  ],
}

export function suggestCategory(
  description: string,
  categories: Array<{ id: string; name: string }>
): { id: string | null; name: string | null; confidence: number } {
  const lower = description.toLowerCase().trim()
  if (!lower || categories.length === 0) {
    return { id: null, name: null, confidence: 0 }
  }

  for (const [catName, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const matched = keywords.some((kw) => lower.includes(kw))
    if (matched) {
      const found = categories.find(
        (c) => c.name.toLowerCase() === catName.toLowerCase() || c.name.toLowerCase().includes(catName.split(' ')[0].toLowerCase())
      )
      if (found) {
        return { id: found.id, name: found.name, confidence: 0.92 }
      }
    }
  }

  const other = categories.find((c) => c.name.toLowerCase() === 'other')
  return other
    ? { id: other.id, name: other.name, confidence: 0.5 }
    : { id: categories[0].id, name: categories[0].name, confidence: 0.4 }
}

export function parseNaturalLanguageExpense(
  input: string,
  categories: Array<{ id: string; name: string }>
): ParsedExpense {
  const trimmed = input.trim()
  let currency_code = 'USD'
  if (trimmed.includes('€') || /\beur\b/i.test(trimmed)) currency_code = 'EUR'
  else if (trimmed.includes('£') || /\bgbp\b/i.test(trimmed)) currency_code = 'GBP'
  else if (trimmed.includes('₹') || /\binr\b/i.test(trimmed)) currency_code = 'INR'

  const amountMatch = trimmed.match(/(?:[$€£₹]\s*)?(\d+(?:\.\d{1,2})?)/)
  const amount = amountMatch ? Number(amountMatch[1]) : null

  const now = new Date()
  let expense_date = now.toISOString().split('T')[0]
  if (/\byesterday\b/i.test(trimmed)) {
    const y = new Date(now)
    y.setDate(y.getDate() - 1)
    expense_date = y.toISOString().split('T')[0]
  }

  let description = trimmed
    .replace(/\b(spent|paid|bought|for|on|at|yesterday|today)\b/gi, ' ')
    .replace(/[$€£₹]\s*\d+(?:\.\d{1,2})?/g, ' ')
    .replace(/\b\d+(?:\.\d{1,2})?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!description) description = trimmed

  const cat = suggestCategory(trimmed, categories)

  return {
    amount,
    currency_code,
    description: description.charAt(0).toUpperCase() + description.slice(1),
    expense_date,
    suggestedCategoryId: cat.id,
    suggestedCategoryName: cat.name,
    confidence: cat.confidence,
  }
}
