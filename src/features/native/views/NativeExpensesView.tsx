import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { NatBadge, NatCard, NatEmptyState, NatField, NatSectionHead, NatSkeleton, NatSymbol } from '../components'
import { NativeBottomSheet } from '../NativeBottomSheet'
import { formatCurrency } from '../../../shared/utils/currency'
import { formatDate } from '../../../shared/utils/date'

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

export default function NativeExpensesView(props: NativeExpensesProps) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedExpense, setSelectedExpense] = useState<any | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (props.isLoading) {
    return (
      <div className="nat-stack">
        <NatSkeleton className="h-12 w-full" />
        <NatSkeleton className="h-10 w-2/3" />
        <NatSkeleton className="h-24 w-full" />
        <NatSkeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!props.householdId) {
    return (
      <NatEmptyState
        icon="group_add"
        title="No household yet"
        description="Create a household first to track expenses"
        action={<Link to="/household" className="nat-btn" data-variant="primary">Create household</Link>}
      />
    )
  }

  const grouped = new Map<string, any[]>()
  for (const expense of props.paginated) {
    const key = formatDate(expense.expense_date)
    const list = grouped.get(key) ?? []
    list.push(expense)
    grouped.set(key, list)
  }

  const handleCsv = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) props.onImportCsv(file)
    event.target.value = ''
  }

  return (
    <div className="nat-stack" style={{ gap: 12 }}>
      <div className="nat-row" style={{ gap: 10 }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--nat-faint)', display: 'inline-flex' }}>
            <NatSymbol name="search" size={20} />
          </span>
          <input
            type="search"
            placeholder="Search expenses..."
            aria-label="Search expenses"
            value={props.search}
            onChange={(e) => { props.setSearch(e.target.value); props.setPage(1) }}
            className="nat-input"
            style={{ paddingLeft: 42 }}
          />
        </div>
        {!props.isViewingShared && (
          <label className="nat-icon-btn" aria-label="Import CSV" title="Import CSV">
            <NatSymbol name="upload_file" size={20} />
            <input type="file" accept=".csv,text/csv" className="sr-only" disabled={props.csvImportPending} onChange={handleCsv} />
          </label>
        )}
      </div>

      {props.isViewingShared && (
        <NatBadge tone="success" dot>
          Viewing shared household{props.householdName ? `: ${props.householdName}` : ''}{props.sharedMonth ? ` (${props.sharedMonth})` : ''} — read-only
        </NatBadge>
      )}

      <div className="nat-scroll-x" style={{ paddingInline: 0, margin: 0 }}>
        <button
          type="button"
          className="nat-chip"
          data-active={props.activeFilterCount > 0}
          onClick={() => setFiltersOpen(true)}
        >
          <NatSymbol name="tune" size={17} />
          Filters
          {props.activeFilterCount > 0 && <span className="nat-badge" data-tone="hero">{props.activeFilterCount}</span>}
        </button>
        <button
          type="button"
          className="nat-chip"
          data-active={props.categoryFilter === 'all'}
          onClick={() => { props.setCategoryFilter('all'); props.setPage(1) }}
        >
          All
        </button>
        {props.categories.map(([id, name]) => (
          <button
            key={id}
            type="button"
            className="nat-chip"
            data-active={props.categoryFilter === id}
            onClick={() => { props.setCategoryFilter(props.categoryFilter === id ? 'all' : id); props.setPage(1) }}
          >
            {name}
          </button>
        ))}
      </div>

      {!props.isViewingShared && (
        <NatCard style={{ padding: 14 }}>
          <div className="nat-row" style={{ gap: 10, marginBottom: 10 }}>
            <span className="nat-action-icon" style={{ width: 34, height: 34 }}><NatSymbol name="auto_awesome" size={19} /></span>
            <div className="min-w-0" style={{ flex: 1 }}>
              <div className="nat-h3">Quick add</div>
              <div className="nat-faint">Describe an expense in plain language</div>
            </div>
          </div>
          <div className="nat-row" style={{ gap: 8 }}>
            <input
              type="text"
              placeholder={`e.g. "45 Uber to airport" (${props.householdCategories.length ? 'AI parses' : 'defaults'})`}
              aria-label="Describe an expense in plain language"
              value={props.aiInput}
              onChange={(e) => props.setAiInput(e.target.value)}
              className="nat-input"
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="nat-btn"
              data-variant="primary"
              disabled={!props.parsedAi?.amount || props.quickAddPending || !props.defaultBankId || props.quickAddRateLoading}
              onClick={props.onQuickAdd}
            >
              {props.quickAddPending ? 'Adding' : 'Add'}
            </button>
          </div>
          {props.parsedAi && (
            <div className="nat-row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              <NatBadge>
                {props.quickAddPreviewAmount == null
                  ? 'No amount'
                  : props.quickAddRateLoading
                    ? 'Converting...'
                    : formatCurrency(props.quickAddPreviewAmount)}
                {props.parsedAi.currency_code ? ` (${props.parsedAi.currency_code})` : ''}
              </NatBadge>
              <NatBadge>{props.parsedAi.suggestedCategoryName || 'Uncategorized'} · {Math.round(props.parsedAi.confidence * 100)}%</NatBadge>
              <NatBadge>{props.parsedAi.expense_date}</NatBadge>
              {!props.defaultBankId && <NatBadge tone="warning">Add a bank account first</NatBadge>}
            </div>
          )}
        </NatCard>
      )}

      <NatSectionHead
        title="Expenses"
        action={
          props.hasActiveFilters ? (
            <button type="button" onClick={props.clearFilters} className="nat-section-link">Clear filters</button>
          ) : (
            <span className="nat-faint">{props.filtered.length} items</span>
          )
        }
      />

      {props.filtered.length === 0 ? (
        <NatEmptyState
          icon="receipt_long"
          title={props.hasActiveFilters ? 'No matching expenses' : 'No expenses yet'}
          description={props.hasActiveFilters ? 'Try adjusting your filters.' : 'Add your first expense to get started.'}
          action={props.hasActiveFilters ? (
            <button type="button" className="nat-btn" data-variant="secondary" onClick={props.clearFilters}>Clear filters</button>
          ) : (
            <Link to="/expenses/new" className="nat-btn" data-variant="primary">Add expense</Link>
          )}
        />
      ) : (
        <>
          {Array.from(grouped.entries()).map(([dateLabel, items]) => (
            <section key={dateLabel} className="nat-stack" style={{ gap: 6 }}>
              <div className="nat-date-heading">{dateLabel}</div>
              <NatCard style={{ padding: '4px 16px' }}>
                {items.map((expense: any) => {
                  const categoryName = expense.categories?.name || 'Uncategorized'
                  const account = props.accountForExpense(expense)
                  const paidFrom = expense.bank_transaction_id || expense.source === 'demo_bank'
                    ? account?.bank_name || 'Bank account'
                    : 'Manual'
                  return (
                    <button
                      key={expense.id}
                      type="button"
                      className="nat-list-row"
                      onClick={() => { setSelectedExpense(expense); setConfirmDelete(false) }}
                    >
                      <span className="nat-cat-icon">{categoryName.charAt(0).toUpperCase()}</span>
                      <span className="nat-list-main">
                        <span className="nat-h3 nat-truncate" style={{ display: 'block' }}>
                          {(expense.description || 'No description').replace(/^\[Demo Bank\]\s*/i, '')}
                        </span>
                        <span className="nat-faint nat-truncate" style={{ display: 'block', marginTop: 3 }}>
                          {categoryName} · {paidFrom}
                        </span>
                      </span>
                      <span className="nat-amount" style={{ fontSize: 15 }}>
                        {formatCurrency(Number(expense.amount_base ?? expense.amount))}
                      </span>
                    </button>
                  )
                })}
              </NatCard>
            </section>
          ))}

          {props.totalPages > 1 && (
            <div className="nat-row" style={{ gap: 10, justifyContent: 'center', paddingTop: 4 }}>
              <button
                type="button"
                className="nat-btn"
                data-variant="secondary"
                disabled={props.page <= 1}
                onClick={() => props.setPage(props.page - 1)}
              >
                Previous
              </button>
              <span className="nat-muted">{props.page} / {props.totalPages}</span>
              <button
                type="button"
                className="nat-btn"
                data-variant="secondary"
                disabled={props.page >= props.totalPages}
                onClick={() => props.setPage(props.page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      <NativeBottomSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter expenses"
        footer={
          <>
            <button type="button" className="nat-btn" data-variant="secondary" onClick={props.clearFilters}>Clear all</button>
            <button type="button" className="nat-btn" data-variant="primary" onClick={() => setFiltersOpen(false)}>Show results</button>
          </>
        }
      >
        <div className="nat-stack" style={{ gap: 14 }}>
          <NatField label="Category">
            <select className="nat-input" value={props.categoryFilter} onChange={(e) => { props.setCategoryFilter(e.target.value); props.setPage(1) }}>
              <option value="all">All categories</option>
              {props.householdCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </NatField>
          <NatField label="Bank account">
            <select className="nat-input" value={props.accountFilter} onChange={(e) => { props.setAccountFilter(e.target.value); props.setPage(1) }}>
              <option value="all">All accounts</option>
              <option value="manual">Manual (no bank debit)</option>
              {props.spendableAccounts.map((a) => <option key={a.id} value={a.id}>{a.display_name || a.bank_name}</option>)}
            </select>
          </NatField>
          <div className="nat-grid-2">
            <NatField label="From date">
              <input type="date" className="nat-input" value={props.dateFrom} onChange={(e) => { props.setDateFrom(e.target.value); props.setPage(1) }} />
            </NatField>
            <NatField label="To date">
              <input type="date" className="nat-input" value={props.dateTo} onChange={(e) => { props.setDateTo(e.target.value); props.setPage(1) }} />
            </NatField>
          </div>
          <div className="nat-grid-2">
            <NatField label="Min amount">
              <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" className="nat-input" value={props.minAmount} onChange={(e) => { props.setMinAmount(e.target.value); props.setPage(1) }} />
            </NatField>
            <NatField label="Max amount">
              <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" className="nat-input" value={props.maxAmount} onChange={(e) => { props.setMaxAmount(e.target.value); props.setPage(1) }} />
            </NatField>
          </div>
        </div>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!selectedExpense}
        onOpenChange={(open) => { if (!open) setSelectedExpense(null) }}
        title={confirmDelete ? 'Delete expense?' : (selectedExpense?.description || 'Expense')}
        description={selectedExpense ? formatCurrency(Number(selectedExpense.amount_base ?? selectedExpense.amount)) : undefined}
        footer={
          confirmDelete ? (
            <>
              <button type="button" className="nat-btn" data-variant="secondary" onClick={() => setConfirmDelete(false)}>Cancel</button>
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
              <button type="button" className="nat-btn" data-variant="danger" onClick={() => setConfirmDelete(true)}>Delete</button>
              {!props.isViewingShared && selectedExpense && (
                <Link to={`/expenses/${selectedExpense.id}/edit`} className="nat-btn" data-variant="primary" onClick={() => setSelectedExpense(null)}>
                  Edit expense
                </Link>
              )}
            </>
          )
        }
      >
        {selectedExpense && (
          <div className="nat-stack" style={{ gap: 10 }}>
            <div className="nat-row-between"><span className="nat-muted">Date</span><span className="nat-h3">{formatDate(selectedExpense.expense_date)}</span></div>
            <div className="nat-row-between"><span className="nat-muted">Category</span><span className="nat-h3">{selectedExpense.categories?.name || 'Uncategorized'}</span></div>
            <div className="nat-row-between"><span className="nat-muted">Paid from</span><span className="nat-h3">{props.accountForExpense(selectedExpense)?.bank_name || 'Manual'}</span></div>
            {props.isViewingShared && <NatBadge tone="warning">Shared household — read-only</NatBadge>}
          </div>
        )}
      </NativeBottomSheet>
    </div>
  )
}
