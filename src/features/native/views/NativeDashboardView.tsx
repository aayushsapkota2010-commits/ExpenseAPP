import { Link } from 'react-router-dom'
import { NatBadge, NatCard, NatEmptyState, NatSkeleton, NatSymbol } from '../components'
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
  linkedBankName?: string | null
  currency: string
  greeting: string
  todayLabel: string
  monthLabel: string
  displayName: string
  accountByTransaction: Map<string, any>
}

const sourceTagPattern = /^\[(Demo Bank|Paytm|Google Pay|GPay|PhonePe|BHIM|UPI)\]\s*/i

function expenseSourceLabel(expense: RecentExpense, accountByTransaction: Map<string, any>) {
  const raw = expense.description || 'No description'
  const tag = raw.match(sourceTagPattern)?.[1] || null
  const description = raw.replace(sourceTagPattern, '')
  const account = expense.source === 'demo_bank' && expense.bank_transaction_id
    ? accountByTransaction.get(expense.bank_transaction_id)
    : null
  const accountName = account?.bank_name && account.bank_name !== 'UPI Imports' ? account.bank_name : null
  const upiLabel = tag && !/demo bank/i.test(tag)
    ? (/upi/i.test(tag) ? tag : `${tag} UPI`)
    : null
  return { description, sourceLabel: accountName || upiLabel }
}

