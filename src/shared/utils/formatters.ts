import { getCurrencySymbol } from '../../shared/constants/currencies'

export const formatNumber = (num: number): string => {
  return new Intl.NumberFormat('en-US').format(num)
}

export const formatCurrencyWithSymbol = (amount: number, code: string): string => {
  const symbol = getCurrencySymbol(code as any)
  return `${symbol}${amount.toFixed(2)}`
}

export const truncateText = (text: string, max: number): string => {
  if (text.length <= max) return text
  return `${text.slice(0, max)}...`
}

export const capitalize = (text: string): string => {
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()
}