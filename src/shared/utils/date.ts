import { format, parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek, subMonths } from 'date-fns'

export const formatDate = (date: string | Date): string => {
  return format(new Date(date), 'MMM dd, yyyy')
}

export const formatDateShort = (date: string | Date): string => {
  return format(new Date(date), 'MMM dd')
}

export const formatDateTime = (date: string | Date): string => {
  return format(new Date(date), 'MMM dd, yyyy HH:mm')
}

export const getMonthRange = (year: number, month: number) => {
  return {
    start: startOfMonth(new Date(year, month, 1)),
    end: endOfMonth(new Date(year, month, 1)),
  }
}

export const getWeekRange = (date: Date) => {
  return {
    start: startOfWeek(date),
    end: endOfWeek(date),
  }
}

export const getLastMonths = (count: number) => {
  return Array.from({ length: count }, (_, i) => {
    const d = subMonths(new Date(), i)
    return { year: d.getFullYear(), month: d.getMonth(), label: format(d, 'MMM yyyy') }
  }).reverse()
}

export const isToday = (date: string | Date): boolean => {
  const d = new Date(date)
  const today = new Date()
  return d.toDateString() === today.toDateString()
}