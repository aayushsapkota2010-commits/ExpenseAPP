const supportedCurrencies = new Set(
  typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('currency')
    : []
)

let displayCurrency: string | null = null

function normalizeCurrencyCode(code?: string | null): string | null {
  const value = String(code || '').trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(value)) return null
  if (supportedCurrencies.size > 0 && !supportedCurrencies.has(value)) return null
  return value
}

export function setDisplayCurrency(code?: string | null) {
  displayCurrency = normalizeCurrencyCode(code)
}

export function getDisplayCurrency(): string {
  return displayCurrency || 'USD'
}

export const formatCurrency = (
  amount: number,
  fallbackCode?: string
): string => {
  const code = displayCurrency || normalizeCurrencyCode(fallbackCode) || 'USD'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: code,
  }).format(amount)
}

export const formatAmount = (amount: number): string => {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

export const convertCurrency = (
  amount: number,
  from: string,
  to: string,
  rate: number
): number => {
  if (from === to) return amount
  return amount * rate
}
