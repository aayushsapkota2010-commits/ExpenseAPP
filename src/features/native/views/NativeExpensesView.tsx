import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { NatField, NatSkeleton, NatSymbol } from '../components'
import { NativeBottomSheet } from '../NativeBottomSheet'
import { formatCurrency } from '../../../shared/utils/currency'
import { formatDate } from '../../../shared/utils/date'
import {
  NATIVE_EXPENSES_CSV_EVENT,
  getCurrentMonthLabel,
  getCurrentMonthRange,
  getExpenseDatePreset,
  getLast30DaysRange,
} from '../../../lib/native/platform'
import type { ExpenseDatePreset } from '../../../lib/native/platform'

export interface NativeExpensesProps {
  isLoading: boolean
  householdId: string | null
  householdName?: string
  isViewingShared: boolean
  sharedMonth?: string | null
  search: string
  setSearch: (value: string) => void
  categoryFilter: string
  setCategoryFilter: (value: string) => void
  accountFilter: string
  setAccountFilter: (value: string) => void
  dateFrom: string
  setDateFrom: (value: string) => void
  dateTo: string
  setDateTo: (value: string) => void
  minAmount: string
  setMinAmount: (value: string) => void
  maxAmount: string
  setMaxAmount: (value: string) => void
  page: number
  totalPages: number
  setPage: (value: number) => void
  categories: Array<[string, string]>
  householdCategories: Array<{ id: string; name: string }>
  spendableAccounts: Array<{ id: string; display_name?: string; bank_name?: string }>
  filtered: any[]
  paginated: any[]
  hasActiveFilters: boolean
  activeFilterCount: number
  clearFilters: () => void
  onDelete: (expense: any) => void
  deletePending: boolean
  aiInput: string
  setAiInput: (value: string) => void
  parsedAi: {
    amount: number | null
    currency_code: string
    description: string
    expense_date: string
    suggestedCategoryName: string | null
    confidence: number
  } | null
  quickAddPreviewAmount: number | null
  quickAddRateLoading: boolean
  defaultBankId?: string
  onQuickAdd: () => void
  quickAddPending: boolean
  onImportCsv: (file: File) => void
  csvImportPending: boolean
  accountForExpense: (expense: any) => any
}

const sourceTagPattern = /^\[(Demo Bank|Paytm|Google Pay|GPay|PhonePe|BHIM|UPI)\]\s*/i

const selectClass =
  'w-full rounded-full bg-[var(--nat-surface)] border border-[rgba(190,201,194,0.5)] px-3.5 py-2 text-[13px] leading-[18px] text-[var(--nat-text)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none'

function cleanDescription(expense: any): string {
  return (expense?.description || 'No description').replace(sourceTagPattern, '')
}

