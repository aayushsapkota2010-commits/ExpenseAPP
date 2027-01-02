import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../app/providers'
import {
  fetchMyPlan,
  fetchMyUsage,
  fetchProPrice,
  FREE_PLAN,
  type PlanInfo,
  type ProPriceInfo,
  type UsageInfo,
} from '../../lib/billing/plan'

const EMPTY_USAGE: UsageInfo = { households_owned: 0, expenses_this_month: 0, month_start: '' }

export function usePlan() {
  const { user } = useAuth()
  const qc = useQueryClient()

  const planQuery = useQuery({
    queryKey: ['my-plan', user?.id],
    enabled: !!user?.id,
    staleTime: 30_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    queryFn: fetchMyPlan,
    retry: 2,
  })

  const usageQuery = useQuery({
    queryKey: ['my-usage', user?.id],
    enabled: !!user?.id,
    staleTime: 30_000,
    queryFn: fetchMyUsage,
  })

  const priceQuery = useQuery({
    queryKey: ['pro-price'],
    staleTime: 5 * 60_000,
    queryFn: fetchProPrice,
    retry: 1,
  })

  const plan: PlanInfo = planQuery.data ?? FREE_PLAN
  const usage: UsageInfo = usageQuery.data ?? EMPTY_USAGE

  const atHouseholdLimit = !plan.is_pro && usage.households_owned >= plan.household_limit
  const atExpenseLimit = !plan.is_pro && usage.expenses_this_month >= plan.monthly_expense_limit

  const refetch = useCallback(async () => {
    await Promise.all([
      qc.refetchQueries({ queryKey: ['my-plan', user?.id] }),
      qc.refetchQueries({ queryKey: ['my-usage', user?.id] }),
    ])
  }, [qc, user?.id])

  return {
    plan,
    usage,
    isLoading: planQuery.isLoading || usageQuery.isLoading,
    isPlanLoading: planQuery.isLoading,
    isPlanFetching: planQuery.isFetching,
    isPlanError: planQuery.isError,
    planError: planQuery.error,
    proPrice: (priceQuery.data ?? null) as ProPriceInfo | null,
    isProPriceLoading: priceQuery.isLoading,
    atHouseholdLimit,
    atExpenseLimit,
    refetch,
  }
}
