import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import {
  Plus,
  Search,
  Trash2,
  Receipt,
  Pencil,
  ChevronLeft,
  ChevronRight,
  X,
  Sparkles,
  Upload,
  SlidersHorizontal,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatCurrency } from '../../shared/utils/currency'
import { formatDate } from '../../shared/utils/date'
import BankAccountLabel from '../../shared/components/BankAccountLabel'
import { MobileBottomSheet } from '../../shared/components/MobileBottomSheet'
import { cn } from '../../shared/components/ui/button'
import { formatMaskedAccountNumber } from '../../shared/utils/bankAccounts'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { parseNaturalLanguageExpense } from '../../shared/utils/aiExpenseParser'
import { parseExpensesCsv } from '../../shared/utils/csvImport'
import { useExchangeRate } from '../../shared/hooks/useExchangeRate'
import { resolveExchangeRate } from '../../lib/exchange/rates'
import { demoBankProvider } from '../../lib/banking/demoBankProvider'
import { syncBankTransactionToExpense } from '../../lib/banking/sync'
import { checkBudgetAlerts } from '../../lib/notifications/budgetAlerts'
import { getCurrentMonthRange, isNativeApp } from '../../lib/native/platform'

const NativeExpensesView = lazy(() => import('../native/views/NativeExpensesView'))