export default function NativeDashboardView({
  isLoading,
  stats,
  bankBalance,
  linkedBankName,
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
        <NatSkeleton className="h-7 w-56" />
        <NatSkeleton className="h-56 w-full" style={{ borderRadius: 16 }} />
        <div className="grid grid-cols-3 gap-3">
          <NatSkeleton className="h-24" />
          <NatSkeleton className="h-24" />
          <NatSkeleton className="h-24" />
        </div>
        <NatSkeleton className="h-28 w-full" />
        <NatSkeleton className="h-56 w-full" />
      </div>
    )
  }

  const recent = stats?.recent ?? []
  const topBudget = stats?.topBudget ?? null
  const utilizationPct = topBudget ? Math.max(0, Math.round(topBudget.utilization * 100)) : 0
  const onboardingComplete = Boolean(stats?.hasHousehold && stats?.hasBudget && (stats?.expense_count ?? 0) > 0)

  const burnPace = stats?.burnPace ?? 0
  const spikes = burnPace > 0
    ? recent.filter((expense) => Number((expense as any).amount_base ?? expense.amount) > burnPace * 3)
    : []
  const burnNote = spikes.length > 0
    ? ` ${formatNumber(spikes.length)} unusual spike${spikes.length > 1 ? 's' : ''} flagged on ${spikes[0].categories?.name || spikes[0].description || 'an expense'}.`
    : ' this month.'

  const sourceCount = new Set(
    recent.map((expense) => {
      const { sourceLabel } = expenseSourceLabel(expense, accountByTransaction)
      return sourceLabel || (expense.source === 'manual' ? 'Manual' : expense.source || 'Other')
    }),
  ).size

  const steps = [
    { done: Boolean(stats?.hasHousehold), label: 'Create Household', to: '/household' },
    { done: Boolean(stats?.hasBudget), label: 'Set 1st Budget', to: '/budgets' },
    { done: (stats?.expense_count ?? 0) > 0, label: 'Log 1st Expense', to: '/expenses/new' },
  ]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[28px] leading-[34px] tracking-[-0.5px] text-[var(--nat-text)] text-balance">
            {greeting}, {displayName}
          </h1>
          <p className="text-[14px] leading-[20px] text-[var(--nat-muted)] mt-1">
            Track your spending, linked bank balances, and monthly burn pace in one place.
          </p>
        </div>
        <span className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[var(--nat-muted)] shrink-0 pt-1">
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

      <section
        aria-label="Primary balance and burn rate"
        className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-5 flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">
              Bank balance across linked accounts
            </span>
            {linkedBankName && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nat-surface-soft)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--nat-primary)]" aria-hidden="true" />
                <span>{linkedBankName} synced</span>
              </span>
            )}
          </div>
          <p className="font-['Space_Grotesk',sans-serif] font-bold text-[36px] leading-[42px] tracking-[-0.75px] text-[var(--nat-text)] tabular-nums">
            {formatCurrency(bankBalance, currency)}
          </p>
          <p className="text-[14px] leading-[20px] text-[var(--nat-muted)]">
            Current burn pace is {formatCurrency(burnPace, currency)}/day with{burnNote}
          </p>
        </div>

        <div className="bg-[var(--nat-surface-soft)] rounded-[12px] p-4 flex flex-col gap-3">
          {topBudget ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">
                  {topBudget.name} budget utilization
                </span>
                <span
                  className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[var(--nat-on-warning-container)] tabular-nums"
                  title={utilizationPct > 100 ? `${utilizationPct - 100}% over budget` : undefined}
                >
                  {utilizationPct}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--nat-surface-alt)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-state-change"
                  style={{
                    width: `${Math.min(100, utilizationPct)}%`,
                    backgroundColor: utilizationPct >= 90 ? 'var(--nat-warning)' : 'var(--nat-primary)',
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] leading-[18px] text-[var(--nat-muted)] tabular-nums">
                  {formatCurrency(topBudget.spent, currency)} / {formatCurrency(topBudget.limit, currency)}
                </span>
                <Link
                  to="/ai-insights"
                  className="inline-flex items-center gap-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-primary)]"
                >
                  <span>View AI forecast</span>
                  <NatSymbol name="arrow_forward" size={15} />
                </Link>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">No budget set yet</span>
              <Link
                to="/budgets"
                className="inline-flex items-center gap-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-primary)]"
              >
                <span>Set budget</span>
                <NatSymbol name="arrow_forward" size={15} />
              </Link>
            </div>
          )}
        </div>
      </section>

      <section aria-label="Key spending metrics" className="grid grid-cols-3 gap-3">
        <article className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-3 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <h2 className="font-semibold text-[11px] leading-[14px] tracking-[0.2px] text-[var(--nat-muted)]">Total spent</h2>
            <span className="w-7 h-7 rounded-full bg-[var(--nat-surface-soft)] flex items-center justify-center text-[var(--nat-primary)] shrink-0">
              <NatSymbol name="payments" size={16} />
            </span>
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)] tabular-nums break-words">
              {formatCurrency(stats?.total_amount || 0, currency)}
            </p>
            <p className="text-[11px] leading-[14px] text-[var(--nat-muted)] mt-1">All time tracked</p>
          </div>
        </article>

        <article
          aria-label={`This month spending in ${monthLabel}`}
          className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-3 flex flex-col justify-between gap-2 min-w-0"
        >
          <div className="flex items-center justify-between gap-1">
            <h2 className="font-semibold text-[11px] leading-[14px] tracking-[0.2px] text-[var(--nat-muted)]">This month</h2>
            <span className="w-7 h-7 rounded-full bg-[var(--nat-surface-soft)] flex items-center justify-center text-[var(--nat-primary)] shrink-0">
              <NatSymbol name="calendar_today" size={16} />
            </span>
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)] tabular-nums break-words">
              {formatCurrency(stats?.monthly_amount || 0, currency)}
            </p>
            <p className="text-[11px] leading-[14px] text-[var(--nat-muted)] mt-1">
              {formatNumber(stats?.monthly_count || 0)} expenses in {monthLabel}
            </p>
          </div>
        </article>

        <article className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-3 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <h2 className="font-semibold text-[11px] leading-[14px] tracking-[0.2px] text-[var(--nat-muted)]">Transactions</h2>
            <span className="w-7 h-7 rounded-full bg-[var(--nat-warning-soft)] flex items-center justify-center text-[var(--nat-on-warning-container)] shrink-0">
              <NatSymbol name="monitoring" size={16} />
            </span>
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)] tabular-nums">
              {formatNumber(stats?.total_expenses || 0)}
            </p>
            <p className="text-[11px] leading-[14px] text-[var(--nat-muted)] mt-1">
              Tracked across {formatNumber(sourceCount)} source{sourceCount === 1 ? '' : 's'}
            </p>
          </div>
        </article>
      </section>

      <section aria-label="Quick actions" className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-4 flex flex-col gap-3">
        <div>
          <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Quick actions</h2>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Jump to common tasks</p>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <Link
            to="/expenses/new"
            className="bg-[var(--nat-surface-soft)] rounded-[12px] p-3 flex flex-col items-center text-center gap-2 hover:bg-[var(--nat-surface-alt)] transition-colors duration-state-change"
          >
            <span className="w-9 h-9 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] flex items-center justify-center">
              <NatSymbol name="add" size={18} />
            </span>
            <div>
              <p className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">Add expense</p>
              <p className="text-[11px] leading-[14px] text-[var(--nat-muted)] mt-0.5">Log manually or via AI</p>
            </div>
          </Link>
          <Link
            to="/budgets"
            className="bg-[var(--nat-surface-soft)] rounded-[12px] p-3 flex flex-col items-center text-center gap-2 hover:bg-[var(--nat-surface-alt)] transition-colors duration-state-change"
          >
            <span className="w-9 h-9 rounded-full bg-[var(--nat-warning-soft)] text-[var(--nat-on-warning-container)] flex items-center justify-center">
              <NatSymbol name="track_changes" size={18} />
            </span>
            <div>
              <p className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">Budgets</p>
              <p className="text-[11px] leading-[14px] text-[var(--nat-muted)] mt-0.5">
                {topBudget ? `${utilizationPct}% used` : 'Set a limit'}
              </p>
            </div>
          </Link>
          <Link
            to="/reports"
            className="bg-[var(--nat-surface-soft)] rounded-[12px] p-3 flex flex-col items-center text-center gap-2 hover:bg-[var(--nat-surface-alt)] transition-colors duration-state-change"
          >
            <span
              className="w-9 h-9 rounded-full text-[var(--nat-on-secondary-container)] flex items-center justify-center"
              style={{ backgroundColor: 'var(--nat-reports-tile)' }}
            >
              <NatSymbol name="bar_chart" size={18} />
            </span>
            <div>
              <p className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">Reports</p>
              <p className="text-[11px] leading-[14px] text-[var(--nat-muted)] mt-0.5">Spending trends</p>
            </div>
          </Link>
        </div>
      </section>

      <section
        aria-label="Recent expenses"
        className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">
              Recent expenses
            </h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">
              Latest {recent.length} transactions
            </p>
          </div>
          <Link
            to="/expenses"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3 py-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]"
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
          <ul className="divide-y divide-[var(--nat-border)]">
            {recent.map((expense) => {
              const { description, sourceLabel } = expenseSourceLabel(expense, accountByTransaction)
              return (
                <li key={expense.id}>
                  <Link
                    to={`/expenses/${expense.id}/edit`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)] truncate">
                        {description}
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">
                          {expense.categories?.name || 'Uncategorized'} · {formatDate(expense.expense_date)}
                        </span>
                        {sourceLabel && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-2 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">
                            {sourceLabel}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)] tabular-nums shrink-0">
                      {formatCurrency(Number((expense as any).amount_base ?? expense.amount), currency)}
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
