import { useState } from 'react'
import { Link } from 'react-router-dom'
import { NatBadge, NatCard, NatEmptyState, NatField, NatProgress, NatSectionHead, NatSkeleton, NatSymbol } from '../components'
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

export default function NativeBudgetsView(props: NativeBudgetsProps) {
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)

  if (props.isLoading) {
    return (
      <div className="nat-stack">
        <NatSkeleton className="h-36 w-full" />
        <NatSkeleton className="h-40 w-full" />
        <NatSkeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!props.householdId) {
    return (
      <NatEmptyState
        icon="group_add"
        title="No household yet"
        description="Create a household first to set and track budgets."
        action={<Link to="/household" className="nat-btn" data-variant="primary">Create household</Link>}
      />
    )
  }

  const computed = props.budgets.map((budget: any) => {
    const periodStart = budget.period_start || props.fallbackPeriod.start
    const periodEnd = budget.period_end || props.fallbackPeriod.end
    const spent = props.expenses
      .filter((e: any) => e.category_id === budget.category_id && e.expense_date >= periodStart && e.expense_date <= periodEnd)
      .reduce((sum: number, e: any) => sum + Number(e.amount), 0)
    const limit = Number(budget.amount) || 1
    const rawPct = (spent / limit) * 100
    const remaining = limit - spent
    const isOver = spent > limit
    const isWarning = !isOver && rawPct >= 75
    return {
      budget,
      periodStart,
      periodEnd,
      spent,
      limit,
      pct: rawPct,
      remaining,
      tone: (isOver ? 'danger' : isWarning ? 'warning' : 'ok') as 'danger' | 'warning' | 'ok',
    }
  })

  const totalLimit = computed.reduce((sum, item) => sum + item.limit, 0)
  const totalSpent = computed.reduce((sum, item) => sum + item.spent, 0)
  const overallPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0

  return (
    <div className="nat-stack">
      <NatCard tone="hero">
        <div className="nat-row-between">
          <span className="nat-eyebrow">Total budget</span>
          <NatBadge tone="hero" dot>{props.budgets.length} active</NatBadge>
        </div>
        <div className="nat-amount" style={{ fontSize: 34, marginTop: 8 }}>
          {formatCurrency(totalLimit, props.currencyCode)}
        </div>
        <p className="nat-muted" style={{ color: 'rgba(255,255,255,0.78)', marginTop: 4 }}>
          {formatCurrency(totalSpent, props.currencyCode)} spent · {formatCurrency(Math.max(0, totalLimit - totalSpent), props.currencyCode)} left
        </p>
        <div style={{ marginTop: 14 }}>
          <NatProgress pct={overallPct} tone="hero" />
        </div>
      </NatCard>

      <NatSectionHead
        title="Categories"
        action={<button type="button" className="nat-section-link" onClick={() => props.setShowForm(true)}>Add budget</button>}
      />

      {computed.length === 0 ? (
        <NatEmptyState
          icon="track_changes"
          title="No budgets yet"
          description="Add a budget per category to watch your spending against a limit."
          action={<button type="button" className="nat-btn" data-variant="primary" onClick={() => props.setShowForm(true)}>Add budget</button>}
        />
      ) : (
        <div className="nat-stack" style={{ gap: 12 }}>
          {computed.map((item) => (
            <NatCard key={item.budget.id} className="nat-stack" style={{ gap: 12 }}>
              <div className="nat-row-between">
                <div className="nat-row" style={{ gap: 10 }}>
                  <span className="nat-action-icon" style={{ width: 36, height: 36 }}>
                    <NatSymbol name="track_changes" size={19} />
                  </span>
                  <div>
                    <h3 className="nat-h3">{item.budget.categories?.name || 'Category'}</h3>
                    <span className="nat-faint">{item.periodStart} → {item.periodEnd}</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Delete budget"
                  className="nat-icon-btn"
                  style={{ width: 38, height: 38, boxShadow: 'none' }}
                  onClick={() => setDeleteTarget(item)}
                >
                  <NatSymbol name="delete_outline" size={18} />
                </button>
              </div>

              <div className="nat-row-between" style={{ alignItems: 'flex-end' }}>
                <span className="nat-amount" style={{ fontSize: 22 }}>
                  {formatCurrency(item.spent, props.currencyCode)}
                </span>
                <span className="nat-muted">/ {formatCurrency(item.limit, props.currencyCode)}</span>
              </div>
              <NatProgress pct={item.pct} tone={item.tone === 'ok' ? undefined : item.tone} />
              <div className="nat-row-between">
                {item.tone === 'danger' ? (
                  <NatBadge tone="danger"><NatSymbol name="warning" size={14} /> Over by {formatCurrency(Math.abs(item.remaining), props.currencyCode)}</NatBadge>
                ) : item.tone === 'warning' ? (
                  <NatBadge tone="warning"><NatSymbol name="error_outline" size={14} /> {formatCurrency(item.remaining, props.currencyCode)} left</NatBadge>
                ) : (
                  <NatBadge tone="success"><NatSymbol name="check_circle" size={14} /> {formatCurrency(item.remaining, props.currencyCode)} left</NatBadge>
                )}
                <span className="nat-faint">{Math.round(item.pct)}%</span>
              </div>
            </NatCard>
          ))}
        </div>
      )}

      <NativeBottomSheet
        open={props.showForm}
        onOpenChange={props.setShowForm}
        title="Create budget"
        description="Set a spending limit for a category"
        footer={
          <>
            <button type="button" className="nat-btn" data-variant="secondary" onClick={() => props.setShowForm(false)}>Cancel</button>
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
          className="nat-stack"
          style={{ gap: 14 }}
          onSubmit={(e) => { e.preventDefault(); props.onCreate(props.newBudget) }}
        >
          <NatField label="Category">
            <select
              required
              className="nat-input"
              value={props.newBudget.category_id}
              onChange={(e) => props.setNewBudget({ ...props.newBudget, category_id: e.target.value })}
            >
              <option value="">Select category</option>
              {props.categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
            </select>
          </NatField>
          <NatField label="Amount">
            <input
              required
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0.00"
              className="nat-input"
              value={props.newBudget.amount}
              onChange={(e) => props.setNewBudget({ ...props.newBudget, amount: e.target.value })}
            />
          </NatField>
          <div className="nat-grid-2">
            <NatField label="Start date">
              <input
                required
                type="date"
                className="nat-input"
                value={props.newBudget.period_start}
                onChange={(e) => props.setNewBudget({ ...props.newBudget, period_start: e.target.value })}
              />
            </NatField>
            <NatField label="End date">
              <input
                required
                type="date"
                min={props.newBudget.period_start}
                className="nat-input"
                value={props.newBudget.period_end}
                onChange={(e) => props.setNewBudget({ ...props.newBudget, period_end: e.target.value })}
              />
            </NatField>
          </div>
        </form>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        title="Delete budget?"
        description={deleteTarget?.budget?.categories?.name || 'Category'}
        footer={
          <>
            <button type="button" className="nat-btn" data-variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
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
              Delete
            </button>
          </>
        }
      >
        <p className="nat-muted">This removes the spending limit for this category. Your expenses are not affected.</p>
      </NativeBottomSheet>
    </div>
  )
}
