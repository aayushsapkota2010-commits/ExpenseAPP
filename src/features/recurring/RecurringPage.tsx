import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { LoaderCircle, Play, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { formatCurrency } from '../../shared/utils/currency'
import { toast } from 'sonner'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { checkBudgetAlerts } from '../../lib/notifications/budgetAlerts'

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const inputBase =
  'w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'
const labelBase = 'font-label text-label-md text-light-on-surface'

export default function RecurringPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { householdId, isLoading: householdLoading } = useHousehold()
  const [categories, setCategories] = useState<any[]>([])
  const [showForm, setShowForm] = useState(false)
  const [newRule, setNewRule] = useState({
    name: '',
    amount: '',
    currency_code: 'USD',
    category_id: '',
    frequency: 'monthly',
    start_date: '',
    end_date: '',
  })

  const { data: rules = [], isLoading: rulesLoading } = useQuery({
    queryKey: ['recurring', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data: r } = await supabase
        .from('recurring_rules')
        .select('*')
        .eq('household_id', householdId!)
        .eq('is_active', true)
      return (r as any[]) || []
    },
  })

  const computeNextDate = (dateStr: string, frequency: string) => {
    const d = new Date(dateStr || new Date().toISOString().split('T')[0])
    if (frequency === 'daily') d.setDate(d.getDate() + 1)
    else if (frequency === 'weekly') d.setDate(d.getDate() + 7)
    else if (frequency === 'yearly') d.setFullYear(d.getFullYear() + 1)
    else d.setMonth(d.getMonth() + 1)
    return d.toISOString().split('T')[0]
  }

  const logNowMutation = useMutation({
    mutationFn: async (rule: any) => {
      if (!householdId || !user) throw new Error('Not authenticated')
      const today = new Date().toISOString().split('T')[0]
      const { error: insertErr } = await (supabase.from('expenses') as any).insert({
        household_id: householdId,
        user_id: user.id,
        category_id: rule.category_id,
        amount: Number(rule.amount),
        currency_code: rule.currency_code || 'USD',
        amount_base: Number(rule.amount),
        exchange_rate: 1,
        description: `${rule.name} (Recurring)`,
        expense_date: today,
      })
      if (insertErr) throw insertErr

      const nextDate = computeNextDate(rule.next_run_date || today, rule.frequency)
      const { error: updateErr } = await (supabase.from('recurring_rules') as any)
        .update({ next_run_date: nextDate })
        .eq('id', rule.id)
      if (updateErr) throw updateErr
      await checkBudgetAlerts(householdId)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] })
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Recurring expense logged')
    },
    onError: (err: any) => toast.error(err.message || 'Failed to log recurring expense'),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_rules').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] })
      toast.success('Recurring rule deleted')
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete rule'),
  })

  const isLoading = householdLoading || rulesLoading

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
      const { error } = await (supabase.from('recurring_rules') as any).insert({
        household_id: householdId as string,
        user_id: (user as any)?.id,
        name: data.name,
        amount: Number(data.amount),
        currency_code: data.currency_code,
        category_id: data.category_id || null,
        frequency: data.frequency,
        start_date: data.start_date,
        end_date: data.end_date || null,
        next_run_date: data.start_date,
        is_active: true,
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] })
      setShowForm(false)
      setNewRule({ name: '', amount: '', currency_code: 'USD', category_id: '', frequency: 'monthly', start_date: '', end_date: '' })
      toast.success('Recurring rule created')
    },
    onError: (error: any) => toast.error(error.message || 'Failed to create recurring rule'),
  })

  if (isLoading) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-light-surface-container-high" />
          <div className="h-4 w-64 animate-pulse rounded bg-light-surface-container-high" />
        </div>
        <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2 lg:grid-cols-3">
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
          <RefreshCw className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="font-headline text-headline-sm text-light-on-surface">No household yet</h2>
        <p className="max-w-sm font-body text-body-md text-light-on-surface-variant">
          Create a household first to manage recurring expenses.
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
          <h1 className="font-headline text-headline-lg text-light-on-surface">Recurring expenses</h1>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant">Automated bills and subscriptions</p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button type="button" onClick={() => setShowForm(!showForm)} className={showForm ? pillSecondary : pillPrimary}>
            <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
            {showForm ? 'Cancel' : 'Add rule'}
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
            createMutation.mutate(newRule)
          }}
          className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-xl"
        >
          <h2 className="font-headline text-headline-sm text-light-on-surface">Create recurring rule</h2>

          <label className="flex flex-col gap-gutter-xs">
            <span className={labelBase}>Name</span>
            <input
              value={newRule.name}
              onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
              placeholder="Monthly rent"
              className={inputBase}
            />
          </label>

          <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Amount</span>
              <input
                value={newRule.amount}
                onChange={(e) => setNewRule({ ...newRule, amount: e.target.value })}
                type="number"
                inputMode="decimal"
                placeholder="0.00"
                className={inputBase}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Currency</span>
              <select
                value={newRule.currency_code}
                onChange={(e) => setNewRule({ ...newRule, currency_code: e.target.value })}
                className={inputBase}
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="CAD">CAD</option>
                <option value="AUD">AUD</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Category</span>
              <select
                value={newRule.category_id}
                onChange={(e) => setNewRule({ ...newRule, category_id: e.target.value })}
                className={inputBase}
              >
                <option value="">Optional</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Frequency</span>
              <select
                value={newRule.frequency}
                onChange={(e) => setNewRule({ ...newRule, frequency: e.target.value })}
                className={inputBase}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>Start date</span>
              <input
                value={newRule.start_date}
                onChange={(e) => setNewRule({ ...newRule, start_date: e.target.value })}
                type="date"
                className={inputBase}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className={labelBase}>End date (optional)</span>
              <input
                value={newRule.end_date}
                onChange={(e) => setNewRule({ ...newRule, end_date: e.target.value })}
                type="date"
                className={inputBase}
              />
            </label>
          </div>

          <button type="submit" className={`${pillPrimary} w-full sm:w-auto sm:self-start`}>
            Create rule
          </button>
        </form>
      )}

      {rules.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-xl py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
            <RefreshCw className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-sm text-light-on-surface">No recurring rules yet</h2>
            <p className="max-w-sm font-body text-body-md text-light-on-surface-variant">
              Add rent, subscriptions and bills so they can be logged in one tap.
            </p>
          </div>
          <button type="button" onClick={() => setShowForm(true)} className={pillPrimary}>
            <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
            Add rule
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2 lg:grid-cols-3">
          {rules.map((rule: any) => (
            <div key={rule.id} className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-on-surface">{rule.name}</h3>
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(rule.id)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-error-container hover:text-light-on-error-container"
                  aria-label="Delete rule"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-gutter-sm">
                <span className="font-headline text-title-md tabular-nums text-light-on-surface">
                  {formatCurrency(rule.amount, rule.currency_code)}
                </span>
                <span className="font-label text-label-md capitalize text-light-on-surface-variant">{rule.frequency}</span>
              </div>

              <div className="flex items-center justify-between gap-gutter-sm font-code text-label-sm text-light-on-surface-variant">
                <span>Started {rule.start_date}</span>
                <span>Next {rule.next_run_date}</span>
              </div>

              <button
                type="button"
                onClick={() => logNowMutation.mutate(rule)}
                disabled={logNowMutation.isPending}
                className={`${pillSecondary} w-full`}
              >
                {logNowMutation.isPending ? (
                  <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
                Log expense now
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
