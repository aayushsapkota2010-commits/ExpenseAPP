import { Link } from 'react-router-dom'
import { NatBadge, NatCard, NatEmptyState, NatProgress, NatSectionHead, NatSkeleton, NatSymbol } from '../components'
import { formatCurrency } from '../../../shared/utils/currency'
import { formatDate } from '../../../shared/utils/date'
import { formatNumber } from '../../../shared/utils/formatters'

type RecentExpense = {
  id: string
  description: string | null
  amount: number
  amount_base?: number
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

export interface NativeDashboardProps {
  isLoading: boolean
  stats?: {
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
  bankBalance: number
  currency: string
  greeting: string
  todayLabel: string
  monthLabel: string
  displayName: string
  accountByTransaction: Map<string, any>
}

export default function NativeDashboardView({
  isLoading,
  stats,
  bankBalance,
  currency,
  greeting,
  todayLabel,
  monthLabel,
  displayName,
  accountByTransaction,
}: NativeDashboardProps) {
  if (isLoading) {
    return (
      <div className="nat-stack">
        <NatSkeleton className="h-10 w-56" />
        <NatSkeleton className="h-44 w-full" style={{ borderRadius: 20 }} />
        <div className="nat-grid-2">
          <NatSkeleton className="h-24" />
          <NatSkeleton className="h-24" />
        </div>
        <NatSkeleton className="h-56 w-full" />
      </div>
    )
  }

  const recent = stats?.recent ?? []
  const topBudget = stats?.topBudget ?? null
  const utilizationPct = topBudget ? Math.max(0, Math.round(topBudget.utilization * 100)) : 0
  const onboardingComplete = Boolean(stats?.hasHousehold && stats?.hasBudget && (stats?.expense_count ?? 0) > 0)

  const steps = [
    { done: Boolean(stats?.hasHousehold), label: 'Create Household', to: '/household' },
    { done: Boolean(stats?.hasBudget), label: 'Set 1st Budget', to: '/budgets' },
    { done: (stats?.expense_count ?? 0) > 0, label: 'Log 1st Expense', to: '/expenses/new' },
  ]

  return (
    <div className="flex flex-col gap-4">
      {/* Greeting Header */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[#181C1A]">
            {greeting}, {displayName}
          </h1>
          <p className="text-[13px] leading-[18px] text-[#3F4944] mt-0.5">
            Spending, balances &amp; burn pace
          </p>
        </div>
        <span className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[#3F4944] shrink-0">
          {todayLabel}
        </span>
      </div>

      {!onboardingComplete && (
        <NatCard tone="soft">
          <div className="nat-row-between" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="nat-h3">Getting started</h2>
              <p className="nat-faint">Complete these to unlock AI insights</p>
            </div>
            <NatBadge>{steps.filter((s) => s.done).length}/3</NatBadge>
          </div>
          <div className="nat-stack" style={{ gap: 8 }}>
            {steps.map((step) => (
              <Link key={step.label} to={step.to} className="nat-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span style={{ color: step.done ? 'var(--nat-success)' : 'var(--nat-faint)', display: 'inline-flex' }}>
                  <NatSymbol name={step.done ? 'check_circle' : 'radio_button_unchecked'} size={20} />
                </span>
                <span className="nat-muted" style={{ flex: 1, textDecoration: step.done ? 'line-through' : 'none' }}>
                  {step.label}
                </span>
                <NatSymbol name="chevron_right" size={18} className="nat-faint" />
              </Link>
            ))}
          </div>
        </NatCard>
      )}

      {/* Hero Balance & Burn-Rate Card */}
      <section
        aria-label="Primary balance and burn rate"
        className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-4 flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#3F4944]">
            Linked bank balance
          </span>
          {bankBalance > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F4F0] border border-[rgba(190,201,194,0.4)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#181C1A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
              <span>Linked</span>
            </span>
          )}
        </div>
        <div>
          <p className="font-['Space_Grotesk',sans-serif] font-bold text-[36px] leading-[42px] tracking-[-0.75px] text-[#181C1A] tabular-nums">
            {formatCurrency(bankBalance, currency)}
          </p>
          <p className="text-[13px] leading-[18px] text-[#3F4944] mt-1">
            Burn pace {formatCurrency(stats?.burnPace ?? 0, currency)}/day this month
          </p>
        </div>

        {/* Budget Subcard */}
        <div className="bg-[#F1F4F0] rounded-[12px] p-3 flex flex-col gap-2">
          {topBudget ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#3F4944]">
                  {topBudget.name} budget
                </span>
                <span className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[#78350F] tabular-nums">
                  {utilizationPct <= 100 ? `${utilizationPct}%` : `${utilizationPct - 100}% over`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#E6E9E5] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, utilizationPct)}%`,
                    backgroundColor: utilizationPct >= 90 ? '#B45309' : '#0F766E',
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] leading-[18px] text-[#3F4944] tabular-nums">
                  {formatCurrency(topBudget.spent, currency)} / {formatCurrency(topBudget.limit, currency)}
                </span>
                <Link
                  to="/ai-insights"
                  className="inline-flex items-center gap-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#0F766E]"
                >
                  <span>AI forecast</span>
                  <NatSymbol name="arrow_forward" size={15} />
                </Link>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] leading-[18px] text-[#3F4944]">No budget set yet</span>
              <Link
                to="/budgets"
                className="inline-flex items-center gap-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#0F766E]"
              >
                <span>Set budget</span>
                <NatSymbol name="arrow_forward" size={15} />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 2-Column KPI Pair */}
      <section aria-label="Key spending metrics" className="grid grid-cols-2 gap-3">
        <article className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#3F4944]">
              Total spent
            </h2>
            <span className="w-7 h-7 rounded-full bg-[#F1F4F0] flex items-center justify-center text-[#0F766E]">
              <NatSymbol name="payments" size={16} />
            </span>
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[#181C1A] tabular-nums">
              {formatCurrency(stats?.total_amount || 0, currency)}
            </p>
            <p className="text-[13px] leading-[18px] text-[#3F4944] mt-0.5">All time</p>
          </div>
        </article>

        <article className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#3F4944]">
              This month
            </h2>
            <span className="w-7 h-7 rounded-full bg-[#F1F4F0] flex items-center justify-center text-[#0F766E]">
              <NatSymbol name="calendar_today" size={16} />
            </span>
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[#181C1A] tabular-nums">
              {formatCurrency(stats?.monthly_amount || 0, currency)}
            </p>
            <p className="text-[13px] leading-[18px] text-[#3F4944] mt-0.5">
              {formatNumber(stats?.monthly_count || 0)} in {monthLabel}
            </p>
          </div>
        </article>
      </section>

      {/* Quick Actions Horizontal Strip */}
      <section aria-label="Quick actions" className="flex flex-col gap-2.5">
        <h2 className="font-semibold text-[16px] leading-[22px] text-[#181C1A]">Quick actions</h2>
        <div className="grid grid-cols-3 gap-2.5">
          <Link
            to="/expenses/new"
            className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-3 flex flex-col items-center text-center gap-1.5 hover:bg-[#F1F4F0] transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-[#0F766E] text-white flex items-center justify-center">
              <NatSymbol name="add" size={18} />
            </span>
            <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#181C1A]">
              Add Expense
            </span>
          </Link>
          <Link
            to="/budgets"
            className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-3 flex flex-col items-center text-center gap-1.5 hover:bg-[#F1F4F0] transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-[#FEF3C7] text-[#78350F] flex items-center justify-center">
              <NatSymbol name="track_changes" size={18} />
            </span>
            <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#181C1A]">
              Budgets
            </span>
          </Link>
          <Link
            to="/reports"
            className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-3 flex flex-col items-center text-center gap-1.5 hover:bg-[#F1F4F0] transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-[#6CF8BB]/70 text-[#003824] flex items-center justify-center">
              <NatSymbol name="bar_chart" size={18} />
            </span>
            <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#181C1A]">
              Reports
            </span>
          </Link>
        </div>
      </section>

      {/* Recent Expenses Card List */}
      <section
        aria-label="Recent expenses"
        className="bg-white border border-[rgba(190,201,194,0.4)] rounded-[16px] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[#181C1A]">
              Recent expenses
            </h2>
            <p className="text-[13px] leading-[18px] text-[#3F4944]">
              Latest {recent.length} transactions
            </p>
          </div>
          <Link
            to="/expenses"
            className="inline-flex items-center gap-1 rounded-full bg-[#F1F4F0] border border-[rgba(190,201,194,0.4)] px-3 py-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#181C1A]"
          >
            <span>View all</span>
            <NatSymbol name="arrow_forward" size={14} />
          </Link>
        </div>

        {recent.length === 0 ? (
          <NatEmptyState
            icon="receipt_long"
            title="No expenses yet"
            description="Add your first expense to see it here."
            action={<Link to="/expenses/new" className="nat-btn" data-variant="primary">Add Expense</Link>}
          />
        ) : (
          <ul className="divide-y divide-[rgba(190,201,194,0.25)]">
            {recent.map((expense) => {
              const bankName =
                expense.source === 'demo_bank' && expense.bank_transaction_id
                  ? accountByTransaction.get(expense.bank_transaction_id)?.bank_name
                  : null
              return (
                <li key={expense.id}>
                  <Link
                    to={`/expenses/${expense.id}/edit`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[14px] leading-[20px] text-[#181C1A] truncate">
                        {(expense.description || 'No description').replace(/^\[Demo Bank\]\s*/i, '')}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[13px] leading-[18px] text-[#3F4944]">
                          {expense.categories?.name || 'Uncategorized'} · {formatDate(expense.expense_date)}
                        </span>
                        {bankName && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F4F0] border border-[rgba(190,201,194,0.4)] px-2 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[#181C1A]">
                            {bankName}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] text-[#181C1A] tabular-nums shrink-0">
                      {formatCurrency(Number((expense as any).amount_base ?? expense.amount))}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
