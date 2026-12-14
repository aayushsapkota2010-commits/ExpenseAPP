import { CURRENCIES, getCurrencySymbol } from '../../shared/constants/currencies'

export const formatCurrency = (
  amount: number,
  code: string = 'USD'
): string => {
  const currency = CURRENCIES.find((c) => c.code === code)
  const symbol = currency ? currency.symbol : code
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