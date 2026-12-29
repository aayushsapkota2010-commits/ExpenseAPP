import { lazy, Suspense, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { AlertTriangle, CheckCircle2, Plus, Target, Trash2 } from 'lucide-react'
import { formatCurrency } from '../../shared/utils/currency'
import { toast } from 'sonner'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { checkBudgetAlerts } from '../../lib/notifications/budgetAlerts'
import { isNativeApp } from '../../lib/native/platform'

const NativeBudgetsView = lazy(() => import('../native/views/NativeBudgetsView'))

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const inputBase =
  'w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'
const labelBase = 'font-label text-label-md text-light-on-surface'

function currentPeriod() {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }
}

type NewBudgetForm = {
  category_id: string
  amount: string
  period_start: string
  period_end: string
}

export default function BudgetsPage() {
  const queryClient = useQueryClient()
  const { householdId, household, isLoading: householdLoading } = useHousehold()
  const [categories, setCategories] = useState<any[]>([])
  const [showForm, setShowForm] = useState(false)
  const [newBudget, setNewBudget] = useState<NewBudgetForm>(() => {
    const period = currentPeriod()
    return {
      category_id: '',
      amount: '',
      period_start: period.start,
      period_end: period.end,
    }
  })

  const { data: budgets = [], isLoading: budgetsLoading } = useQuery({
    queryKey: ['budgets', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data: b } = await supabase
        .from('budgets')
        .select('*, categories(name)')
        .eq('household_id', householdId!)
      return (b as any[]) || []
    },
  })

  const { data: expenses = [] } = useQuery({
    queryKey: ['budgets', 'expenses', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('expenses')
        .select('category_id, amount, expense_date')
        .eq('household_id', householdId!)
      return (data as any[]) || []
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('budgets').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      toast.success('Budget deleted')
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete budget'),
  })

  const isLoading = householdLoading || budgetsLoading
  const fallbackPeriod = currentPeriod()
  const currencyCode = household?.currency_code || 'USD'

  useEffect(() => {
    if (householdId) {
      supabase
        .from('categories')
        .select('id, name')
        .eq('household_id', householdId)
        .then(({ data }) => setCategories(data || []))
    }
  }, [householdId])

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      if (!householdId) throw new Error('No household')
      if (!data.category_id) throw new Error('Select a category')
      const amount = Number(data.amount)
      if (!amount || amount <= 0) throw new Error('Enter a valid budget amount')
      const fallback = currentPeriod()
      const period_start = data.period_start || fallback.start
      const period_end = data.period_end || fallback.end
      if (period_end < period_start) throw new Error('End date must be after start date')
      const { error } = await (supabase.from('budgets') as any).insert({
        household_id: householdId as string,
        category_id: data.category_id,
        amount,
        period_start,
        period_end,
      })
      if (error) throw error
      await checkBudgetAlerts(householdId)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      setShowForm(false)
      const period = currentPeriod()
      setNewBudget({
        category_id: '',
        amount: '',
        period_start: period.start,
        period_end: period.end,
      })
      toast.success('Budget created')
    },
    onError: (error: any) => toast.error(error.message || 'Failed to create budget'),
  })

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-36" /></div>}>
        <NativeBudgetsView
          isLoading={isLoading}
          householdId={householdId}
          currencyCode={currencyCode}
          fallbackPeriod={fallbackPeriod}
          categories={categories}
          budgets={budgets}
          expenses={expenses}
          showForm={showForm}
          setShowForm={setShowForm}
          newBudget={newBudget}
          setNewBudget={setNewBudget}
          onCreate={(data) => createMutation.mutate(data)}
          createPending={createMutation.isPending}
          onDelete={(id) => deleteMutation.mutate(id)}
          deletePending={deleteMutation.isPending}
        />
      </Suspense>
    )
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <div className="h-8 w-40 animate-pulse rounded-lg bg-light-surface-container-high" />
          <div className="h-4 w-64 animate-pulse rounded bg-light-surface-container-high" />
        </div>
        <div className="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
          ))}
        </div>
      </div>
    )
  }

  if (!householdId) {
    return (
      <div className="flex flex-col items-center justify-center gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-xl py-20 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
          <Target className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="font-headline text-headline-sm text-light-on-surface">No household yet</h2>
        <p className="max-w-sm font-body text-body-md text-light-on-surface-variant">
          Create a household first to set and track budgets.
        </p>
        <Link to="/household" className={pillPrimary}>
          Create household
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Budgets</h1>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant">Set and track spending limits</p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button type="button" onClick={() => setShowForm(!showForm)} className={showForm ? pillSecondary : pillPrimary}>
            <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
            {showForm ? 'Cancel' : 'Add budget'}
          </button>
          <Link to="/expenses/new" className={pillSecondary}>
            Add expense
          </Link>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createMutation.mutate(newBudget)
          }}
          className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-xl"
        >
          <h2 className="font-headline text-headline-sm text-light-on-surface">Create budget</h2>

          <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Category</span>
              <              select
                required
                value={newBudget.category_id}

                onChange={(e) => setNewBudget({ ...newBudget, category_id: e.target.value })}
                className={inputBase}
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Amount</span>
              <input
                required
                value={newBudget.amount}
                onChange={(e) => setNewBudget({ ...newBudget, amount: e.target.value })}
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                className={inputBase}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Start date</span>
              <input
                required
                value={newBudget.period_start}
                onChange={(e) => setNewBudget({ ...newBudget, period_start: e.target.value })}
                type="date"
                className={inputBase}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>End date</span>
              <input
                required
                min={newBudget.period_start}
                value={newBudget.period_end}
                onChange={(e) => setNewBudget({ ...newBudget, period_end: e.target.value })}
                type="date"
                className={inputBase}
              />
            </label>
          </div>

          <button type="submit" className={`${pillPrimary} w-full sm:w-auto sm:self-start`}>
            Create budget
          </button>
        </form>
      )}

      {budgets.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-xl py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
            <Target className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-sm text-light-on-surface">No budgets yet</h2>
            <p className="max-w-sm font-body text-body-md text-light-on-surface-variant">
              Add a budget per category to watch your spending against a limit.
            </p>
          </div>
          <button type="button" onClick={() => setShowForm(true)} className={pillPrimary}>
            <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
            Add budget
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2 lg:grid-cols-3">
          {budgets.map((budget: any) => {
            const periodStart = budget.period_start || fallbackPeriod.start
            const periodEnd = budget.period_end || fallbackPeriod.end
            const spent = expenses
              .filter(
                (e: any) =>
                  e.category_id === budget.category_id &&
                  e.expense_date >= periodStart &&
                  e.expense_date <= periodEnd
              )
              .reduce((sum: number, e: any) => sum + Number(e.amount), 0)
            const limit = Number(budget.amount) || 1
            const rawPct = (spent / limit) * 100
            const pct = Math.min(rawPct, 100)
            const remaining = limit - spent
            const isOver = spent > limit
            const isWarning = !isOver && rawPct >= 75
            const tone = isOver ? 'error' : isWarning ? 'warning' : 'ok'

            return (
              <div key={budget.id} className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h3 className="font-title text-title-md text-light-on-surface">{budget.categories?.name || 'Category'}</h3>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(budget.id)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-error-container hover:text-light-on-error-container"
                    aria-label="Delete budget"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <span className="font-body text-body-sm text-light-on-surface-variant">Spent</span>
                  <span className="font-headline text-title-md tabular-nums text-light-on-surface">
                    {formatCurrency(spent, currencyCode)}
                    <span className="font-body text-body-sm font-normal text-light-on-surface-variant">
                      {' '}/ {formatCurrency(limit, currencyCode)}
                    </span>
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-light-surface-container">
                  <div
                    className={`h-full rounded-full ${tone === 'error' ? 'bg-light-error' : tone === 'warning' ? 'bg-warning' : 'bg-light-primary'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-gutter-sm">
                  <span
                    className={`inline-flex items-center gap-1 font-label text-label-md ${
                      tone === 'error' ? 'text-light-error' : tone === 'warning' ? 'text-warning' : 'text-light-secondary'
                    }`}
                  >
                    {isOver ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Over by {formatCurrency(Math.abs(remaining), currencyCode)}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatCurrency(remaining, currencyCode)} left
                      </>
                    )}
                  </span>
                  <span className="font-code text-label-sm tabular-nums text-light-on-surface-variant">
                    {periodStart} to {periodEnd}
                    {(!budget.period_start || !budget.period_end) && ' (current month)'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