export default function NativeExpensesView(props: NativeExpensesProps) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedExpense, setSelectedExpense] = useState<any | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const csvInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const openPicker = () => {
      if (props.isViewingShared || props.csvImportPending) return
      csvInputRef.current?.click()
    }
    window.addEventListener(NATIVE_EXPENSES_CSV_EVENT, openPicker)
    return () => window.removeEventListener(NATIVE_EXPENSES_CSV_EVENT, openPicker)
  }, [props.isViewingShared, props.csvImportPending])

  const handleCsv = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) props.onImportCsv(file)
    event.target.value = ''
  }

  const csvInput = (
    <input
      ref={csvInputRef}
      type="file"
      accept=".csv,text/csv"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      disabled={props.isViewingShared || props.csvImportPending}
      onChange={handleCsv}
    />
  )

  if (props.isLoading) {
    return (
      <>
        {csvInput}
        <div className="flex flex-col gap-4" aria-label="Loading expenses">
          <NatSkeleton className="h-36 w-full rounded-[16px]" />
          <NatSkeleton className="h-10 w-full rounded-full" />
          <div className="grid grid-cols-2 gap-2.5">
            <NatSkeleton className="h-9 rounded-full" />
            <NatSkeleton className="h-9 rounded-full" />
          </div>
          <NatSkeleton className="h-20 w-full rounded-[16px]" />
          <NatSkeleton className="h-20 w-full rounded-[16px]" />
          <NatSkeleton className="h-20 w-full rounded-[16px]" />
        </div>
      </>
    )
  }

  if (!props.householdId) {
    return (
      <>
        {csvInput}
        <section className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] px-6 py-12 flex flex-col items-center text-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] flex items-center justify-center">
            <NatSymbol name="group_add" size={24} />
          </span>
          <h2 className="font-['Geist',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)]">No household yet</h2>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Create a household first to track expenses</p>
          <Link
            to="/household"
            className="mt-1 inline-flex items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-6 py-2.5 font-semibold text-[14px] leading-[20px]"
          >
            Create household
          </Link>
        </section>
      </>
    )
  }

  const categoryMap = new Map<string, string>()
  for (const c of props.householdCategories) categoryMap.set(c.id, c.name)
  for (const [id, name] of props.categories) {
    if (!categoryMap.has(id)) categoryMap.set(id, name)
  }
  const categoryOptions = Array.from(categoryMap.entries())

  const datePreset = getExpenseDatePreset(props.dateFrom, props.dateTo)
  const monthLabel = getCurrentMonthLabel()

  const handleDatePreset = (preset: ExpenseDatePreset) => {
    if (preset === 'month') {
      const range = getCurrentMonthRange()
      props.setDateFrom(range.from)
      props.setDateTo(range.to)
    } else if (preset === '30d') {
      const range = getLast30DaysRange()
      props.setDateFrom(range.from)
      props.setDateTo(range.to)
    } else if (preset === 'all') {
      props.setDateFrom('')
      props.setDateTo('')
    }
    props.setPage(1)
  }

  const canQuickAdd =
    Boolean(props.parsedAi?.amount) &&
    !props.quickAddPending &&
    Boolean(props.defaultBankId) &&
    !props.quickAddRateLoading

  const handleQuickAddSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canQuickAdd) return
    props.onQuickAdd()
  }

  const sourceLabelFor = (expense: any): string => {
    const account = props.accountForExpense(expense)
    const tag = (expense.description || '').match(sourceTagPattern)?.[1] || null
    const bankName = account?.bank_name && account.bank_name !== 'UPI Imports' ? account.bank_name : null
    const upiLabel = tag && !/demo bank/i.test(tag) ? (/upi/i.test(tag) ? tag : `${tag} UPI`) : null
    if (bankName || upiLabel) return (bankName || upiLabel) as string
    if (tag && /demo bank/i.test(tag)) return 'Demo Bank'
    return expense.source === 'manual' ? 'Manual' : expense.source || 'Manual'
  }

  const filteredTotal = props.filtered.reduce(
    (sum: number, expense: any) => sum + (Number(expense.amount_base ?? expense.amount) || 0),
    0,
  )
  const latestDate = props.filtered[0]?.expense_date as string | undefined
  const multipleVisibleDates = new Set(props.paginated.map((e: any) => e.expense_date)).size > 1

  const extraFilterCount = [
    props.accountFilter !== 'all',
    Boolean(props.minAmount),
    Boolean(props.maxAmount),
    datePreset === 'custom',
  ].filter(Boolean).length

  const canResetFilters = Boolean(
    props.search ||
      props.categoryFilter !== 'all' ||
      props.accountFilter !== 'all' ||
      props.minAmount ||
      props.maxAmount ||
      datePreset === '30d' ||
      datePreset === 'custom',
  )

  const openDetails = (expense: any) => {
    setSelectedExpense(expense)
    setConfirmDelete(false)
  }

  return (
    <div className="flex flex-col gap-4">
      {csvInput}

      {props.isViewingShared && (
        <div className="inline-flex items-center gap-2 self-start rounded-full bg-[rgba(108,248,187,0.35)] px-3 py-1.5 text-[12px] leading-[16px] font-semibold tracking-[0.2px] text-[var(--nat-on-secondary-container)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--nat-secondary)]" aria-hidden="true" />
          <span>
            Viewing shared household{props.householdName ? `: ${props.householdName}` : ''}
            {props.sharedMonth ? ` (${props.sharedMonth})` : ''} — read-only
          </span>
        </div>
      )}

      {!props.isViewingShared && (
        <section
          aria-label="Quick add expense"
          className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[rgba(108,248,187,0.7)] text-[var(--nat-on-secondary-container)] flex items-center justify-center shrink-0">
              <NatSymbol name="auto_awesome" size={18} />
            </span>
            <div>
              <h2 className="font-['Geist',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)]">Quick add</h2>
              <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Describe an expense in plain language</p>
            </div>
          </div>

          <form onSubmit={handleQuickAddSubmit} className="flex flex-col gap-2.5">
            <input
              type="text"
              placeholder='e.g. "Spent $45 on Uber yesterday"'
              aria-label="Describe an expense in plain language"
              value={props.aiInput}
              onChange={(e) => props.setAiInput(e.target.value)}
              className="w-full rounded-full bg-[var(--nat-surface-soft)] border border-[rgba(190,201,194,0.5)] px-4 py-2.5 text-[14px] leading-[20px] text-[var(--nat-text)] placeholder:text-[rgba(63,73,68,0.6)] focus:bg-[var(--nat-surface)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!canQuickAdd}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] py-2.5 font-semibold text-[14px] leading-[20px] hover:bg-[var(--nat-primary-deep)] transition-colors duration-state-change disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <NatSymbol name="add" size={18} />
              <span>{props.quickAddPending ? 'Adding...' : 'Add expense'}</span>
            </button>
          </form>

          {props.parsedAi && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[rgba(108,248,187,0.4)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-on-secondary-container)]">
                {props.quickAddPreviewAmount == null
                  ? 'No amount detected'
                  : props.quickAddRateLoading
                    ? 'Converting...'
                    : formatCurrency(props.quickAddPreviewAmount)}
                {props.parsedAi.currency_code ? ` (${props.parsedAi.currency_code})` : ''}
              </span>
              <span className="rounded-full bg-[var(--nat-surface-soft)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">
                {props.parsedAi.suggestedCategoryName || 'Uncategorized'} ({Math.round(props.parsedAi.confidence * 100)}%)
              </span>
              <span className="rounded-full bg-[var(--nat-surface-soft)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">
                {props.parsedAi.expense_date}
              </span>
              {!props.defaultBankId && (
                <span className="rounded-full bg-[var(--nat-warning-soft)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-on-warning-container)]">
                  Add a bank account first
                </span>
              )}
            </div>
          )}
        </section>
      )}

      <section aria-label="Filter expenses" className="flex flex-col gap-2.5">
        <div className="relative flex items-center">
          <span className="text-[var(--nat-muted)] absolute left-3.5 pointer-events-none inline-flex">
            <NatSymbol name="search" size={18} />
          </span>
          <input
            type="search"
            placeholder="Search expenses..."
            aria-label="Search expenses"
            value={props.search}
            onChange={(e) => {
              props.setSearch(e.target.value)
              props.setPage(1)
            }}
            className="w-full rounded-full bg-[var(--nat-surface)] border border-[rgba(190,201,194,0.5)] pl-10 pr-4 py-2 text-[14px] leading-[20px] text-[var(--nat-text)] placeholder:text-[rgba(63,73,68,0.6)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <select
            aria-label="Filter by category"
            value={props.categoryFilter}
            onChange={(e) => {
              props.setCategoryFilter(e.target.value)
              props.setPage(1)
            }}
            className={selectClass}
          >
            <option value="all">All categories</option>
            {categoryOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date range"
            value={datePreset}
            onChange={(e) => handleDatePreset(e.target.value as ExpenseDatePreset)}
            className={selectClass}
          >
            <option value="month">{monthLabel}</option>
            <option value="30d">Last 30 days</option>
            <option value="all">All time</option>
            {datePreset === 'custom' && <option value="custom">Custom range</option>}
          </select>
        </div>

        <div className="flex items-center justify-between px-0.5">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="inline-flex items-center gap-1.5 py-1 text-[12px] leading-[16px] font-semibold tracking-[0.2px] text-[var(--nat-muted)]"
          >
            <NatSymbol name="tune" size={15} />
            <span>More filters</span>
            {extraFilterCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-4 h-4 rounded-full bg-[var(--nat-primary)] px-1 text-[10px] leading-none text-[var(--nat-on-primary)]">
                {extraFilterCount}
              </span>
            )}
          </button>
          {canResetFilters && (
            <button
              type="button"
              onClick={props.clearFilters}
              className="py-1 text-[12px] leading-[16px] font-semibold tracking-[0.2px] text-[var(--nat-primary)]"
            >
              Clear
            </button>
          )}
        </div>
      </section>

      <section aria-label="Expenses list" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-['Geist',sans-serif] font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)] tabular-nums">
            {props.filtered.length} {props.filtered.length === 1 ? 'transaction' : 'transactions'} · {formatCurrency(filteredTotal)}
          </h2>
          {latestDate && (
            <span className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[var(--nat-muted)] shrink-0">
              {formatDate(latestDate)}
            </span>
          )}
        </div>

        {props.filtered.length === 0 ? (
          <div className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] px-6 py-12 flex flex-col items-center text-center gap-2">
            <span className="w-12 h-12 rounded-full bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] flex items-center justify-center mb-1">
              <NatSymbol name="receipt_long" size={24} />
            </span>
            <p className="font-['Geist',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)]">
              {props.hasActiveFilters ? 'No matching expenses' : 'No expenses yet'}
            </p>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">
              {props.hasActiveFilters ? 'Try adjusting your filters.' : 'Add your first expense to get started.'}
            </p>
            {props.hasActiveFilters ? (
              <button
                type="button"
                onClick={props.clearFilters}
                className="mt-2 inline-flex items-center justify-center rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-5 py-2 font-semibold text-[14px] leading-[20px] text-[var(--nat-text)]"
              >
                Clear filters
              </button>
            ) : !props.isViewingShared ? (
              <Link
                to="/expenses/new"
                className="mt-2 inline-flex items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-5 py-2 font-semibold text-[14px] leading-[20px]"
              >
                Add expense
              </Link>
            ) : null}
          </div>
        ) : (
          props.paginated.map((expense: any) => {
            const categoryName = expense.categories?.name || 'Uncategorized'
            const sourceLabel = sourceLabelFor(expense)
            const metaText = multipleVisibleDates
              ? `${categoryName} · ${formatDate(expense.expense_date)}`
              : categoryName
            return (
              <article
                key={expense.id}
                className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-3.5 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => openDetails(expense)}
                  className="min-w-0 flex-1 text-left flex flex-col gap-1"
                >
                  <h3 className="font-['Geist',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)] truncate">
                    {cleanDescription(expense)}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">{metaText}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-2 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">
                      {sourceLabel}
                    </span>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)] tabular-nums">
                    {formatCurrency(Number(expense.amount_base ?? expense.amount) || 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openDetails(expense)}
                    aria-label={`Edit ${cleanDescription(expense)}`}
                    className="w-8 h-8 rounded-full text-[var(--nat-muted)] hover:bg-[var(--nat-surface-soft)] flex items-center justify-center"
                  >
                    <NatSymbol name="more_vert" size={16} />
                  </button>
                </div>
              </article>
            )
          })
        )}

        {props.totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={props.page <= 1}
              onClick={() => props.setPage(Math.max(1, props.page - 1))}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] px-4 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)] disabled:opacity-50"
            >
              <NatSymbol name="chevron_left" size={16} />
              <span>Prev</span>
            </button>
            <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)] tabular-nums">
              Page {props.page} of {props.totalPages}
            </span>
            <button
              type="button"
              disabled={props.page >= props.totalPages}
              onClick={() => props.setPage(Math.min(props.totalPages, props.page + 1))}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] px-4 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)] disabled:opacity-50"
            >
              <span>Next</span>
              <NatSymbol name="chevron_right" size={16} />
            </button>
          </div>
        )}
      </section>

      <NativeBottomSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter expenses"
        description="Narrow expenses by bank account, custom dates, or amount range."
        footer={
          <>
            <button type="button" className="nat-btn" data-variant="secondary" onClick={props.clearFilters}>
              Clear all
            </button>
            <button type="button" className="nat-btn" data-variant="primary" onClick={() => setFiltersOpen(false)}>
              Show {props.filtered.length} {props.filtered.length === 1 ? 'expense' : 'expenses'}
            </button>
          </>
        }
      >
        <div className="nat-stack" style={{ gap: 14 }}>
          <NatField label="Category">
            <select
              className="nat-input"
              value={props.categoryFilter}
              onChange={(e) => {
                props.setCategoryFilter(e.target.value)
                props.setPage(1)
              }}
            >
              <option value="all">All categories</option>
              {categoryOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </NatField>
          <NatField label="Bank account">
            <select
              className="nat-input"
              value={props.accountFilter}
              onChange={(e) => {
                props.setAccountFilter(e.target.value)
                props.setPage(1)
              }}
            >
              <option value="all">All accounts</option>
              <option value="manual">Manual (no bank debit)</option>
              {props.spendableAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.display_name || a.bank_name}
                </option>
              ))}
            </select>
          </NatField>
          <div className="nat-grid-2">
            <NatField label="From date">
              <input
                type="date"
                className="nat-input"
                value={props.dateFrom}
                onChange={(e) => {
                  props.setDateFrom(e.target.value)
                  props.setPage(1)
                }}
              />
            </NatField>
            <NatField label="To date">
              <input
                type="date"
                className="nat-input"
                value={props.dateTo}
                onChange={(e) => {
                  props.setDateTo(e.target.value)
                  props.setPage(1)
                }}
              />
            </NatField>
          </div>
          <div className="nat-grid-2">
            <NatField label="Min amount">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="0"
                className="nat-input"
                value={props.minAmount}
                onChange={(e) => {
                  props.setMinAmount(e.target.value)
                  props.setPage(1)
                }}
              />
            </NatField>
            <NatField label="Max amount">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="Any"
                className="nat-input"
                value={props.maxAmount}
                onChange={(e) => {
                  props.setMaxAmount(e.target.value)
                  props.setPage(1)
                }}
              />
            </NatField>
          </div>
        </div>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!selectedExpense}
        onOpenChange={(open) => {
          if (!open) setSelectedExpense(null)
        }}
        title={confirmDelete ? 'Delete expense?' : selectedExpense ? cleanDescription(selectedExpense) : 'Expense'}
        description={selectedExpense ? formatCurrency(Number(selectedExpense.amount_base ?? selectedExpense.amount) || 0) : undefined}
        footer={
          props.isViewingShared ? (
            <button type="button" className="nat-btn" data-variant="secondary" onClick={() => setSelectedExpense(null)}>
              Close
            </button>
          ) : confirmDelete ? (
            <>
              <button type="button" className="nat-btn" data-variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="nat-btn"
                data-variant="danger"
                disabled={props.deletePending}
                onClick={() => {
                  if (selectedExpense) props.onDelete(selectedExpense)
                  setSelectedExpense(null)
                  setConfirmDelete(false)
                }}
              >
                {props.deletePending ? 'Deleting...' : 'Delete'}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="nat-btn" data-variant="danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
              {selectedExpense && (
                <Link
                  to={`/expenses/${selectedExpense.id}/edit`}
                  className="nat-btn"
                  data-variant="primary"
                  onClick={() => setSelectedExpense(null)}
                >
                  Edit expense
                </Link>
              )}
            </>
          )
        }
      >
        {selectedExpense && (
          <div className="nat-stack" style={{ gap: 10 }}>
            <div className="nat-row-between">
              <span className="nat-muted">Date</span>
              <span className="nat-h3">{formatDate(selectedExpense.expense_date)}</span>
            </div>
            <div className="nat-row-between">
              <span className="nat-muted">Category</span>
              <span className="nat-h3">{selectedExpense.categories?.name || 'Uncategorized'}</span>
            </div>
            <div className="nat-row-between">
              <span className="nat-muted">Paid from</span>
              <span className="nat-h3">{sourceLabelFor(selectedExpense)}</span>
            </div>
            {props.isViewingShared && (
              <span className="nat-badge" data-tone="warning">
                Shared household — read-only
              </span>
            )}
          </div>
        )}
      </NativeBottomSheet>
    </div>
  )
}
