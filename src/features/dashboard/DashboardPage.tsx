import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { useHousehold } from '../../shared/hooks/useHousehold'
import {
  BarChart3,
  AlertCircle,
  Plus,
  ArrowRight,
  Receipt,
  Wallet,
  CheckCircle2,
  Circle,
  ChevronRight,
} from 'lucide-react'
import { Button } from '../../shared/components/ui/button'
import { formatCurrency } from '../../shared/utils/currency'
import { formatDate, formatDateShort } from '../../shared/utils/date'
import { formatNumber } from '../../shared/utils/formatters'
import BankAccountLabel from '../../shared/components/BankAccountLabel'
import { demoBankProvider } from '../../lib/banking/demoBankProvider'
import { isNativeApp } from '../../lib/native/platform'

const NativeDashboardView = lazy(() => import('../native/views/NativeDashboardView'))

type RecentExpense = {
  id: string
  description: string | null
  amount: number
  currency_code?: string
  expense_date: string
  source?: string | null
  bank_transaction_id?: string | null
  categories?: { name?: string } | null
}

type BudgetUtilization = {
  name: string
  limit: number
  spent: number
  utilization: number
}

type DashboardStats = {
  total_expenses: number
  total_amount: number
  monthly_amount: number
  monthly_count: number
  expense_count: number
  burnPace: number
  topBudget: BudgetUtilization | null
  recent: RecentExpense[]
  hasHousehold: boolean
  hasBudget: boolean
}

const emptyStats: DashboardStats = {
  total_expenses: 0,
  total_amount: 0,
  monthly_amount: 0,
  monthly_count: 0,
  expense_count: 0,
  burnPace: 0,
  topBudget: null,
  recent: [],
  hasHousehold: false,
  hasBudget: false,
}

const bootTime = new Date()
const greeting =
  bootTime.getHours() < 12 ? 'Good morning' : bootTime.getHours() < 18 ? 'Good afternoon' : 'Good evening'
const todayLabel = formatDate(bootTime)
const monthLabel = bootTime.toLocaleString('en-US', { month: 'long' })

function localDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const quickActions = [
  {
    to: '/expenses/new',
    title: 'Add new expense',
    description: 'Log manually or via AI',
    icon: Plus,
    iconClass: 'bg-light-primary text-light-on-primary',
  },
  {
    to: '/budgets',
    title: 'Manage budgets',
    description: 'Set and track spending limits',
    icon: AlertCircle,
    iconClass: 'bg-warning-container text-on-warning-container',
  },
  {
    to: '/reports',
    title: 'View reports',
    description: '6-month spending trends',
    icon: BarChart3,
    iconClass: 'bg-light-secondary-container/70 text-light-on-secondary-container',
  },
]

