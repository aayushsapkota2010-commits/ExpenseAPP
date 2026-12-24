import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '../../shared/components/ui/input'
import { Label } from '../../shared/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../shared/components/ui/select'
import { useAuth } from '../../app/providers'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { supabase } from '../../lib/supabase/client'
import { demoBankProvider } from '../../lib/banking/demoBankProvider'
import { DEMO_BANKS } from '../../lib/banking/types'
import type { BankAccount, BankTransaction } from '../../lib/banking/types'
import { computeFinancialSummary } from '../../lib/banking/analytics'
import { formatCurrency, getDisplayCurrency } from '../../shared/utils/currency'
import { syncAllPendingImports, syncBankTransactionToExpense } from '../../lib/banking/sync'
import { checkBudgetAlerts } from '../../lib/notifications/budgetAlerts'
import { cn } from '../../shared/components/ui/button'
import { parseUpiSmsDump } from '../../lib/upi/parseUpiSms'
import { importUpiTransactions } from '../../lib/upi/importUpiTransactions'
import type { UpiSourceApp } from '../../lib/upi/types'
import { getBankLogo, getUpiLogo } from '../../shared/utils/brandLogos'
import BankAccountLabel from '../../shared/components/BankAccountLabel'

const TRANSACTION_PAGE_SIZES = [5, 8]
const DEFAULT_CATS = ['Income', 'Food & Dining', 'Bills & Utilities', 'Shopping', 'Transportation', 'Entertainment', 'Other']
const UPI_APPS: Array<{ id: UpiSourceApp; label: string; short: string; bg: string; fg: string }> = [
  { id: 'google_pay', label: 'Google Pay', short: 'G', bg: '#E8F0FE', fg: '#1A73E8' },
  { id: 'paytm', label: 'Paytm', short: 'Pm', bg: '#E6F9FE', fg: '#00A6D6' },
  { id: 'phonepe', label: 'PhonePe', short: 'Pe', bg: '#F1EAFA', fg: '#5F259F' },
  { id: 'bhim', label: 'BHIM', short: 'B', bg: '#EAF6EE', fg: '#118A4E' },
  { id: 'other', label: 'Other UPI', short: 'UPI', bg: '#F1F3F4', fg: '#475467' },
]

const BANK_BRANDS: Record<string, { short: string; bg: string; fg: string }> = {
  'HDFC Demo Bank': { short: 'H', bg: '#E6EEF7', fg: '#004C8F' },
  'SBI Demo Bank': { short: 'SBI', bg: '#EAF1FC', fg: '#2A6AC8' },
  'ICICI Demo Bank': { short: 'I', bg: '#FDEEE6', fg: '#E35F18' },
  'Axis Demo Bank': { short: 'A', bg: '#F5E9EE', fg: '#7A1F45' },
  'Kotak Demo Bank': { short: 'K', bg: '#FCEBEC', fg: '#D83A3F' },
  'UPI Imports': { short: 'UPI', bg: '#EEF6F2', fg: '#1F7A5A' },
}

function getBankBrand(name: string) {
  return BANK_BRANDS[name] || { short: name.slice(0, 1).toUpperCase() || 'B', bg: '#EEF2F6', fg: '#344054' }
}

function safeNumber(value: unknown) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function shortExternalId(value: unknown) {
  const text = String(value || '').trim()
  return text ? text.slice(0, 18) : 'manual'
}

function BrandMark({ short, bg, fg, size = 28 }: { short: string; bg: string; fg: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-label font-semibold"
      style={{ width: size, height: size, backgroundColor: bg, color: fg, fontSize: Math.max(9, Math.round(size * (short.length > 2 ? 0.34 : 0.42))) }}
    >
      {short}
    </span>
  )
}

function LogoMark({ name, upiId, size = 28 }: { name?: string; upiId?: string; size?: number }) {
  const logo = upiId ? getUpiLogo(upiId) : name ? getBankLogo(name) : null
  if (logo) {
    return (
      <img
        src={logo.src}
        alt={logo.alt}
        loading="lazy"
        className="shrink-0 rounded-md bg-white object-contain ring-1 ring-light-outline-variant/30"
        style={{ width: size, height: size, padding: Math.max(2, Math.round(size * 0.12)) }}
      />
    )
  }
  const brand = getBankBrand(name || (upiId ? 'UPI' : 'Bank'))
  return <BrandMark {...brand} size={size} />
}

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-lg py-2 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-md py-2 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const accountAction =
  'cursor-pointer rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-2.5 py-1 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high disabled:cursor-not-allowed disabled:opacity-60'
const accountActionGhost =
  'cursor-pointer rounded-full border border-light-outline-variant/40 bg-light-surface-container-lowest px-2.5 py-1 font-label text-label-md text-light-on-surface-variant transition-colors duration-150 hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-60'
const selectClass =
  'h-10 w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3 font-body text-body-md text-light-on-surface transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'
const filterClass =
  'rounded-full border border-light-outline-variant/50 bg-light-surface-container-low py-1.5 pl-3.5 pr-8 font-body text-body-sm text-light-on-surface transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary'