function monthRange(month: string | null | undefined) {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return null
  const [y, m] = month.split('-').map(Number)
  const start = `${month}-01`
  const end = `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
  return { start, end }
}

const PAGE_SIZES = [5, 8]

const inputClass =
  'w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'

const primaryBtnClass =
  'inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'

const secondaryBtnClass =
  'inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'

const iconBtnClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150'

const pagerBtnClass =
  'inline-flex items-center gap-1 rounded-full bg-light-surface-container-low px-3 py-2 sm:py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high disabled:cursor-not-allowed disabled:opacity-50'

export default function ExpensesPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { householdId, household, isLoading: householdLoading, isViewingShared, sharedView } = useHousehold()
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [accountFilter, setAccountFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState(() => (isNativeApp() && !isViewingShared ? getCurrentMonthRange().from : ''))
  const [dateTo, setDateTo] = useState(() => (isNativeApp() && !isViewingShared ? getCurrentMonthRange().to : ''))
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [aiInput, setAiInput] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const prevSharedViewRef = useRef(isViewingShared)

  useEffect(() => {
    if (!isNativeApp() || prevSharedViewRef.current === isViewingShared) return
    prevSharedViewRef.current = isViewingShared
    if (isViewingShared) {
      setDateFrom('')
      setDateTo('')
    } else {
      const range = getCurrentMonthRange()
      setDateFrom(range.from)
      setDateTo(range.to)
    }
    setPage(1)
  }, [isViewingShared])

  const { data: householdCategories = [] } = useQuery({
    queryKey: ['categories', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('categories')
        .select('id, name')
        .eq('household_id', householdId!)
        .order('sort_order')
      return (data as Array<{ id: string; name: string }>) || []
    },
  })

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts', user?.id],
    enabled: !!user?.id,
    queryFn: async () => demoBankProvider.listAccounts(user!.id),
  })
  const spendableAccounts = (bankAccounts as any[]).filter((a) => a.bank_name !== 'UPI Imports')
  const defaultBankId = spendableAccounts[0]?.id as string | undefined

  const { data: bankTransactions = [] } = useQuery({
    queryKey: ['bank-transactions', user?.id],
    enabled: !!user?.id,
    queryFn: () => demoBankProvider.listTransactions(user!.id),
  })

  const accountById = useMemo(
    () => new Map((bankAccounts as any[]).map((account) => [account.id, account])),
    [bankAccounts]
  )
  const accountByTransaction = useMemo(() => {
    const map = new Map<string, any>()
    for (const txn of bankTransactions as any[]) {
      const account = accountById.get(txn.bank_account_id)
      if (account) map.set(txn.id, account)
    }
    return map
  }, [bankTransactions, accountById])
  const accountForExpense = (expense: any) =>
    expense.bank_transaction_id ? accountByTransaction.get(expense.bank_transaction_id) ?? null : null

  const sharedRange = isViewingShared ? monthRange(sharedView?.month) : null
  const { data: expenses = [], isLoading: expensesLoading } = useQuery({
    queryKey: ['expenses', householdId, isViewingShared ? (sharedView?.month || 'all') : 'own'],
    enabled: !!householdId,
    queryFn: async () => {
      let q = supabase
        .from('expenses')
        .select('*, categories(name)')
        .eq('household_id', householdId!)
        .order('expense_date', { ascending: false })
      if (sharedRange) q = q.gte('expense_date', sharedRange.start).lte('expense_date', sharedRange.end)
      const { data, error } = await q
      if (error) throw error
      return (data as any[]) || []
    },
  })

  const isLoading = householdLoading || expensesLoading

  const baseCurrency = household?.currency_code || 'USD'
  const parsedAi = aiInput.trim() ? parseNaturalLanguageExpense(aiInput, householdCategories, baseCurrency) : null
  const quickAddRateQuery = useExchangeRate(parsedAi?.currency_code, baseCurrency)
  const isForeignQuickAdd = Boolean(parsedAi && parsedAi.currency_code !== baseCurrency)
  const quickAddPreviewAmount = parsedAi?.amount != null
    ? parsedAi.amount * (isForeignQuickAdd ? (quickAddRateQuery.data ?? 1) : 1)
    : null

  const aiQuickAddMutation = useMutation({
    mutationFn: async () => {
      if (!householdId || !user || !parsedAi || !parsedAi.amount) {
        throw new Error('Include an amount, e.g. "Spent $25 on lunch"')
      }
      if (!defaultBankId) throw new Error('Add a bank account first (Bank Accounts). Expenses must be linked to a bank transaction.')
      const fromCurrency = parsedAi.currency_code || baseCurrency
      let resolved
      if (fromCurrency !== baseCurrency) {
        resolved = await resolveExchangeRate(fromCurrency, baseCurrency, quickAddRateQuery.data)
        if (resolved.source === 'fallback') {
          toast.warning('Live rate unavailable; saved at 1:1 — check the amount before submitting again')
        }
      }
      const txn = await demoBankProvider.createTransaction({
        userId: user.id,
        bankAccountId: defaultBankId,
        description: parsedAi.description,
        amount: parsedAi.amount,
        txnType: 'DEBIT',
        categoryName: parsedAi.suggestedCategoryName || 'Other',
        txnDate: parsedAi.expense_date,
      })
      const res = await syncBankTransactionToExpense(user.id, txn)
      if (res.status !== 'imported' || !res.expenseId) throw new Error(res.error || 'Failed to sync expense')
      if (fromCurrency !== baseCurrency && resolved) {
        await (supabase.from('expenses') as any).update({ currency_code: fromCurrency, amount_base: parsedAi.amount * resolved.rate, exchange_rate: resolved.rate }).eq('id', res.expenseId)
      }
      await checkBudgetAlerts(householdId)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] })
      queryClient.invalidateQueries({ queryKey: ['bank-transactions'] })
      setAiInput('')
      toast.success('Expense added and bank balance updated')
    },
    onError: (err: any) => toast.error(err.message || 'Could not add expense'),
  })

  const csvImportMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!householdId || !user) throw new Error('No household')
      if (!defaultBankId) throw new Error('Add a bank account first (Bank Accounts). CSV import must post to bank transaction history.')
      const text = await file.text()
      const rows = parseExpensesCsv(text, householdCategories)
      if (rows.length === 0) throw new Error('No valid expense rows found in CSV (needs an Amount column)')
      let imported = 0
      for (const r of rows) {
        const catName = householdCategories.find(c => c.id === r.category_id)?.name || 'Other'
        const txn = await demoBankProvider.createTransaction({
          userId: user.id,
          bankAccountId: defaultBankId,
          description: r.description || 'Imported expense',
          amount: r.amount,
          txnType: 'DEBIT',
          categoryName: catName,
          txnDate: r.expense_date,
          externalTxnId: `csv_${r.expense_date}_${r.amount}_${imported}_${Math.random().toString(36).slice(2,7)}`,
        })
        await syncBankTransactionToExpense(user.id, txn)
        imported++
      }
      await checkBudgetAlerts(householdId)
      return imported
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] })
      queryClient.invalidateQueries({ queryKey: ['bank-transactions'] })
      toast.success(`Imported ${count} expenses into bank history with AI categorization`)
    },
    onError: (err: any) => toast.error(err.message || 'CSV import failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: async (expense: any) => {
      if (!user) throw new Error('Not authenticated')
      if (expense.bank_transaction_id) {
        await demoBankProvider.deleteTransaction(user.id, expense.bank_transaction_id)
      } else {
        const { error } = await supabase.from('expenses').delete().eq('id', expense.id)
        if (error) throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] })
      queryClient.invalidateQueries({ queryKey: ['bank-transactions'] })
      toast.success('Expense deleted and balance updated')
    },
    onError: (error: any) => toast.error(error.message || 'Failed to delete expense'),
  })

  const filtered = expenses.filter((e: any) => {
    const matchesSearch = (e.description || '').toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || e.category_id === categoryFilter
    const account = accountForExpense(e)
    const matchesAccount =
      accountFilter === 'all' ||
      (accountFilter === 'manual' && !e.bank_transaction_id) ||
      (accountFilter !== 'manual' && account?.id === accountFilter)
    const matchesDateFrom = !dateFrom || e.expense_date >= dateFrom
    const matchesDateTo = !dateTo || e.expense_date <= dateTo
    const amount = Number(e.amount)
    const matchesMin = !minAmount || amount >= Number(minAmount)
    const matchesMax = !maxAmount || amount <= Number(maxAmount)
    return matchesSearch && matchesCategory && matchesAccount && matchesDateFrom && matchesDateTo && matchesMin && matchesMax
  })

  const categories = Array.from(
    new Map(
      expenses
        .filter((e: any) => e.category_id && e.categories?.name)
        .map((e: any) => [e.category_id, e.categories.name])
    ).entries()
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const hasActiveFilters = Boolean(search || categoryFilter !== 'all' || accountFilter !== 'all' || dateFrom || dateTo || minAmount || maxAmount)
  const activeFilterCount = [
    categoryFilter !== 'all',
    accountFilter !== 'all',
    Boolean(dateFrom),
    Boolean(dateTo),
    Boolean(minAmount),
    Boolean(maxAmount),
  ].filter(Boolean).length

  const clearFilters = () => {
    setSearch('')
    setCategoryFilter('all')
    setAccountFilter('all')
    setDateFrom('')
    setDateTo('')
    setMinAmount('')
    setMaxAmount('')
    setPage(1)
  }

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-12" /></div>}>
        <NativeExpensesView
          isLoading={isLoading}
          householdId={householdId}
          householdName={household?.name}
          isViewingShared={isViewingShared}
          sharedMonth={sharedView?.month}
          search={search}
          setSearch={setSearch}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          accountFilter={accountFilter}
          setAccountFilter={setAccountFilter}
          dateFrom={dateFrom}
          setDateFrom={setDateFrom}
          dateTo={dateTo}
          setDateTo={setDateTo}
          minAmount={minAmount}
          setMinAmount={setMinAmount}
          maxAmount={maxAmount}
          setMaxAmount={setMaxAmount}
          page={currentPage}
          totalPages={totalPages}
          setPage={setPage}
          categories={categories}
          householdCategories={householdCategories}
          spendableAccounts={spendableAccounts}
          filtered={filtered}
          paginated={paginated}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterCount}
          clearFilters={clearFilters}
          onDelete={(expense) => deleteMutation.mutate(expense)}
          deletePending={deleteMutation.isPending}
          aiInput={aiInput}
          setAiInput={setAiInput}
          parsedAi={parsedAi}
          quickAddPreviewAmount={quickAddPreviewAmount}
          quickAddRateLoading={quickAddRateQuery.isLoading}
          defaultBankId={defaultBankId}
          onQuickAdd={() => aiQuickAddMutation.mutate()}
          quickAddPending={aiQuickAddMutation.isPending}
          onImportCsv={(file) => csvImportMutation.mutate(file)}
          csvImportPending={csvImportMutation.isPending}
          accountForExpense={accountForExpense}
        />
      </Suspense>
    )
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="h-8 w-40 animate-pulse rounded-xl bg-light-surface-container-high" />
        <div className="h-14 w-full max-w-md animate-pulse rounded-xl bg-light-surface-container-high" />
        <div className="h-72 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
      </div>
    )
  }

  if (!householdId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
          <Plus className="h-8 w-8" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-headline-sm text-light-on-surface">No household yet</h3>
        <p className="mb-6 mt-1 font-body text-body-md text-light-on-surface-variant">
          Create a household first to track expenses
        </p>
        <Link to="/household" className={primaryBtnClass}>
          Create Household
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Expenses</h1>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Manage your spending, filter transactions, or import bank statements.
          </p>
          {isViewingShared && (
            <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-light-primary-container/20 px-3 py-1 font-label text-label-md text-light-on-surface">
              <span className="h-1.5 w-1.5 rounded-full bg-light-primary" aria-hidden="true" />
              Viewing shared household{household?.name ? `: ${household.name}` : ''}{sharedView?.month ? ` (${sharedView.month})` : ''} — read-only, your data unchanged
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          {household?.name && (
            <span className="hidden items-center gap-gutter-xs rounded-full bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface-variant sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
              {household.name}
            </span>
          )}
          {!isViewingShared && (
            <>
              <label className={`${secondaryBtnClass} cursor-pointer px-gutter-md py-2`}>
                <Upload className="h-[18px] w-[18px]" aria-hidden="true" />
                {csvImportMutation.isPending ? 'Importing...' : 'Import CSV'}
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  disabled={csvImportMutation.isPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) csvImportMutation.mutate(file)
                    e.target.value = ''
                  }}
                />
              </label>
              <Link to="/expenses/new" className={`${primaryBtnClass} px-gutter-md py-2`}>
                <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
                Add expense
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Quick add natural language */}
      {!isViewingShared && (
      <section
        aria-label="Quick add expense"
        className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg"
      >
        <div className="flex items-center gap-gutter-sm">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-light-secondary-container/70 text-light-on-secondary-container">
            <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">Quick add</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Describe an expense in plain language
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            aiQuickAddMutation.mutate()
          }}
          className="flex flex-col items-stretch gap-gutter-md sm:flex-row sm:items-center"
        >
          <div className="relative flex flex-1 items-center">
            <Search
              className="pointer-events-none absolute left-4 h-[18px] w-[18px] text-light-on-surface-variant"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder={`e.g. "Spent 45 on Uber to airport yesterday" (defaults to ${baseCurrency})`}
              aria-label="Describe an expense in plain language"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              className="w-full rounded-full border border-light-outline-variant/50 bg-light-surface-container-low py-2.5 pl-11 pr-gutter-lg font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
          </div>
          <button
            type="submit"
            disabled={!parsedAi?.amount || aiQuickAddMutation.isPending || !defaultBankId || (isForeignQuickAdd && quickAddRateQuery.isLoading)}
            className={`${primaryBtnClass} shrink-0`}
          >
            {aiQuickAddMutation.isPending ? 'Adding...' : 'Add expense'}
          </button>
        </form>

        {parsedAi && (
          <div className="flex flex-wrap items-center gap-gutter-sm font-body text-body-sm text-light-on-surface-variant">
            <span className="rounded-full bg-light-secondary-container/50 px-2.5 py-1 font-label text-label-md text-light-on-secondary-container">
              {quickAddPreviewAmount == null
                ? 'No amount detected'
                : isForeignQuickAdd && quickAddRateQuery.isLoading
                  ? 'Converting...'
                  : formatCurrency(quickAddPreviewAmount)}
              {isForeignQuickAdd && ` (${parsedAi.currency_code})`}
            </span>
            <span className="rounded-full bg-light-surface-container-low px-2.5 py-1 font-label text-label-md text-light-on-surface">
              {parsedAi.suggestedCategoryName || 'Uncategorized'} ({Math.round(parsedAi.confidence * 100)}% match)
            </span>
            <span className="rounded-full bg-light-surface-container-low px-2.5 py-1 font-label text-label-md text-light-on-surface-variant">
              {parsedAi.expense_date}
            </span>
            <span className="truncate text-light-on-surface-variant">"{parsedAi.description}"</span>
            {!defaultBankId && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 font-label text-label-md text-amber-800 ring-1 ring-inset ring-amber-100">
                Add a bank account first
              </span>
            )}
          </div>
        )}
      </section>
      )}

      {/* Mobile filter bar + category chips */}
      <div className="flex flex-col gap-gutter-sm lg:hidden">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-light-on-surface-variant"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Search expenses..."
            aria-label="Search expenses"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className={`${inputClass} h-11 pl-10`}
          />
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-4 font-label text-label-lg text-light-on-surface transition-colors active:bg-light-surface-container-low"
          >
            <SlidersHorizontal className="h-4 w-4 text-light-primary" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-light-primary px-1.5 font-label text-[11px] text-light-on-primary">
                {activeFilterCount}
              </span>
            )}
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto inline-flex h-10 items-center gap-1 rounded-full px-3 font-label text-label-md text-light-primary active:bg-light-surface-container-low"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all')
                setPage(1)
              }}
              className={cn(
                'h-9 shrink-0 rounded-full px-3.5 font-label text-label-md transition-colors',
                categoryFilter === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant'
              )}
            >
              All categories
            </button>
            {categories.map(([id, name]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setCategoryFilter(categoryFilter === id ? 'all' : id)
                  setPage(1)
                }}
                className={cn(
                  'h-9 shrink-0 rounded-full px-3.5 font-label text-label-md transition-colors',
                  categoryFilter === id
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant'
                )}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter strip */}
      <section
        aria-label="Filter expenses"
        className="hidden grid-cols-1 items-center gap-gutter-md sm:grid-cols-2 lg:grid lg:grid-cols-12"
      >
        <div className="relative flex items-center lg:col-span-4">
          <Search
            className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-light-on-surface-variant"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Search expenses..."
            aria-label="Search expenses"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className={`${inputClass} pl-10`}
          />
        </div>

        <div className="lg:col-span-2">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value)
              setPage(1)
            }}
            aria-label="Filter by category"
            className={inputClass}
          >
            <option value="all">All categories</option>
            {categories.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value)
              setPage(1)
            }}
            aria-label="From date"
            title="From date"
            className={inputClass}
          />
        </div>

        <div className="lg:col-span-2">
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value)
              setPage(1)
            }}
            aria-label="To date"
            title="To date"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm lg:col-span-2">
          <input
            type="number"
            placeholder="Min"
            value={minAmount}
            onChange={(e) => {
              setMinAmount(e.target.value)
              setPage(1)
            }}
            aria-label="Minimum amount"
            className={inputClass}
          />
          <input
            type="number"
            placeholder="Max"
            value={maxAmount}
            onChange={(e) => {
              setMaxAmount(e.target.value)
              setPage(1)
            }}
            aria-label="Maximum amount"
            className={inputClass}
          />
        </div>
      </section>

      <section aria-label="Filter by bank account" className="hidden lg:flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label htmlFor="accountFilter" className="font-label text-label-md text-light-on-surface-variant">
            Paid from
          </label>
          <select
            id="accountFilter"
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value)
              setPage(1)
            }}
            aria-label="Filter by bank account"
            className={`${inputClass} w-auto min-w-[220px]`}
          >
            <option value="all">All bank accounts</option>
            <option value="manual">Manual · no bank debit</option>
            {bankAccounts.map((account: any) => (
              <option key={account.id} value={account.id}>
                {account.display_name} · {account.bank_name} · {formatMaskedAccountNumber(account.account_number_masked)}
              </option>
            ))}
          </select>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-label text-label-md text-light-primary transition-colors duration-150 hover:bg-light-surface-container-low"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear filters
          </button>
        )}
      </section>

      {/* Mobile expense cards */}
      <div className="flex flex-col gap-gutter-sm lg:hidden" aria-label="Expenses list">
        {paginated.map((expense: any) => {
          const categoryName = expense.categories?.name || 'Uncategorized'
          const account = accountForExpense(expense)
          const paidFromLabel = expense.bank_transaction_id || expense.source === 'demo_bank'
            ? account?.bank_name || 'Bank account'
            : 'Manual · no bank debit'
          return (
            <article
              key={expense.id}
              className="flex items-center gap-3 rounded-2xl bg-light-surface-container-lowest p-3.5"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-secondary-container/60 font-headline text-title-md text-light-on-secondary-container">
                {categoryName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-label text-label-lg text-light-on-surface">
                  {(expense.description || 'No description').replace(/^\[Demo Bank\]\s*/i, '')}
                </p>
                <p className="mt-0.5 truncate font-body text-body-sm text-light-on-surface-variant">
                  {formatDate(expense.expense_date)} · {categoryName}
                </p>
                <p className="mt-0.5 truncate font-body text-xs text-light-on-surface-variant/90">
                  {paidFromLabel}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-headline text-title-md tabular-nums text-light-on-surface">
                  {formatCurrency(Number(expense.amount_base ?? expense.amount))}
                </span>
                {isViewingShared ? (
                  <span className="font-label text-label-md text-light-on-surface-variant">View only</span>
                ) : (
                  <div className="flex items-center gap-1">
                    <Link
                      to={`/expenses/${expense.id}/edit`}
                      aria-label={`Edit ${expense.description || 'expense'}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-light-on-surface-variant active:bg-light-surface-container-high"
                    >
                      <Pencil className="h-[18px] w-[18px]" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Delete this expense? Linked bank balance will be recalculated.')) {
                          deleteMutation.mutate(expense)
                        }
                      }}
                      aria-label={`Delete ${expense.description || 'expense'}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-light-on-surface-variant active:bg-light-error-container active:text-light-on-error-container"
                    >
                      <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          )
        })}

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-light-surface-container-lowest px-gutter-lg py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
              <Receipt className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="font-label text-label-lg text-light-on-surface">
              {hasActiveFilters ? 'No matching expenses' : 'No expenses yet'}
            </p>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
              {hasActiveFilters ? 'Try adjusting your filters.' : 'Add your first expense to get started.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className={`${secondaryBtnClass} mt-4 h-11`}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expenses table */}
      <section aria-label="Expenses list" className="flex flex-col">
        <div className="hidden w-full overflow-x-auto rounded-2xl bg-light-surface-container-lowest lg:block">
          <table className="w-full border-collapse text-left">
            <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                <th scope="col" className="px-gutter-lg py-3.5 font-label text-label-md font-bold text-light-on-surface">
                  Date
                </th>
                <th scope="col" className="px-gutter-lg py-3.5 font-label text-label-md font-bold text-light-on-surface">
                  Description
                </th>
                <th scope="col" className="px-gutter-lg py-3.5 font-label text-label-md font-bold text-light-on-surface">
                  Category
                </th>
                <th scope="col" className="px-gutter-lg py-3.5 font-label text-label-md font-bold text-light-on-surface">
                  Paid from
                </th>
                <th scope="col" className="px-gutter-lg py-3.5 text-right font-label text-label-md font-bold text-light-on-surface">
                  Amount
                </th>
                <th scope="col" className="px-gutter-lg py-3.5 text-right font-label text-label-md font-bold text-light-on-surface">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/25">
              {paginated.map((expense: any) => (
                <tr
                  key={expense.id}
                  className="transition-colors duration-150 hover:bg-light-surface-container-low/60"
                >
                  <td className="whitespace-nowrap px-gutter-lg py-4 font-body text-body-md tabular-nums text-light-on-surface-variant">
                    {formatDate(expense.expense_date)}
                  </td>
                  <td className="px-gutter-lg py-4 font-body text-body-md text-light-on-surface">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="font-label text-label-lg">{(expense.description || 'No description').replace(/^\[Demo Bank\]\s*/i, '')}</span>
                      {expense.source === 'demo_bank' && accountForExpense(expense)?.bank_name && (
                        <span
                          role="status"
                          className="inline-flex items-center gap-1.5 rounded-full bg-light-secondary-container/60 px-2.5 py-0.5 font-label text-label-md text-light-on-secondary-container"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-light-secondary" aria-hidden="true" />
                          {accountForExpense(expense).bank_name}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-gutter-lg py-4 font-body text-body-md text-light-on-surface-variant">
                    {expense.categories?.name || 'Uncategorized'}
                  </td>
                  <td className="px-gutter-lg py-4">
                    <BankAccountLabel
                      account={accountForExpense(expense)}
                      linked={Boolean(expense.bank_transaction_id) || expense.source === 'demo_bank'}
                    />
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-4 text-right font-headline text-title-md tabular-nums text-light-on-surface">
                    {formatCurrency(Number(expense.amount_base ?? expense.amount))}
                  </td>
                  <td className="px-gutter-lg py-4 text-right">
                    {isViewingShared ? (
                      <span className="font-label text-label-md text-light-on-surface-variant">View only</span>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-gutter-xs">
                        <Link
                          to={`/expenses/${expense.id}/edit`}
                          aria-label={`Edit ${expense.description || 'expense'}`}
                          className={`${iconBtnClass} hover:bg-light-surface-container-high hover:text-light-on-surface`}
                        >
                          <Pencil className="h-[18px] w-[18px]" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm('Delete this expense? Linked bank balance will be recalculated.')) {
                              deleteMutation.mutate(expense)
                            }
                          }}
                          aria-label={`Delete ${expense.description || 'expense'}`}
                          className={`${iconBtnClass} hover:bg-light-error-container hover:text-light-on-error-container`}
                        >
                          <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-gutter-lg py-14">
                    <div className="flex flex-col items-center justify-center text-center">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
                        <Receipt className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <p className="font-label text-label-lg text-light-on-surface">
                        {hasActiveFilters ? 'No matching expenses' : 'No expenses yet'}
                      </p>
                      <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                        {hasActiveFilters ? 'Try adjusting your filters.' : 'Add your first expense to get started.'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > 0 && (
          <div className="mt-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm font-body text-body-sm text-light-on-surface-variant">
            <span className="tabular-nums">
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-xs">
                Rows per page
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
                  aria-label="Rows per page"
                  className="rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-2 py-2 font-label text-label-md text-light-on-surface sm:py-1"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className={pagerBtnClass}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Prev
              </button>
              <span className="font-label text-label-md tabular-nums text-light-on-surface">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className={pagerBtnClass}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      <MobileBottomSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter expenses"
        description="Narrow expenses by category, bank account, date range, or amount."
        footer={
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={clearFilters}
              className={`${secondaryBtnClass} h-11 flex-1 px-4`}
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className={`${primaryBtnClass} h-11 flex-1 px-4`}
            >
              Show {filtered.length} {filtered.length === 1 ? 'expense' : 'expenses'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="mobileCategoryFilter" className="font-label text-label-md text-light-on-surface-variant">
              Category
            </label>
            <select
              id="mobileCategoryFilter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value)
                setPage(1)
              }}
              className={`${inputClass} h-12`}
            >
              <option value="all">All categories</option>
              {categories.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="mobileAccountFilter" className="font-label text-label-md text-light-on-surface-variant">
              Paid from
            </label>
            <select
              id="mobileAccountFilter"
              value={accountFilter}
              onChange={(e) => {
                setAccountFilter(e.target.value)
                setPage(1)
              }}
              className={`${inputClass} h-12`}
            >
              <option value="all">All bank accounts</option>
              <option value="manual">Manual · no bank debit</option>
              {bankAccounts.map((account: any) => (
                <option key={account.id} value={account.id}>
                  {account.display_name} · {account.bank_name} · {formatMaskedAccountNumber(account.account_number_masked)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mobileDateFrom" className="font-label text-label-md text-light-on-surface-variant">
                From date
              </label>
              <input
                id="mobileDateFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setPage(1)
                }}
                className={`${inputClass} h-12`}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mobileDateTo" className="font-label text-label-md text-light-on-surface-variant">
                To date
              </label>
              <input
                id="mobileDateTo"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setPage(1)
                }}
                className={`${inputClass} h-12`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mobileMinAmount" className="font-label text-label-md text-light-on-surface-variant">
                Min amount
              </label>
              <input
                id="mobileMinAmount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="0"
                value={minAmount}
                onChange={(e) => {
                  setMinAmount(e.target.value)
                  setPage(1)
                }}
                className={`${inputClass} h-12`}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mobileMaxAmount" className="font-label text-label-md text-light-on-surface-variant">
                Max amount
              </label>
              <input
                id="mobileMaxAmount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="Any"
                value={maxAmount}
                onChange={(e) => {
                  setMaxAmount(e.target.value)
                  setPage(1)
                }}
                className={`${inputClass} h-12`}
              />
            </div>
          </div>
        </div>
      </MobileBottomSheet>
    </div>
  )
}