function dominantCurrency(expenses: RecentExpense[]) {
  const counts: Record<string, number> = {}
  for (const e of expenses) {
    const c = (e.currency_code || '').toUpperCase()
    if (!c) continue
    counts[c] = (counts[c] || 0) + 1
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0]
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth()
  const { householdId, household, isLoading: householdLoading } = useHousehold()
  const userId = user?.id

  const { data: bankAccounts = [], isLoading: bankAccountsLoading } = useQuery({
    queryKey: ['bank-accounts', userId],
    enabled: !!userId,
    queryFn: () => demoBankProvider.listAccounts(userId!),
  })

  const { data: bankTransactions = [], isLoading: bankTransactionsLoading } = useQuery({
    queryKey: ['bank-transactions', userId],
    enabled: !!userId,
    queryFn: () => demoBankProvider.listTransactions(userId!),
  })

  const visibleBankAccounts = (bankAccounts as any[]).filter((account) => account.bank_name !== 'UPI Imports')
  const bankBalance = visibleBankAccounts.reduce((sum, account) => sum + Number(account.current_balance || 0), 0)
  const linkedBankName = visibleBankAccounts[0]?.bank_name || null

  const accountById = new Map((bankAccounts as any[]).map((account) => [account.id, account]))
  const accountByTransaction = new Map<string, any>()
  for (const txn of bankTransactions as any[]) {
    const account = accountById.get(txn.bank_account_id)
    if (account) accountByTransaction.set(txn.id, account)
  }

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard', 'stats', userId, householdId],
    enabled: !!userId && !!householdId,
    queryFn: async (): Promise<DashboardStats> => {
      if (!userId || !householdId) return emptyStats

      const now = new Date()
      const monthStart = localDateKey(new Date(now.getFullYear(), now.getMonth(), 1))
      const monthEnd = localDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0))

      const { data: budgets } = await supabase
        .from('budgets')
        .select('id, amount, period_start, period_end, category_id, categories(name)')
        .eq('household_id', householdId)

      const { data: expenses } = await supabase
        .from('expenses')
        .select('amount, expense_date, category_id')
        .eq('household_id', householdId)

      const { data: recent } = await supabase
        .from('expenses')
        .select('id, description, amount, amount_base, currency_code, expense_date, source, bank_transaction_id, categories(name)')
        .eq('household_id', householdId)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(5)

      const expenseRows = (expenses as Array<{ amount: number; expense_date: string; category_id?: string | null }>) || []
      const totalAmount = expenseRows.reduce((sum, e) => sum + Number(e.amount), 0)
      const monthlyRows = expenseRows.filter((e) => e.expense_date >= monthStart && e.expense_date <= monthEnd)
      const monthlyAmount = monthlyRows.reduce((sum, e) => sum + Number(e.amount), 0)
      const burnPace = monthlyAmount / Math.max(1, now.getDate())

      const budgetRows = (budgets as any[]) || []
      const topBudget =
        budgetRows
          .map((b) => {
            const limit = Number(b.amount) || 0
            const spent = expenseRows
              .filter((e) => e.category_id === b.category_id && e.expense_date >= b.period_start && e.expense_date <= b.period_end)
              .reduce((sum, e) => sum + Number(e.amount), 0)
            return {
              name: b.categories?.name || 'Overall',
              limit,
              spent,
              utilization: limit > 0 ? spent / limit : 0,
            }
          })
          .sort((a, b) => b.utilization - a.utilization)[0] || null

      return {
        total_expenses: expenseRows.length,
        total_amount: totalAmount,
        monthly_amount: monthlyAmount,
        monthly_count: monthlyRows.length,
        expense_count: expenseRows.length,
        burnPace,
        topBudget,
        recent: (recent as RecentExpense[]) || [],
        hasHousehold: true,
        hasBudget: budgetRows.length > 0,
      }
    },
  })

  const isLoading =
    authLoading ||
    householdLoading ||
    (!!userId &&
      !!householdId &&
      (statsLoading || bankAccountsLoading || bankTransactionsLoading))

  if (isNativeApp()) {
    const recentList = stats?.recent ?? []
    const rawName = (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') || user?.email?.split('@')[0] || 'there'
    const firstName = rawName.split(/[.\s]/)[0] || 'there'
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-44" /></div>}>
        <NativeDashboardView
          isLoading={isLoading}
          stats={stats}
          bankBalance={bankBalance}
          linkedBankName={linkedBankName}
          currency={household?.currency_code || dominantCurrency(recentList) || 'INR'}
          greeting={greeting}
          todayLabel={formatDateShort(bootTime)}
          monthLabel={monthLabel}
          displayName={firstName.charAt(0).toUpperCase() + firstName.slice(1)}
          accountByTransaction={accountByTransaction}
        />
      </Suspense>
    )
  }

  if (isLoading) return <DashboardSkeleton />

  const recent = stats?.recent ?? []
  const currency = household?.currency_code || dominantCurrency(recent) || 'INR'
  const onboardingComplete = Boolean(stats?.hasHousehold && stats?.hasBudget && (stats?.expense_count ?? 0) > 0)
  const topBudget = stats?.topBudget ?? null
  const utilizationPct = topBudget ? Math.max(0, Math.round(topBudget.utilization * 100)) : 0
  const fullName = typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : ''
  const rawName = fullName || user?.email?.split('@')[0] || 'there'
  const firstName = rawName.split(/[.\s]/)[0] || 'there'
  const displayName = firstName.charAt(0).toUpperCase() + firstName.slice(1)

  return (
    <div className="flex flex-col gap-gutter-lg">
      {!onboardingComplete && (
        <section className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">Getting Started</h2>
            <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant">
              Complete these 3 steps to unlock full AI insights
            </p>
          </div>
          <div className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-3">
            {[
              { done: Boolean(stats?.hasHousehold), label: 'Create Household', to: '/household' },
              { done: Boolean(stats?.hasBudget), label: 'Set 1st Budget', to: '/budgets' },
              { done: (stats?.expense_count ?? 0) > 0, label: 'Log 1st Expense', to: '/expenses/new' },
            ].map((step) => (
              <Link
                key={step.label}
                to={step.to}
                className="flex items-center gap-gutter-sm rounded-xl bg-light-surface-container-low p-gutter-md font-label text-label-md transition-colors duration-150 hover:bg-light-surface-container-high"
              >
                {step.done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-light-secondary" aria-hidden="true" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-light-outline" aria-hidden="true" />
                )}
                <span className={step.done ? 'text-light-on-surface-variant line-through' : 'text-light-on-surface'}>
                  {step.label}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Page title */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <h1 className="text-balance font-headline text-headline-lg text-light-on-surface">
            {greeting}, {displayName}
          </h1>
          <p className="mt-gutter-xs max-w-2xl text-pretty font-body text-body-md text-light-on-surface-variant">
            Track your spending, linked bank balances, and monthly burn pace in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <span className="font-code text-mono-md text-light-on-surface-variant">{todayLabel}</span>
          <Button asChild>
            <Link to="/expenses/new">
              <Plus className="h-4 w-4" />
              Add expense
            </Link>
          </Button>
        </div>
      </div>

      {/* Hero balance & burn-rate banner */}
      <section
        aria-label="Primary balance and burn rate"
        className="grid grid-cols-1 items-center gap-gutter-lg rounded-2xl bg-light-primary p-4 text-light-on-primary sm:p-gutter-xl lg:grid-cols-12"
      >
        <div className="flex flex-col gap-gutter-sm lg:col-span-7">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-primary-container">
              Bank balance across linked accounts
            </span>
            {bankBalance > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-light-primary-container px-2.5 py-0.5 font-label text-label-md text-light-on-primary-container">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                Linked accounts synced
              </span>
            )}
          </div>
          <p className="font-headline text-display-lg-mobile tabular-nums text-light-on-primary sm:text-display-lg">
            {formatCurrency(bankBalance, currency)}
          </p>
          <p className="max-w-prose text-pretty font-body text-body-md text-light-on-primary-container">
            Current burn pace is {formatCurrency(stats?.burnPace ?? 0, currency)}/day this month across your tracked expenses.
          </p>
        </div>

        <div className="flex flex-col gap-gutter-md rounded-xl bg-light-primary-container/80 p-gutter-lg lg:col-span-5">
          {topBudget ? (
            <>
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-primary-container">
                  {topBudget.name} budget utilization
                </span>
                <span className="font-code text-mono-md tabular-nums text-light-on-primary">{utilizationPct <= 100 ? `${utilizationPct}%` : `${utilizationPct - 100}% over`}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-light-primary">
                <div
                  className="h-full rounded-full bg-[#10B981]"
                  style={{ width: `${Math.min(100, utilizationPct)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm tabular-nums text-light-on-primary-container">
                  {formatCurrency(topBudget.spent, currency)} / {formatCurrency(topBudget.limit, currency)}
                </span>
                <Link
                  to="/ai-insights"
                  className="inline-flex items-center gap-1 font-label text-label-md text-light-on-primary hover:underline"
                >
                  View AI forecast
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <>
              <span className="font-label text-label-md text-light-on-primary-container">Budget tracking</span>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Set a budget to track utilization and get AI forecasts.
              </p>
              <Link
                to="/budgets"
                className="inline-flex items-center gap-1 font-label text-label-md text-light-on-primary hover:underline"
              >
                Set a budget
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </section>

      {/* KPI strip */}
      <section aria-label="Key spending metrics" className="grid grid-cols-2 items-stretch gap-3 md:grid-cols-3 md:gap-gutter-lg">
        <article className="col-span-2 flex h-full flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-4 sm:p-gutter-lg md:col-span-1 md:gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">Total spent</h2>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
              <Wallet className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
          </header>
          <div>
            <p className="font-headline text-2xl tabular-nums text-light-on-surface sm:text-display-md">
              {formatCurrency(stats?.total_amount || 0, currency)}
            </p>
            <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant">All time tracked</p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-4 sm:p-gutter-lg md:gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">This month</h2>
            <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary sm:flex">
              <BarChart3 className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
          </header>
          <div>
            <p className="font-headline text-xl tabular-nums text-light-on-surface min-[380px]:text-2xl sm:text-display-md">
              {formatCurrency(stats?.monthly_amount || 0, currency)}
            </p>
            <p className="mt-gutter-xs font-body text-xs text-light-on-surface-variant sm:text-body-sm">
              {formatNumber(stats?.monthly_count || 0)} in {monthLabel}
            </p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-4 sm:p-gutter-lg md:gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">Transactions</h2>
            <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-warning-container text-on-warning-container sm:flex">
              <AlertCircle className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
          </header>
          <div>
            <p className="font-headline text-xl tabular-nums text-light-on-surface min-[380px]:text-2xl sm:text-display-md">
              {formatNumber(stats?.total_expenses || 0)}
            </p>
            <p className="mt-gutter-xs font-body text-xs text-light-on-surface-variant sm:text-body-sm">Tracked expenses</p>
          </div>
        </article>
      </section>

      {/* Recent expenses + quick actions */}
      <section
        aria-label="Recent expenses and quick actions"
        className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12"
      >
        <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-4 sm:p-gutter-lg lg:col-span-8">
          <div className="flex items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Recent expenses</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Your latest transactions</p>
            </div>
            <Link
              to="/expenses"
              className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low px-3.5 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high"
            >
              View all
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl bg-light-surface-container-low/60 px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-lowest text-light-on-surface-variant">
                <Receipt className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="font-label text-label-lg text-light-on-surface">No expenses yet</p>
              <p className="mb-4 mt-1 font-body text-body-sm text-light-on-surface-variant">
                Add your first expense to see it here.
              </p>
              <Button size="sm" asChild>
                <Link to="/expenses/new">
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-light-outline-variant/25 lg:hidden">
                {recent.map((expense) => {
                  const bankName = expense.source === 'demo_bank' && expense.bank_transaction_id
                    ? accountByTransaction.get(expense.bank_transaction_id)?.bank_name
                    : null
                  return (
                    <Link
                      key={expense.id}
                      to={`/expenses/${expense.id}/edit`}
                      className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low font-label text-label-md text-light-primary">
                        {(expense.categories?.name || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-label text-label-lg text-light-on-surface">
                          {(expense.description || 'No description').replace(/^\[Demo Bank\]\s*/i, '')}
                        </p>
                        <p className="mt-0.5 truncate font-body text-xs text-light-on-surface-variant">
                          {formatDate(expense.expense_date)} · {expense.categories?.name || 'Uncategorized'}
                          {bankName ? ` · ${bankName}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 font-headline text-title-md tabular-nums text-light-on-surface">
                        {formatCurrency(Number((expense as any).amount_base ?? expense.amount))}
                      </span>
                    </Link>
                  )
                })}
              </div>

              <div className="hidden w-full overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                    <th scope="col" className="py-3 pr-gutter-md font-label text-label-md font-bold text-light-on-surface">
                      Date
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md font-bold text-light-on-surface">
                      Description
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md font-bold text-light-on-surface">
                      Category
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md font-bold text-light-on-surface">
                      Paid from
                    </th>
                    <th scope="col" className="py-3 pl-gutter-md text-right font-label text-label-md font-bold text-light-on-surface">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/25">
                  {recent.map((expense) => (
                    <tr
                      key={expense.id}
                      className="transition-colors duration-150 hover:bg-light-surface-container-low/60"
                    >
                      <td className="whitespace-nowrap py-3.5 pr-gutter-md font-body text-body-md tabular-nums text-light-on-surface-variant">
                        {formatDate(expense.expense_date)}
                      </td>
                      <td className="px-gutter-md py-3.5 text-light-on-surface">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="font-label text-label-lg">{(expense.description || 'No description').replace(/^\[Demo Bank\]\s*/i, '')}</span>
                          {(() => {
                            const bankName = expense.source === 'demo_bank' && expense.bank_transaction_id ? accountByTransaction.get(expense.bank_transaction_id)?.bank_name : null
                            return bankName ? (
                              <span
                                role="status"
                                className="inline-flex items-center gap-1.5 rounded-full bg-light-secondary-container/60 px-2.5 py-0.5 font-label text-label-md text-light-on-secondary-container"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-light-secondary" aria-hidden="true" />
                                {bankName}
                              </span>
                            ) : null
                          })()}
                        </div>
                      </td>
                      <td className="px-gutter-md py-3.5 font-body text-body-md text-light-on-surface-variant">
                        {expense.categories?.name || 'Uncategorized'}
                      </td>
                      <td className="px-gutter-md py-3.5">
                        <BankAccountLabel
                          account={expense.bank_transaction_id ? accountByTransaction.get(expense.bank_transaction_id) ?? null : null}
                          linked={Boolean(expense.bank_transaction_id) || expense.source === 'demo_bank'}
                        />
                      </td>
                      <td className="whitespace-nowrap py-3.5 pl-gutter-md text-right font-headline text-title-md tabular-nums text-light-on-surface">
                        {formatCurrency(Number((expense as any).amount_base ?? expense.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-4 sm:p-gutter-lg lg:col-span-4">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Quick actions</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">Jump to common tasks</p>
          </div>
          <div className="flex flex-col gap-gutter-sm">
            {quickActions.map(({ to, title, description, icon: Icon, iconClass }) => (
              <Link
                key={to}
                to={to}
                className="flex items-center justify-between gap-gutter-md rounded-xl bg-light-surface-container-low p-gutter-md transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <div className="flex items-center gap-gutter-md">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full ${iconClass}`}>
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface">{title}</h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{description}</p>
                  </div>
                </div>
                <ChevronRight className="h-[18px] w-[18px] text-light-on-surface-variant" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-sm">
          <div className="h-8 w-56 animate-pulse rounded-xl bg-light-surface-container-high" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-light-surface-container-high" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-full bg-light-surface-container-high" />
      </div>
      <div className="h-48 animate-pulse rounded-2xl bg-light-surface-container-high" />
      <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-2xl bg-light-surface-container-lowest lg:col-span-8" />
        <div className="h-80 animate-pulse rounded-2xl bg-light-surface-container-lowest lg:col-span-4" />
      </div>
    </div>
  )
}