const inputClass =
  'rounded-xl border-light-outline-variant/50 bg-light-surface-container-lowest font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus-visible:border-light-primary focus-visible:ring-light-primary'

const STATUS_STYLE: Record<string, { badge: string; dot: string; label: string }> = {
  imported: {
    badge: 'border border-light-outline-variant/40 bg-light-surface-container-low text-light-on-surface',
    dot: 'bg-light-primary',
    label: 'Imported',
  },
  pending_review: {
    badge: 'border border-warning-container bg-warning-container text-on-warning-container',
    dot: 'bg-warning',
    label: 'Pending review',
  },
  excluded: {
    badge: 'border border-light-outline-variant/40 bg-light-surface-container-low text-light-on-surface-variant',
    dot: 'bg-light-outline',
    label: 'Excluded',
  },
  failed: {
    badge: 'border border-light-error-container bg-light-error-container text-light-on-error-container',
    dot: 'bg-light-error',
    label: 'Failed',
  },
}

export default function BankAccountsPage() {
  const { user } = useAuth()
  const { householdId } = useHousehold()
  const qc = useQueryClient()
  const userId = user?.id as string | undefined

  const [showAdd, setShowAdd] = useState(false)
  const [showTxn, setShowTxn] = useState(false)
  const [showUpi, setShowUpi] = useState(false)
  const [editingTxn, setEditingTxn] = useState<BankTransaction | null>(null)
  const [filter, setFilter] = useState({ q: '', type: 'all', category: 'all', account: 'all' })
  const [txnPage, setTxnPage] = useState(1)
  const [txnPageSize, setTxnPageSize] = useState(TRANSACTION_PAGE_SIZES[0])
  const [form, setForm] = useState<{ bankName: string; accountType: 'savings' | 'current'; displayName: string; openingBalance: string }>({ bankName: DEMO_BANKS[0].name, accountType: 'savings', displayName: '', openingBalance: '50000' })
  const [txnForm, setTxnForm] = useState({ accountId: '', description: '', merchantName: '', amount: '', txnType: 'DEBIT' as 'CREDIT' | 'DEBIT', categoryName: 'Food & Dining', txnDate: new Date().toISOString().slice(0, 10) })
  const [upiSms, setUpiSms] = useState('')
  const [upiTargetAccountId, setUpiTargetAccountId] = useState('')
  const [upiManual, setUpiManual] = useState({ sourceApp: 'google_pay' as UpiSourceApp, txnType: 'DEBIT' as 'CREDIT' | 'DEBIT', amount: '', txnDate: new Date().toISOString().slice(0, 10), payeeOrPayer: '', note: '', upiTxnId: '' })

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['bank-accounts', userId],
    enabled: !!userId,
    queryFn: () => demoBankProvider.listAccounts(userId!),
  })
  const visibleAccounts = useMemo(() => (accounts as BankAccount[]).filter((a) => a.bank_name !== 'UPI Imports'), [accounts])
  const { data: transactions = [] } = useQuery({
    queryKey: ['bank-transactions', userId],
    enabled: !!userId,
    queryFn: () => demoBankProvider.listTransactions(userId!),
  })
  const { data: imports = [] } = useQuery({
    queryKey: ['bank-imports', userId],
    enabled: !!userId,
    queryFn: () => demoBankProvider.listImports(userId!),
  })
  const { data: householdCategories = [] } = useQuery({
    queryKey: ['categories', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase.from('categories').select('id,name,sort_order').eq('household_id', householdId!).order('sort_order')
      return (data as Array<{ id: string; name: string }>) || []
    },
  })
  const categoryOptions = useMemo(() => {
    const names = Array.from(new Set([...(householdCategories as any[]).map((c) => c.name), ...DEFAULT_CATS]))
    return names.length ? names : DEFAULT_CATS
  }, [householdCategories])

  const balanceAccounts = visibleAccounts
  const summary = useMemo(() => computeFinancialSummary(transactions as any, balanceAccounts.reduce((s, a) => s + safeNumber(a.current_balance), 0)), [transactions, balanceAccounts])
  const importByTxn = useMemo(() => new Map((imports as any[]).map((i) => [i.bank_transaction_id, i])), [imports])
  const accountById = useMemo(
    () => new Map((accounts as BankAccount[]).map((account) => [account.id, account])),
    [accounts]
  )

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['bank-accounts'] }),
      qc.invalidateQueries({ queryKey: ['bank-transactions'] }),
      qc.invalidateQueries({ queryKey: ['bank-imports'] }),
      qc.invalidateQueries({ queryKey: ['dashboard'] }),
      qc.invalidateQueries({ queryKey: ['expenses'] }),
      qc.invalidateQueries({ queryKey: ['budgets'] }),
      qc.invalidateQueries({ queryKey: ['reports'] }),
    ])
  }

  const createAccount = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not authenticated')
      if (!form.displayName.trim()) throw new Error('Display name is required')
      const bal = Number(form.openingBalance)
      if (Number.isNaN(bal) || bal < 0) throw new Error('Opening balance must be 0 or more')
      return demoBankProvider.createDemoAccount({ userId, householdId, bankName: form.bankName, accountType: form.accountType, displayName: form.displayName, openingBalance: bal, currencyCode: 'INR' })
    },
    onSuccess: async () => { toast.success('Demo bank account connected'); setShowAdd(false); setForm((f) => ({ ...f, displayName: '' })); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to create account'),
  })

  const createTxn = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not authenticated')
      if (!txnForm.accountId) throw new Error('Select an account')
      const amount = Number(txnForm.amount)
      if (!amount || amount <= 0) throw new Error('Amount must be greater than 0')
      if (!txnForm.description.trim()) throw new Error('Description is required')
      const txn = await demoBankProvider.createTransaction({ userId, bankAccountId: txnForm.accountId, description: txnForm.description.trim(), merchantName: txnForm.merchantName.trim() || undefined, amount, txnType: txnForm.txnType, categoryName: txnForm.categoryName, txnDate: txnForm.txnDate })
      await syncBankTransactionToExpense(userId, txn)
      await checkBudgetAlerts(householdId)
      return txn
    },
    onSuccess: async () => { toast.success('Demo transaction added and synced'); setShowTxn(false); setTxnForm((f) => ({ ...f, description: '', merchantName: '', amount: '' })); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to add transaction'),
  })

  const updateTxn = useMutation({
    mutationFn: async () => {
      if (!userId || !editingTxn) throw new Error('No transaction selected')
      const amount = Number(txnForm.amount)
      if (!amount || amount <= 0) throw new Error('Amount must be greater than 0')
      const txn = await demoBankProvider.updateTransaction(userId, editingTxn.id, { description: txnForm.description.trim(), merchantName: txnForm.merchantName.trim() || undefined, amount, txnType: txnForm.txnType, categoryName: txnForm.categoryName, txnDate: txnForm.txnDate })
      // re-sync (idempotent upsert/update)
      await syncBankTransactionToExpense(userId, txn)
      await checkBudgetAlerts(householdId)
      return txn
    },
    onSuccess: async () => { toast.success('Transaction updated'); setEditingTxn(null); setShowTxn(false); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to update'),
  })

  const deleteTxn = useMutation({
    mutationFn: async (txn: BankTransaction) => { if (!userId) throw new Error('Not authenticated'); await demoBankProvider.deleteTransaction(userId, txn.id) },
    onSuccess: async () => { toast.success('Transaction deleted and balance recalculated'); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to delete'),
  })

  const deleteAccount = useMutation({
    mutationFn: async (id: string) => { if (!userId) return; await demoBankProvider.deleteAccount(userId, id) },
    onSuccess: async () => { toast.success('Demo account removed'); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to delete account'),
  })

  const generateDemo = useMutation({
    mutationFn: async ({ accountId, days }: { accountId: string; days: 30 | 90 | 180 }) => {
      if (!userId) throw new Error('Not authenticated')
      const count = await demoBankProvider.generateDemoTransactions(userId, accountId, days)
      await syncAllPendingImports(userId)
      await checkBudgetAlerts(householdId)
      return count
    },
    onSuccess: async (count) => { toast.success(`Generated ${count} demo transactions (duplicates safely skipped)`); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to generate'),
  })

  const resetDemo = useMutation({
    mutationFn: async (accountId: string) => { if (!userId) return; await demoBankProvider.resetAccountDemoData(userId, accountId) },
    onSuccess: async () => { toast.success('Demo data reset. Real/manual expenses were not deleted.'); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Failed to reset'),
  })

  const syncPending = useMutation({
    mutationFn: async () => {
      if (!userId) return { processed: 0, imported: 0 }
      const result = await syncAllPendingImports(userId)
      await checkBudgetAlerts(householdId)
      return result
    },
    onSuccess: async (r: any) => { toast.success(`Sync complete: ${r.imported}/${r.processed} imported`); await refresh() },
    onError: (e: any) => toast.error(e.message || 'Sync failed'),
  })

  const importUpi = useMutation({
    mutationFn: async (mode: 'sms' | 'manual') => {
      if (!userId) throw new Error('Not authenticated')
      if (!householdId) throw new Error('Create a household first so UPI expenses can be tracked')
      const accountId = upiTargetAccountId || (visibleAccounts[0] as any)?.id
      if (!accountId) throw new Error('Add/select a bank account first so the UPI transaction can update its balance')
      const items = mode === 'sms'
        ? parseUpiSmsDump(upiSms)
        : (() => {
            const amount = Number(upiManual.amount)
            if (!amount || amount <= 0) throw new Error('Amount must be greater than 0')
            return [{ sourceApp: upiManual.sourceApp, upiTxnId: upiManual.upiTxnId.trim() || undefined, amount, txnType: upiManual.txnType, txnDate: upiManual.txnDate, payeeOrPayer: upiManual.payeeOrPayer.trim() || undefined, note: upiManual.note.trim() || undefined }]
          })()
      if (!items.length) throw new Error('No valid UPI transactions found. Paste real SMS lines that include UPI, amount, and debit/credit.')
      const result = await importUpiTransactions({ userId, householdId, accountId, items })
      await checkBudgetAlerts(householdId)
      return result
    },
    onSuccess: async (r) => {
      toast.success(`UPI import: ${r.inserted} added, ${r.duplicates} duplicates skipped${r.failed ? `, ${r.failed} failed` : ''}`)
      if (r.errors[0]) toast.error(r.errors[0])
      setUpiSms(''); setUpiManual((m) => ({ ...m, amount: '', payeeOrPayer: '', note: '', upiTxnId: '' }))
      await refresh()
    },
    onError: (e: any) => toast.error(e.message || 'UPI import failed'),
  })

  const filtered = (transactions as BankTransaction[]).filter((t) => {
    const q = filter.q.toLowerCase().trim()
    const matchQ = !q || String(t.description || '').toLowerCase().includes(q) || String(t.merchant_name || '').toLowerCase().includes(q)
    const matchType = filter.type === 'all' || t.txn_type === filter.type
    const matchCat = filter.category === 'all' || (t.category_name || 'Other') === filter.category
    const matchAcc = filter.account === 'all' || t.bank_account_id === filter.account
    return matchQ && matchType && matchCat && matchAcc
  })

  const totalTxnPages = Math.max(1, Math.ceil(filtered.length / txnPageSize))
  const currentTxnPage = Math.min(txnPage, totalTxnPages)
  const paginatedTransactions = filtered.slice(
    (currentTxnPage - 1) * txnPageSize,
    currentTxnPage * txnPageSize
  )

  const openAddTxn = (accountId?: string) => {
    setEditingTxn(null)
    setTxnForm({ accountId: accountId || (visibleAccounts[0] as any)?.id || '', description: '', merchantName: '', amount: '', txnType: 'DEBIT', categoryName: 'Food & Dining', txnDate: new Date().toISOString().slice(0, 10) })
    setShowTxn(true)
  }

  const openUpiImport = () => {
    setUpiTargetAccountId((prev) => prev || (visibleAccounts[0] as any)?.id || '')
    setShowUpi(true)
  }
  const openEditTxn = (t: BankTransaction) => {
    setEditingTxn(t)
    setTxnForm({ accountId: t.bank_account_id, description: t.description, merchantName: t.merchant_name || '', amount: String(t.amount), txnType: t.txn_type, categoryName: t.category_name || 'Other', txnDate: t.txn_date })
    setShowTxn(true)
  }

  const statusBadge = (status: string) => {
    const style = STATUS_STYLE[status] || STATUS_STYLE.pending_review
    return (
      <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label text-label-md', style.badge)}>
        <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} aria-hidden="true" />
        {style.label}
      </span>
    )
  }

  return (
    <main className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <section aria-label="Page header" className="flex flex-col justify-between gap-gutter-md lg:flex-row lg:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-md text-light-on-surface">Bank Accounts</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest px-2.5 py-0.5 font-label text-label-md text-light-on-surface-variant">
              <ShieldCheck className="h-3.5 w-3.5 text-light-primary" aria-hidden="true" />
              Safe Mode
            </span>
          </div>
          <p className="text-pretty font-body text-body-sm text-light-on-surface-variant">
            Track money safely: demo bank simulation + consent-based UPI history import. No bank logins, UPI PINs, or OTPs.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-gutter-sm lg:flex-nowrap">
          <button type="button" onClick={() => syncPending.mutate()} disabled={syncPending.isPending || !accounts.length} className={cn(pillSecondary, 'whitespace-nowrap')}>
            <RefreshCw className={cn('h-4 w-4', syncPending.isPending && 'animate-spin')} aria-hidden="true" />
            Sync Pending
          </button>
          <button type="button" onClick={openUpiImport} className={cn(pillSecondary, 'whitespace-nowrap')}>
            <FileUp className="h-4 w-4" aria-hidden="true" />
            Import UPI History
          </button>
          <button type="button" onClick={() => setShowAdd(true)} className={cn(pillPrimary, 'whitespace-nowrap')}>
            <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
            Add Demo Bank Account
          </button>
        </div>
      </section>

      {/* Streamlined Safe Mode Notice */}
      <section aria-label="UPI safe import" className="flex flex-col justify-between gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest px-gutter-lg py-3.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-gutter-sm">
          <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-light-primary" aria-hidden="true" />
          <p className="text-pretty font-body text-body-sm text-light-on-surface-variant">
            <strong className="font-label text-label-lg text-light-on-surface">Real UPI import (safe mode):</strong>{' '}
            Paste your UPI SMS or statement lines. Data stays in your Supabase account with RLS; no UPI PIN is ever asked for.
          </p>
        </div>
        <button
          type="button"
          onClick={openUpiImport}
          className="inline-flex cursor-pointer shrink-0 items-center gap-1.5 whitespace-nowrap font-label text-label-lg text-light-primary transition-colors duration-150 hover:text-light-primary-container"
        >
          <FileUp className="h-4 w-4" aria-hidden="true" />
          Import UPI
        </button>
      </section>

      {/* 4-Column Account Telemetry Strip */}
      <section aria-label="Bank account summary" className="grid grid-cols-1 items-stretch gap-gutter-lg sm:grid-cols-2 lg:grid-cols-4">
        <article className="flex h-full flex-col justify-between gap-gutter-sm rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">Total bank balance</h2>
          <div>
            <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">{formatCurrency(summary.currentBalance)}</p>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">Across demo &amp; imported accounts</p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-sm rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">Monthly credits</h2>
          <div>
            <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">{formatCurrency(summary.totalMonthlyIncome)}</p>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">This month (actual)</p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-sm rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">Monthly debits</h2>
          <div>
            <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">{formatCurrency(summary.totalMonthlyExpenses)}</p>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">This month (actual)</p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-sm rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">Net savings</h2>
          <div>
            <p className={cn('font-headline text-headline-lg tabular-nums', summary.netMonthlySavings < 0 ? 'text-light-error' : 'text-light-on-surface')}>
              {formatCurrency(summary.netMonthlySavings)}
            </p>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
              {summary.netMonthlySavings >= 0 ? 'Income minus expenses' : 'Overspending this month'}
            </p>
          </div>
        </article>
      </section>

      {/* Connected Accounts & Demo Transactions Split */}
      <section aria-label="Connected accounts and recent transactions" className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        {/* Left: Connected Demo Accounts */}
        <div className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg lg:col-span-4">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Connected Demo Accounts</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">Fictional accounts owned by your user only.</p>
          </div>

          {isLoading && <div className="h-24 animate-pulse rounded-xl bg-light-surface-container-low" />}

          {!isLoading && accounts.length === 0 && (
            <div className="rounded-xl border border-dashed border-light-outline-variant/60 bg-light-surface-container-low/60 p-6 text-center">
              <Landmark className="mx-auto mb-2 h-8 w-8 text-light-outline" aria-hidden="true" />
              <p className="font-label text-label-lg text-light-on-surface">No demo bank accounts</p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                Add a fictional account to generate transactions and test syncing.
              </p>
            </div>
          )}

          {visibleAccounts.map((a) => {
            const isUpiTracker = a.bank_name === 'UPI Imports'
            return (
            <div key={a.id} className="flex flex-col gap-gutter-sm rounded-xl border border-light-outline-variant/40 p-gutter-md">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-gutter-sm">
                    <LogoMark name={a.bank_name} size={40} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-gutter-xs">
                        <h3 className="truncate font-title text-title-md text-light-on-surface">{a.display_name}</h3>
                        <span className="rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-2 py-0.5 font-label text-label-md text-light-on-surface-variant">
                          {isUpiTracker ? 'UPI' : 'DEMO'}
                        </span>
                      </div>
                      <p className="mt-0.5 font-body text-body-sm text-light-on-surface-variant">{a.bank_name}</p>
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-mono-md text-light-on-surface-variant">
                    {a.account_type} A� {a.account_number_masked}
                  </p>
                </div>
                <button
                  type="button"
                  className="flex h-8 w-8 cursor-pointer shrink-0 items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-error-container hover:text-light-on-error-container"
                  onClick={() => { if (confirm(isUpiTracker ? 'Delete this UPI import account and its imported transactions?' : 'Delete this demo account and its demo transactions?')) deleteAccount.mutate(a.id) }}
                  aria-label="Delete account"
                >
                  <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              </div>

              <p className="font-headline text-headline-md tabular-nums text-light-on-surface">
                {isUpiTracker ? 'Imported history' : formatCurrency(safeNumber(a.current_balance))}
              </p>

              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-light-primary" aria-hidden="true" />
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {isUpiTracker
                    ? 'Tracking account for imported UPI transactions (not a real balance)'
                    : <>Connected{a.last_synced_at ? ` A� Synced ${new Date(a.last_synced_at).toLocaleString()}` : ' (Demo)'}</>}
                </p>
              </div>

              {!isUpiTracker && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-light-outline-variant/25 pt-gutter-xs">
                <button type="button" className={accountAction} onClick={() => openAddTxn(a.id)}>+ Add Txn</button>
                <button type="button" className={accountActionGhost} onClick={() => generateDemo.mutate({ accountId: a.id, days: 30 })} disabled={generateDemo.isPending}>30d</button>
                <button type="button" className={accountActionGhost} onClick={() => generateDemo.mutate({ accountId: a.id, days: 90 })} disabled={generateDemo.isPending}>90d</button>
                <button type="button" className={accountActionGhost} onClick={() => generateDemo.mutate({ accountId: a.id, days: 180 })} disabled={generateDemo.isPending}>180d</button>
                <button
                  type="button"
                  className="ml-auto cursor-pointer rounded-full px-1.5 py-1 font-label text-label-md text-light-on-surface-variant transition-colors duration-150 hover:text-light-on-surface"
                  onClick={() => { if (confirm('Reset demo data for this account? This removes demo transactions/synced demo expenses but keeps manual expenses.')) resetDemo.mutate(a.id) }}
                >
                  Reset
                </button>
              </div>
              )}
            </div>
          )})}
        </div>

        {/* Right: Recent Demo Transactions */}
        <div className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Recent Demo Transactions</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Simulated and stored in your app database for testing.
              </p>
            </div>
              <button
                type="button"
                onClick={() => openAddTxn()}
                disabled={!visibleAccounts.length}
                className={cn(pillSecondary, 'shrink-0 whitespace-nowrap py-1.5')}
              >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Transaction
            </button>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <input
              type="search"
              placeholder="Search transactions..."
              aria-label="Search demo transactions"
              value={filter.q}
              onChange={(e) => { setFilter((f) => ({ ...f, q: e.target.value })); setTxnPage(1) }}
              className="min-w-[180px] flex-1 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-3.5 py-1.5 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
            <select
              value={filter.type}
              onChange={(e) => { setFilter((f) => ({ ...f, type: e.target.value })); setTxnPage(1) }}
              className={filterClass}
              aria-label="Filter by transaction type"
            >
              <option value="all">All types</option>
              <option value="CREDIT">Credit</option>
              <option value="DEBIT">Debit</option>
            </select>
            <select
              value={filter.category}
              onChange={(e) => { setFilter((f) => ({ ...f, category: e.target.value })); setTxnPage(1) }}
              className={filterClass}
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={filter.account}
              onChange={(e) => { setFilter((f) => ({ ...f, account: e.target.value })); setTxnPage(1) }}
              className={filterClass}
              aria-label="Filter by bank account"
            >
              <option value="all">All accounts</option>
              {accounts.map((a: BankAccount) => (
                <option key={a.id} value={a.id}>{a.display_name} · {a.bank_name}</option>
              ))}
            </select>
          </div>

          <div className="w-full overflow-x-auto rounded-xl bg-light-surface-container-lowest">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-light-outline-variant/40">
                  <th scope="col" className="whitespace-nowrap py-2.5 pr-3 font-label text-label-md text-light-on-surface-variant">Date</th>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Description</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Account</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Category</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Type</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Sync</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-label text-label-md text-light-on-surface-variant">Amount</th>
                  <th scope="col" className="whitespace-nowrap py-2.5 pl-3 text-right font-label text-label-md text-light-on-surface-variant">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25">
                {paginatedTransactions.map((t) => {
                  const imp: any = importByTxn.get(t.id)
                  return (
                    <tr key={t.id} className="transition-colors duration-150 hover:bg-light-surface-container-low/60">
                      <td className="whitespace-nowrap py-3 pr-3 font-body text-body-md tabular-nums text-light-on-surface-variant">{t.txn_date}</td>
                      <td className="px-3 py-3 text-light-on-surface">
                        <div className="flex flex-col">
                          <span className="font-label text-label-lg">{t.description}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {t.merchant_name || 'Demo merchant'} · {shortExternalId(t.external_txn_id)}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <BankAccountLabel account={accountById.get(t.bank_account_id) ?? null} linked />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-body text-body-md text-light-on-surface-variant">{t.category_name || 'Other'}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className="inline-flex items-center rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-2 py-0.5 font-label text-label-md text-light-on-surface-variant">
                          {t.txn_type}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">{statusBadge(imp?.import_status || 'pending_review')}</td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-3 py-3 text-right font-headline text-title-md tabular-nums',
                          t.txn_type === 'CREDIT' ? 'text-light-secondary' : 'text-light-on-surface'
                        )}
                      >
                        {t.txn_type === 'CREDIT' ? '+' : '-'}{formatCurrency(safeNumber(t.amount))}
                      </td>
                      <td className="whitespace-nowrap py-3 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-surface-container-high"
                            onClick={() => openEditTxn(t)}
                            aria-label="Edit transaction"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-error-container hover:text-light-on-error-container"
                            onClick={() => { if (confirm('Delete this demo transaction? Balance will be recalculated.')) deleteTxn.mutate(t) }}
                            aria-label="Delete transaction"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-14 text-center">
                      <p className="font-label text-label-lg text-light-on-surface">No transactions found</p>
                      <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                        Add a demo account and generate transactions to see activity here.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filtered.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm font-body text-body-sm text-light-on-surface-variant">
              <span className="tabular-nums">
                Showing {(currentTxnPage - 1) * txnPageSize + 1}–{Math.min(currentTxnPage * txnPageSize, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-gutter-sm">
                <label className="inline-flex items-center gap-gutter-xs">
                  Rows per page
                  <select
                    value={txnPageSize}
                    onChange={(e) => { setTxnPageSize(Number(e.target.value)); setTxnPage(1) }}
                    aria-label="Rows per page"
                    className={filterClass}
                  >
                    {TRANSACTION_PAGE_SIZES.map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setTxnPage((p) => Math.max(1, p - 1))}
                  disabled={currentTxnPage <= 1}
                  className={accountActionGhost}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Prev
                </button>
                <span className="font-label text-label-md tabular-nums text-light-on-surface">
                  Page {currentTxnPage} of {totalTxnPages}
                </span>
                <button
                  type="button"
                  onClick={() => setTxnPage((p) => Math.min(totalTxnPages, p + 1))}
                  disabled={currentTxnPage >= totalTxnPages}
                  className={accountActionGhost}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Add account modal */}
      {showAdd && (
        <Modal title="Add Demo Bank Account" onClose={() => setShowAdd(false)}>
          <div className="space-y-4">
            <div className="rounded-xl border border-warning-container bg-warning-container/40 px-3 py-2 font-body text-body-sm text-on-warning-container">
              Demo only. Do not enter real bank credentials. Account numbers are fictional.
            </div>
            <Field label="Demo bank">
              <Select value={form.bankName} onValueChange={(val) => setForm((f) => ({ ...f, bankName: val }))}>
                <SelectTrigger className="h-10 rounded-xl border-light-outline-variant/50 bg-light-surface-container-lowest">
                  <SelectValue placeholder="Select bank" />
                </SelectTrigger>
                <SelectContent>
                  {DEMO_BANKS.map((b) => (
                    <SelectItem key={b.id} value={b.name}>
                      <span className="flex items-center gap-2"><LogoMark name={b.name} size={28} /><span>{b.name}</span></span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Account type">
                <select value={form.accountType} onChange={(e) => setForm((f) => ({ ...f, accountType: e.target.value as any }))} className={selectClass}>
                  <option value="savings">Savings</option>
                  <option value="current">Current</option>
                </select>
              </Field>
              <Field label={`Initial demo balance (${getDisplayCurrency()})`}>
                <Input type="number" min="0" value={form.openingBalance} onChange={(e) => setForm((f) => ({ ...f, openingBalance: e.target.value }))} className={inputClass} />
              </Field>
            </div>
            <Field label="Display name">
              <Input value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} placeholder="e.g. My Salary Account" className={inputClass} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={pillSecondary} onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="button" className={pillPrimary} onClick={() => createAccount.mutate()} disabled={createAccount.isPending}>
                {createAccount.isPending ? 'Creating...' : 'Create Demo Account'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add/Edit txn modal */}
      {showTxn && (
        <Modal title={editingTxn ? 'Edit Demo Transaction' : 'Add Demo Transaction'} onClose={() => { setShowTxn(false); setEditingTxn(null) }}>
          <div className="space-y-4">
            <Field label="Account">
              <Select value={txnForm.accountId} onValueChange={(val) => setTxnForm((f) => ({ ...f, accountId: val }))} disabled={!!editingTxn}>
                <SelectTrigger className="h-10 rounded-xl border-light-outline-variant/50 bg-light-surface-container-lowest">
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {visibleAccounts.map((a: any) => (
                    <SelectItem key={a.id} value={a.id}>
                      <span className="flex items-center gap-2">
                        <LogoMark name={a.bank_name} size={28} />
                        <span className="truncate">{a.display_name}</span>
                        <span className="truncate text-slate-500">({a.bank_name})</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select value={txnForm.txnType} onChange={(e) => setTxnForm((f) => ({ ...f, txnType: e.target.value as any }))} className={selectClass}>
                  <option value="DEBIT">Debit (expense)</option>
                  <option value="CREDIT">Credit (income)</option>
                </select>
              </Field>
              <Field label={`Amount (${getDisplayCurrency()})`}>
                <Input type="number" min="1" value={txnForm.amount} onChange={(e) => setTxnForm((f) => ({ ...f, amount: e.target.value }))} className={inputClass} />
              </Field>
            </div>
            <Field label="Description">
              <Input value={txnForm.description} onChange={(e) => setTxnForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. Grocery purchase" className={inputClass} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Merchant">
                <Input value={txnForm.merchantName} onChange={(e) => setTxnForm((f) => ({ ...f, merchantName: e.target.value }))} placeholder="e.g. SuperMart" className={inputClass} />
              </Field>
              <Field label="Date">
                <Input type="date" value={txnForm.txnDate} onChange={(e) => setTxnForm((f) => ({ ...f, txnDate: e.target.value }))} className={inputClass} />
              </Field>
            </div>
            <Field label="Category">
              <select value={txnForm.categoryName} onChange={(e) => setTxnForm((f) => ({ ...f, categoryName: e.target.value }))} className={selectClass}>
                {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={pillSecondary} onClick={() => { setShowTxn(false); setEditingTxn(null) }}>Cancel</button>
              <button type="button" className={pillPrimary} onClick={() => (editingTxn ? updateTxn.mutate() : createTxn.mutate())} disabled={createTxn.isPending || updateTxn.isPending}>
                {(createTxn.isPending || updateTxn.isPending) ? 'Saving...' : (editingTxn ? 'Update Transaction' : 'Add Transaction')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* UPI import modal */}
      {showUpi && (
        <Modal title="Import UPI History (Safe)" onClose={() => setShowUpi(false)}>
          <div className="space-y-5">
            <div className="rounded-xl border border-warning-container bg-warning-container/40 px-3 py-2 font-body text-body-sm text-on-warning-container">
              Direct Google Pay/Paytm history access is not supported for third-party web apps. Paste UPI SMS/transaction messages you own, or add one manually. No UPI PIN, bank login, or OTP is collected.
            </div>

            <Field label="Apply to bank account">
              <Select value={upiTargetAccountId} onValueChange={(val) => setUpiTargetAccountId(val)}>
                <SelectTrigger className="h-10 rounded-xl border-light-outline-variant/50 bg-light-surface-container-lowest">
                  <SelectValue placeholder="Select bank account" />
                </SelectTrigger>
                <SelectContent>
                  {visibleAccounts.map((a: any) => (
                    <SelectItem key={a.id} value={a.id}>
                      <span className="flex items-center gap-2">
                        <LogoMark name={a.bank_name} size={28} />
                        <span className="truncate">{a.display_name}</span>
                        <span className="truncate text-slate-500">({a.bank_name})</span>
                        <span className="ml-auto tabular-nums text-slate-500">{formatCurrency(safeNumber(a.current_balance))}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="font-body text-body-sm text-light-on-surface-variant">The selected account balance will be updated by each imported UPI transaction.</p>
            </Field>

            <div className="space-y-2">
              <Label className="font-label text-label-md text-light-on-surface-variant">Paste UPI SMS / messages (one per line)</Label>
              <textarea
                value={upiSms}
                onChange={(e) => setUpiSms(e.target.value)}
                rows={5}
                className="w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest px-3 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                placeholder={'Rs.250.00 debited via UPI to Swiggy on 12-04-2026 Ref 123456789012\nINR 1200 credited to your account from Rahul via Google Pay on 10-04-2026'}
              />
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-body-sm text-light-on-surface-variant">We detect amount/date/debit-credit and dedupe by UPI ref/id.</p>
                <button type="button" className={cn(pillPrimary, 'px-gutter-md text-label-md')} onClick={() => importUpi.mutate('sms')} disabled={importUpi.isPending || !upiSms.trim()}>
                  {importUpi.isPending ? 'Importing...' : 'Import pasted SMS'}
                </button>
              </div>
            </div>

            <div className="border-t border-light-outline-variant/30 pt-4">
              <p className="mb-3 font-label text-label-lg text-light-on-surface">Or add a UPI transaction manually</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="App">
                  <Select value={upiManual.sourceApp} onValueChange={(val) => setUpiManual((f) => ({ ...f, sourceApp: val as UpiSourceApp }))}>
                    <SelectTrigger className="h-10 rounded-xl border-light-outline-variant/50 bg-light-surface-container-lowest">
                      <SelectValue placeholder="Select app" />
                    </SelectTrigger>
                    <SelectContent>
                      {UPI_APPS.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          <span className="flex items-center gap-2"><LogoMark upiId={a.id} size={28} /><span>{a.label}</span></span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Type">
                  <select value={upiManual.txnType} onChange={(e) => setUpiManual((f) => ({ ...f, txnType: e.target.value as any }))} className={selectClass}>
                    <option value="DEBIT">Paid (debit)</option>
                    <option value="CREDIT">Received (credit)</option>
                  </select>
                </Field>
                <Field label={`Amount (${getDisplayCurrency()})`}>
                  <Input type="number" min="1" value={upiManual.amount} onChange={(e) => setUpiManual((f) => ({ ...f, amount: e.target.value }))} className={inputClass} />
                </Field>
                <Field label="Date">
                  <Input type="date" value={upiManual.txnDate} onChange={(e) => setUpiManual((f) => ({ ...f, txnDate: e.target.value }))} className={inputClass} />
                </Field>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Field label="To/From">
                  <Input value={upiManual.payeeOrPayer} onChange={(e) => setUpiManual((f) => ({ ...f, payeeOrPayer: e.target.value }))} placeholder="Merchant or person" className={inputClass} />
                </Field>
                <Field label="UPI Ref/Txn ID (optional)">
                  <Input value={upiManual.upiTxnId} onChange={(e) => setUpiManual((f) => ({ ...f, upiTxnId: e.target.value }))} placeholder="For dedupe" className={inputClass} />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Note">
                  <Input value={upiManual.note} onChange={(e) => setUpiManual((f) => ({ ...f, note: e.target.value }))} placeholder="e.g. Lunch" className={inputClass} />
                </Field>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="button" className={pillSecondary} onClick={() => importUpi.mutate('manual')} disabled={importUpi.isPending}>
                  {importUpi.isPending ? 'Saving...' : 'Add UPI transaction'}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </main>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="font-label text-label-md text-light-on-surface-variant">{label}</Label>
      {children}
    </div>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">{title}</h2>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-full p-1 text-light-on-surface-variant transition-colors duration-150 hover:bg-light-surface-container-low hover:text-light-on-surface" aria-label="Close">
            <XCircle className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
