import { useState } from 'react'
import { Link } from 'react-router-dom'
import { NatSkeleton, NatSymbol } from '../components'
import { NativeBottomSheet } from '../NativeBottomSheet'
import { formatCurrency } from '../../../shared/utils/currency'

export interface NativeBudgetsProps {
  isLoading: boolean
  householdId: string | null
  currencyCode: string
  fallbackPeriod: { start: string; end: string }
  categories: Array<{ id: string; name: string }>
  budgets: any[]
  expenses: any[]
  showForm: boolean
  setShowForm: (open: boolean) => void
  newBudget: { category_id: string; amount: string; period_start: string; period_end: string }
  setNewBudget: (value: NativeBudgetsProps['newBudget']) => void
  onCreate: (data: NativeBudgetsProps['newBudget']) => void
  createPending: boolean
  onDelete: (id: string) => void
  deletePending: boolean
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatShortDate(iso: string) {
  const [, month, day] = iso.split('-').map(Number)
  if (!month || !day || month < 1 || month > 12) return iso
  return `${SHORT_MONTHS[month - 1]} ${day}`
}

const labelMd = "font-['Geist',sans-serif] font-semibold text-[12px] leading-[16px] tracking-[0.2px]"
const bodySm = "font-['Geist',sans-serif] font-normal text-[13px] leading-[18px]"
const headlineMd = "font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px]"
const inputClass =
  "w-full rounded-[12px] border border-[#BEC9C2]/40 bg-[#F1F4F0] px-3.5 py-2.5 font-['Geist',sans-serif] text-[14px] leading-[20px] text-[#181C1A] placeholder:text-[#3F4944]/60 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"

export default function NativeBudgetsView(props: NativeBudgetsProps) {
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)

  if (props.isLoading) {
    return (
      <div className="flex flex-col gap-4 font-['Geist',sans-serif]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-2">
            <NatSkeleton className="h-7 w-24 rounded-lg" />
            <NatSkeleton className="h-4 w-36 rounded" />
          </div>
          <NatSkeleton className="h-9 w-28 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NatSkeleton className="h-28 rounded-[16px]" />
          <NatSkeleton className="h-28 rounded-[16px]" />
        </div>
        <NatSkeleton className="h-44 rounded-[16px]" />
        <NatSkeleton className="h-44 rounded-[16px]" />
      </div>
    )
  }

