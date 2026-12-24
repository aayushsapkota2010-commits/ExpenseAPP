import { useQuery } from '@tanstack/react-query'
import { fetchExchangeRate } from '../../lib/exchange/rates'

export function useExchangeRate(from?: string | null, to?: string | null) {
  const source = String(from || '').toUpperCase()
  const target = String(to || '').toUpperCase()

  return useQuery({
    queryKey: ['exchange-rate', source, target],
    enabled: Boolean(source && target && source !== target),
    staleTime: 1000 * 60 * 30,
    retry: 1,
    queryFn: () => fetchExchangeRate(source, target),
  })
}
