import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../app/providers'
import { fetchMyPlan, fetchMyUsage, FREE_PLAN, type PlanInfo, type UsageInfo } from '../../lib/billing/plan'

const EMPTY_USAGE: UsageInfo = { households_owned: 0, expenses_this_month: 0, month_start: '' }

export function usePlan() {
  const { user } = useAuth()

  const planQuery = useQuery({
    queryKey: ['my-plan', user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: fetchMyPlan,
  })

  const usageQuery = useQuery({
    queryKey: ['my-usage', user?.id],
    enabled: !!user?.id,
    staleTime: 30_000,
    queryFn: fetchMyUsage,
  })

  const plan: PlanInfo = planQuery.data ?? FREE_PLAN
  const usage: UsageInfo = usageQuery.data ?? EMPTY_USAGE

  const atHouseholdLimit = !plan.is_pro && usage.households_owned >= plan.household_limit
  const atExpenseLimit = !plan.is_pro && usage.expenses_this_month >= plan.monthly_expense_limit

  return {
    plan,
    usage,
    isLoading: planQuery.isLoading || usageQuery.isLoading,
    atHouseholdLimit,
    atExpenseLimit,
    refetch: async () => {
      await Promise.all([planQuery.refetch(), usageQuery.refetch()])
    },
  }
}