  if (!props.householdId) {
    return (
      <div className="flex flex-col gap-4 font-['Geist',sans-serif]">
        <div className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-6 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#F1F4F0] text-[#3F4944] flex items-center justify-center">
            <NatSymbol name="group_add" size={24} />
          </div>
          <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[#181C1A]">
            No household yet
          </h2>
          <p className={`${bodySm} text-[#3F4944]`}>Create a household first to set and track budgets.</p>
          <Link
            to="/household"
            className={`${labelMd} inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] text-white px-4 py-2.5`}
          >
            Create household
          </Link>
        </div>
      </div>
    )
  }

  const computed = props.budgets.map((budget: any) => {
    const periodStart = budget.period_start || props.fallbackPeriod.start
    const periodEnd = budget.period_end || props.fallbackPeriod.end
    const spent = props.expenses
      .filter((e: any) => e.category_id === budget.category_id && e.expense_date >= periodStart && e.expense_date <= periodEnd)
      .reduce((sum: number, e: any) => sum + Number(e.amount), 0)
    const limit = Number(budget.amount) || 0
    const rawPct = limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0
    const remaining = limit - spent
    const isOver = spent > limit
    const isReached = !isOver && rawPct >= 100
    const isWarning = !isOver && !isReached && rawPct >= 75
    return {
      budget,
      categoryName: budget.categories?.name || 'Category',
      periodStart,
      periodEnd,
      spent,
      limit,
      rawPct,
      remaining,
      isOver,
      isReached,
      isWarning,
    }
  })

  const totalLimit = computed.reduce((sum, item) => sum + item.limit, 0)
  const totalSpent = computed.reduce((sum, item) => sum + item.spent, 0)
  const limitHits = computed.filter((item) => item.rawPct >= 100)
  const nearLimits = computed.filter((item) => item.isWarning)
  const firstHit = limitHits[0]
  const firstNear = nearLimits[0]
  const activeLabel = `${computed.length} active household limit${computed.length === 1 ? '' : 's'}`

  return (
    <div className="flex flex-col gap-4 font-['Geist',sans-serif]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className={`${headlineMd} text-[#181C1A]`}>Budgets</h1>
          <p className={`${bodySm} text-[#3F4944]`}>{activeLabel}</p>
        </div>
        <button
          type="button"
          onClick={() => props.setShowForm(true)}
          className={`${labelMd} inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] text-white px-3.5 py-2 hover:bg-[#115E59] transition-colors duration-state-change shrink-0`}
        >
          <NatSymbol name="add" size={16} />
          <span>Add budget</span>
        </button>
      </div>

      <section aria-label="Budget summary" className="grid grid-cols-2 gap-3">
        <article className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-3.5 flex flex-col gap-1 min-w-0">
          <span className={`${labelMd} text-[#3F4944]`}>Total budgeted</span>
          <p className={`${headlineMd} text-[#181C1A] tabular-nums`}>
            {formatCurrency(totalLimit, props.currencyCode)}
          </p>
          <span className={`${bodySm} text-[#3F4944]`}>
            {formatCurrency(totalLimit - totalSpent, props.currencyCode)} remaining
          </span>
        </article>

        {firstHit ? (
          <article className="bg-[#FFDAD6]/55 border border-[#BA1A1A]/30 rounded-[16px] p-3.5 flex flex-col gap-1 min-w-0">
            <span className={`${labelMd} text-[#93000A]`}>Alerts</span>
            <p className={`${headlineMd} text-[#93000A] tabular-nums`}>
              {limitHits.length} limit{limitHits.length === 1 ? '' : 's'} hit
            </p>
            <span className={`${bodySm} text-[#93000A]`}>
              {firstHit.categoryName} at {Math.round(firstHit.rawPct)}%
              {limitHits.length > 1 ? ` +${limitHits.length - 1} more` : ''}
            </span>
          </article>
        ) : firstNear ? (
          <article className="bg-[#FEF3C7]/70 border border-[#B45309]/30 rounded-[16px] p-3.5 flex flex-col gap-1 min-w-0">
            <span className={`${labelMd} text-[#78350F]`}>Alerts</span>
            <p className={`${headlineMd} text-[#78350F] tabular-nums`}>
              {nearLimits.length} near limit{nearLimits.length === 1 ? '' : 's'}
            </p>
            <span className={`${bodySm} text-[#78350F]`}>
              {firstNear.categoryName} at {Math.round(firstNear.rawPct)}%
            </span>
          </article>
        ) : (
          <article className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-3.5 flex flex-col gap-1 min-w-0">
            <span className={`${labelMd} text-[#3F4944]`}>Alerts</span>
            <p className={`${headlineMd} text-[#181C1A] tabular-nums`}>0 limits hit</p>
            <span className={`${bodySm} text-[#3F4944]`}>All budgets on track</span>
          </article>
        )}
      </section>

      {computed.length === 0 ? (
        <section aria-label="Active budgets">
          <div className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#F1F4F0] text-[#3F4944] flex items-center justify-center">
              <NatSymbol name="track_changes" size={24} />
            </div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[#181C1A]">
              No budgets yet
            </h2>
            <p className={`${bodySm} text-[#3F4944]`}>
              Add a budget per category to watch your spending against a limit.
            </p>
            <button
              type="button"
              onClick={() => props.setShowForm(true)}
              className={`${labelMd} inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] text-white px-4 py-2.5 hover:bg-[#115E59] transition-colors duration-state-change`}
            >
              <NatSymbol name="add" size={16} />
              <span>Add budget</span>
            </button>
          </div>
        </section>
      ) : (
        <section aria-label="Active budgets" className="flex flex-col gap-3">
          {computed.map((item) => {
            const barColor = item.isOver
              ? 'bg-[#BA1A1A]'
              : item.isReached || item.isWarning
                ? 'bg-[#B45309]'
                : 'bg-[#0F766E]'
            const borderClass = item.isOver
              ? 'border-[#BA1A1A]/50'
              : item.isReached || item.isWarning
                ? 'border-[#B45309]/50'
                : 'border-[#BEC9C2]/40'
            const barWidth = `${Math.min(Math.max(item.rawPct, 0), 100)}%`
            const pctText = `${Math.round(item.rawPct)}%`

            return (
              <article
                key={item.budget.id}
                className={`bg-white border ${borderClass} rounded-[16px] p-4 flex flex-col gap-3`}
              >
                <header className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="font-['Geist',sans-serif] font-semibold text-[16px] leading-[22px] text-[#181C1A] truncate">
                      {item.categoryName}
                    </h2>
                    {item.isOver ? (
                      <span
                        role="status"
                        className={`${labelMd} inline-flex items-center gap-1 rounded-full bg-[#FFDAD6] text-[#93000A] px-2.5 py-0.5 whitespace-nowrap shrink-0`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#BA1A1A]" aria-hidden="true" />
                        <span>Over budget</span>
                      </span>
                    ) : item.isReached ? (
                      <span
                        role="status"
                        className={`${labelMd} inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] text-[#78350F] px-2.5 py-0.5 whitespace-nowrap shrink-0`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" aria-hidden="true" />
                        <span>Limit reached</span>
                      </span>
                    ) : item.isWarning ? (
                      <span
                        role="status"
                        className={`${labelMd} inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] text-[#78350F] px-2.5 py-0.5 whitespace-nowrap shrink-0`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" aria-hidden="true" />
                        <span>Near limit</span>
                      </span>
                    ) : (
                      <span
                        className={`${labelMd} inline-flex items-center gap-1 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 px-2.5 py-0.5 text-[#3F4944] whitespace-nowrap shrink-0`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
                        <span>On track</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${item.categoryName} budget`}
                    onClick={() => setDeleteTarget(item)}
                    className="w-8 h-8 rounded-full text-[#3F4944] hover:bg-[#FFDAD6] hover:text-[#93000A] flex items-center justify-center shrink-0 transition-colors duration-state-change"
                  >
                    <NatSymbol name="delete" size={18} />
                  </button>
                </header>

                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`${bodySm} text-[#3F4944]`}>Spent</span>
                    <span className="font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] text-[#181C1A] tabular-nums">
                      {formatCurrency(item.spent, props.currencyCode)}{' '}
                      <span className={`${bodySm} text-[#3F4944]`}>
                        / {formatCurrency(item.limit, props.currencyCode)}
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#F1F4F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor} transition-[width] duration-300`}
                      style={{ width: barWidth }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#BEC9C2]/25">
                    {item.isOver ? (
                      <span className={`${labelMd} text-[#BA1A1A] tabular-nums`}>
                        Over by {formatCurrency(Math.abs(item.remaining), props.currencyCode)} ({pctText})
                      </span>
                    ) : item.isReached || item.isWarning ? (
                      <span className={`${labelMd} text-[#78350F] tabular-nums`}>
                        {formatCurrency(item.remaining, props.currencyCode)} left ({pctText})
                      </span>
                    ) : (
                      <span className={`${labelMd} text-[#181C1A] tabular-nums`}>
                        {formatCurrency(item.remaining, props.currencyCode)} left{' '}
                        <span className="text-[#3F4944]">({pctText})</span>
                      </span>
                    )}
                    <span className={`${bodySm} tabular-nums text-[#3F4944] whitespace-nowrap shrink-0`}>
                      {formatShortDate(item.periodStart)} → {formatShortDate(item.periodEnd)}
                    </span>
                  </div>
                </div>
              </article>
            )
          })}
        </section>
      )}

      <NativeBottomSheet
        open={props.showForm}
        onOpenChange={props.setShowForm}
        title="Create budget"
        description="Set a spending limit for a category"
        footer={
          <>
            <button type="button" className="nat-btn" data-variant="secondary" onClick={() => props.setShowForm(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="native-budget-form"
              className="nat-btn"
              data-variant="primary"
              disabled={props.createPending}
            >
              {props.createPending ? 'Creating...' : 'Create budget'}
            </button>
          </>
        }
      >
        <form
          id="native-budget-form"
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            props.onCreate(props.newBudget)
          }}
        >
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Category</span>
            <select
              required
              className={inputClass}
              value={props.newBudget.category_id}
            style={{ fontFamily: "'Geist', sans-serif" }}
            onChange={(e) => props.setNewBudget({ ...props.newBudget, category_id: e.target.value })}
          >
              <option value="">Select category</option>
              {props.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Amount</span>
            <input
              required
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0.00"
              className={inputClass}
              style={{ fontFamily: "'Geist', sans-serif" }}
              value={props.newBudget.amount}
              onChange={(e) => props.setNewBudget({ ...props.newBudget, amount: e.target.value })}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Start date</span>
              <input
                required
                type="date"
                className={inputClass}
                style={{ fontFamily: "'Geist', sans-serif" }}
                value={props.newBudget.period_start}
                onChange={(e) => props.setNewBudget({ ...props.newBudget, period_start: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>End date</span>
              <input
                required
                type="date"
                min={props.newBudget.period_start}
                className={inputClass}
                style={{ fontFamily: "'Geist', sans-serif" }}
                value={props.newBudget.period_end}
                onChange={(e) => props.setNewBudget({ ...props.newBudget, period_end: e.target.value })}
              />
            </label>
          </div>
        </form>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete budget?"
        description={deleteTarget?.categoryName || deleteTarget?.budget?.categories?.name || 'Category'}
        footer={
          <>
            <button type="button" className="nat-btn" data-variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="nat-btn"
              data-variant="danger"
              disabled={props.deletePending}
              onClick={() => {
                if (deleteTarget) props.onDelete(deleteTarget.budget.id)
                setDeleteTarget(null)
              }}
            >
              {props.deletePending ? 'Deleting...' : 'Delete'}
            </button>
          </>
        }
      >
        <p className={`${bodySm} text-[#3F4944]`}>
          This removes the spending limit for this category. Your expenses are not affected.
        </p>
      </NativeBottomSheet>
    </div>
  )
}
