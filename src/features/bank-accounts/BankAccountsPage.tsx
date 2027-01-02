import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { XCircle } from 'lucide-react'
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
import { formatMaskedAccountNumber } from '../../shared/utils/bankAccounts'
import { isNativeApp } from '../../lib/native/platform'
import './bank-accounts-theme.css'

const NativeBankAccountsView = lazy(() => import('../native/views/NativeBankAccountsView'))
const TRANSACTION_PAGE_SIZES = [5, 10, 25]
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
        style={{ width: size, height: size, padding: Math.max(2, Math.round(size * 0.08)) }}
      />
    )
  }
  const brand = getBankBrand(name || (upiId ? 'UPI' : 'Bank'))
  return <BrandMark {...brand} size={size} />
}

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change disabled:cursor-not-allowed disabled:opacity-60'
const pillTertiary =
  'inline-flex cursor-pointer items-center justify-center gap-2 px-3 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change disabled:cursor-not-allowed disabled:opacity-60'
const accountAction =
  'inline-flex cursor-pointer items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-60'
const accountActionGhost =
  'cursor-pointer px-2.5 py-1 rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-60'
const selectClass =
  'h-10 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 font-body text-body-md text-light-on-surface transition-colors duration-state-change ease-state-change focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary'
const filterClass =
  'rounded border border-light-outline-variant bg-light-surface-container-lowest py-1.5 pl-2.5 pr-7 font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary'
const inputClass =
  'rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus-visible:border-light-primary focus-visible:ring-light-primary'

function Symbol({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('material-symbols-outlined text-[18px]', className)} aria-hidden="true">
      {name}
    </span>
  )
}

const STATUS_STYLE: Record<string, { badge: string; dot: string; label: string }> = {
  imported: {
    badge: 'bg-light-secondary-container text-light-on-secondary-container',
    dot: 'bg-light-secondary',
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
  const { householdId, household } = useHousehold()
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
      <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-label text-label-sm', style.badge)}>
        <span className={cn('w-1.5 h-1.5 rounded-full', style.dot)} aria-hidden="true" />
        {style.label}
      </span>
    )
  }

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-36" /></div>}>
        <NativeBankAccountsView
          isLoading={isLoading}
          currencyCode={household?.currency_code || (accounts[0] as BankAccount | undefined)?.currency_code || getDisplayCurrency()}
          accounts={accounts as BankAccount[]}
          visibleAccounts={visibleAccounts}
          categoryOptions={categoryOptions}
          summary={summary}
          importByTxn={importByTxn}
          accountById={accountById}
          filter={filter}
          setFilter={setFilter}
          txnPage={currentTxnPage}
          setTxnPage={setTxnPage}
          txnPageSize={txnPageSize}
          setTxnPageSize={setTxnPageSize}
          paginatedTransactions={paginatedTransactions}
          filteredCount={filtered.length}
          totalTxnPages={totalTxnPages}
          showAdd={showAdd}
          setShowAdd={setShowAdd}
          form={form}
          setForm={setForm}
          createAccountPending={createAccount.isPending}
          onCreateAccount={() => createAccount.mutate()}
          showTxn={showTxn}
          onShowTxnChange={(open) => {
            setShowTxn(open)
            if (!open) setEditingTxn(null)
          }}
          editingTxn={editingTxn}
          txnForm={txnForm}
          setTxnForm={setTxnForm}
          txnSaving={createTxn.isPending || updateTxn.isPending}
          onSaveTxn={() => (editingTxn ? updateTxn.mutate() : createTxn.mutate())}
          onOpenAddTxn={(accountId?: string) => openAddTxn(accountId)}
          onOpenEditTxn={(t: BankTransaction) => openEditTxn(t)}
          onDeleteTxn={(t: BankTransaction) => deleteTxn.mutate(t)}
          deleteTxnPending={deleteTxn.isPending}
          showUpi={showUpi}
          setShowUpi={setShowUpi}
          onOpenUpi={openUpiImport}
          upiTargetAccountId={upiTargetAccountId}
          setUpiTargetAccountId={setUpiTargetAccountId}
          upiSms={upiSms}
          setUpiSms={setUpiSms}
          upiManual={upiManual}
          setUpiManual={setUpiManual}
          onImportUpi={(mode: 'sms' | 'manual') => importUpi.mutate(mode)}
          upiPending={importUpi.isPending}
          onSyncPending={() => syncPending.mutate()}
          syncPending={syncPending.isPending}
          onDeleteAccount={(id: string) => deleteAccount.mutate(id)}
          deleteAccountPending={deleteAccount.isPending}
          onGenerateDemo={(accountId: string, days: 30 | 90 | 180) => generateDemo.mutate({ accountId, days })}
          generateDemoPending={generateDemo.isPending}
          onResetDemo={(accountId: string) => resetDemo.mutate(accountId)}
          resetDemoPending={resetDemo.isPending}
        />
      </Suspense>
    )
  }

  return (
    <div className="bank-accounts-design flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">Bank Accounts</h1>
            <span data-component-id="badge-success" data-component-type="badge" data-component-variant="success" role="status" className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container">
              <Symbol name="verified_user" className="text-[14px]" />
              <span className="font-label text-label-sm">Safe Mode</span>
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
            Demo bank simulation and consent-based UPI history import. No bank logins, UPI PINs, or OTPs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button data-component-id="button-tertiary" data-component-type="button" data-component-variant="tertiary" type="button" id="sync-pending-btn" onClick={() => syncPending.mutate()} disabled={syncPending.isPending || !accounts.length} className={cn(pillTertiary, 'whitespace-nowrap')}>
            <Symbol name="sync" className={cn(syncPending.isPending && 'animate-spin')} />
            <span className="font-label text-label-lg">Sync Pending</span>
          </button>
          <button data-component-id="button-secondary" data-component-type="button" data-component-variant="secondary" type="button" onClick={openUpiImport} className={cn(pillSecondary, 'whitespace-nowrap')}>
            <Symbol name="upload_file" />
            <span className="font-label text-label-lg">Import UPI</span>
          </button>
          <button data-component-id="button-with-icon" data-component-type="button" data-component-variant="with-icon" type="button" onClick={() => setShowAdd(true)} className={cn(pillPrimary, 'whitespace-nowrap')}>
            <Symbol name="add" />
            <span className="font-label text-label-lg">Add Demo Account</span>
          </button>
        </div>
      </header>

      <section aria-label="UPI import notice" className="bg-light-surface-container-low rounded-lg px-4 py-2.5 border border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Symbol name="shield_lock" className="text-[18px] text-light-secondary shrink-0" />
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            <strong className="font-title text-title-md text-light-on-surface">Real UPI import (safe mode):</strong> Paste UPI SMS or statement lines. Data stays in your Supabase account with RLS.
          </p>
        </div>
        <button
          type="button"
          onClick={openUpiImport}
          className="inline-flex items-center gap-1.5 font-label text-label-lg text-light-secondary hover:underline shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
        >
          <span>Import UPI</span>
          <Symbol name="arrow_forward" className="text-[16px]" />
        </button>
      </section>

      <section aria-label="Monthly cashflow summary" className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-light-outline-variant">
        <div className="px-5 py-3.5 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">Total bank balance</span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{formatCurrency(summary.currentBalance)}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">Across demo &amp; imported accounts</span>
        </div>

        <div className="px-5 py-3.5 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">Monthly credits</span>
          <span className="font-headline text-headline-lg text-light-secondary tabular-nums">{formatCurrency(summary.totalMonthlyIncome)}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">This month (actual)</span>
        </div>

        <div className="px-5 py-3.5 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">Monthly debits</span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{formatCurrency(summary.totalMonthlyExpenses)}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">This month (actual)</span>
        </div>

        <div className="px-5 py-3.5 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant">Net savings</span>
            {summary.netMonthlySavings < 0 && (
              <span data-component-id="badge-error" data-component-type="badge" data-component-variant="error" role="status" className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container">
                <span className="font-label text-label-sm">Overspending</span>
              </span>
            )}
          </div>
          <span className={cn('font-headline text-headline-lg tabular-nums', summary.netMonthlySavings < 0 ? 'text-light-error' : 'text-light-on-surface')}>
            {formatCurrency(summary.netMonthlySavings)}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">This month net position</span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section aria-label="Connected Demo Accounts" className="lg:col-span-4 flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-headline-md text-light-on-surface">Connected Demo Accounts</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">Fictional accounts owned by your user only.</p>
          </div>

          {isLoading && <div className="h-24 animate-pulse rounded-lg bg-light-surface-container-low" />}

          {!isLoading && accounts.length === 0 && (
            <div className="rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-low p-6 text-center">
              <Symbol name="account_balance" className="mx-auto mb-2 text-[32px] text-light-outline" />
              <p className="font-label text-label-lg text-light-on-surface">No demo bank accounts</p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                Add a fictional account to generate transactions and test syncing.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {visibleAccounts.map((a) => {
              const isUpiTracker = a.bank_name === 'UPI Imports'
              return (
                <article key={a.id} data-component-id="card-action" data-component-type="card" data-component-variant="action" className="bg-light-surface-container-lowest rounded-lg p-4 border border-light-outline-variant flex flex-col gap-3.5">
                  <header className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-md bg-light-surface-container flex items-center justify-center shrink-0">
                        <LogoMark name={a.bank_name} size={34} />
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate font-title text-title-lg text-light-on-surface">{a.display_name}</h3>
                          <span data-component-id="badge-status" data-component-type="badge" data-component-variant="status" role="status" className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant shrink-0">
                            <span className="font-label text-label-sm">{isUpiTracker ? 'UPI' : 'DEMO'}</span>
                          </span>
                        </div>
                        <p className="truncate font-mono text-mono-sm text-light-on-surface-variant">
                          {a.bank_name} · {a.account_type} · {a.account_number_masked}
                        </p>
                      </div>
                    </div>

                    <button
                      data-component-id="button-icon"
                      data-component-type="button"
                      data-component-variant="icon"
                      type="button"
                      aria-label={`Delete ${a.display_name}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change shrink-0 cursor-pointer"
                      onClick={() => { if (confirm(isUpiTracker ? 'Delete this UPI import account and its imported transactions?' : 'Delete this demo account and its demo transactions?')) deleteAccount.mutate(a.id) }}
                    >
                      <Symbol name="delete" />
                    </button>
                  </header>

                  <div className="flex flex-col gap-1">
                    <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                      {isUpiTracker ? 'Imported history' : formatCurrency(safeNumber(a.current_balance))}
                    </p>
                    <div className="flex items-center gap-2 text-light-on-surface-variant">
                      <span data-component-id="badge-dot" data-component-type="badge" data-component-variant="dot" role="status" aria-label="Connected" className="inline-block w-2 h-2 rounded-full bg-light-secondary shrink-0" />
                      <span className="font-body text-body-sm tabular-nums">
                        {isUpiTracker
                          ? 'Tracking imported UPI transactions'
                          : <>Connected{a.last_synced_at ? ` · Synced ${new Date(a.last_synced_at).toLocaleString()}` : ' (Demo)'}</>}
                      </span>
                    </div>
                  </div>

                  {!isUpiTracker && (
                    <footer className="flex flex-wrap items-center justify-between gap-1.5 pt-3 border-t border-light-outline-variant">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button type="button" className={accountAction} onClick={() => openAddTxn(a.id)}>
                          <Symbol name="add" className="text-[15px]" />
                          <span className="font-label text-label-md">Add Txn</span>
                        </button>
                        <button type="button" className={accountActionGhost} onClick={() => generateDemo.mutate({ accountId: a.id, days: 30 })} disabled={generateDemo.isPending}>
                          <span className="font-label text-label-md tabular-nums">30d</span>
                        </button>
                        <button type="button" className={accountActionGhost} onClick={() => generateDemo.mutate({ accountId: a.id, days: 90 })} disabled={generateDemo.isPending}>
                          <span className="font-label text-label-md tabular-nums">90d</span>
                        </button>
                        <button type="button" className={accountActionGhost} onClick={() => generateDemo.mutate({ accountId: a.id, days: 180 })} disabled={generateDemo.isPending}>
                          <span className="font-label text-label-md tabular-nums">180d</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className="cursor-pointer px-2.5 py-1 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change"
                        onClick={() => { if (confirm('Reset demo data for this account? This removes demo transactions/synced demo expenses but keeps manual expenses.')) resetDemo.mutate(a.id) }}
                      >
                        <span className="font-label text-label-md">Reset</span>
                      </button>
                    </footer>
                  )}
                </article>
              )
            })}
          </div>
        </section>

        <section aria-label="Recent Demo Transactions" className="lg:col-span-8 flex flex-col gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-headline-md text-light-on-surface">Recent Demo Transactions</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Simulated and stored in your app database for testing.</p>
            </div>
            <button
              data-component-id="button-secondary"
              data-component-type="button"
              data-component-variant="secondary"
              type="button"
              onClick={() => openAddTxn()}
              disabled={!visibleAccounts.length}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-light-secondary-container text-light-on-secondary-container hover:bg-light-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Symbol name="add" />
              <span className="font-label text-label-lg">Add Transaction</span>
            </button>
          </div>

          <div data-component-id="table-interactive" data-component-type="table" data-component-variant="interactive" className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant overflow-hidden">
            <div className="p-3 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2.5 bg-light-surface-container-low">
              <div className="relative flex-1 min-w-[180px]">
                <Symbol name="search" className="text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="txn-search"
                  type="search"
                  placeholder="Search transactions..."
                  aria-label="Search transactions"
                  value={filter.q}
                  onChange={(e) => { setFilter((f) => ({ ...f, q: e.target.value })); setTxnPage(1) }}
                  className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="filter-type"
                  value={filter.type}
                  onChange={(e) => { setFilter((f) => ({ ...f, type: e.target.value })); setTxnPage(1) }}
                  className={filterClass}
                  aria-label="Filter by type"
                >
                  <option value="all">All types</option>
                  <option value="DEBIT">Debit</option>
                  <option value="CREDIT">Credit</option>
                </select>

                <select
                  id="filter-category"
                  value={filter.category}
                  onChange={(e) => { setFilter((f) => ({ ...f, category: e.target.value })); setTxnPage(1) }}
                  className={filterClass}
                  aria-label="Filter by category"
                >
                  <option value="all">All categories</option>
                  {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>

                <select
                  id="filter-account"
                  value={filter.account}
                  onChange={(e) => { setFilter((f) => ({ ...f, account: e.target.value })); setTxnPage(1) }}
                  className={filterClass}
                  aria-label="Filter by account"
                >
                  <option value="all">All accounts</option>
                  {accounts.map((a: BankAccount) => (
                    <option key={a.id} value={a.id}>
                      {a.display_name} ({formatMaskedAccountNumber(a.account_number_masked)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="px-3.5 py-1.5 border-b border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface-variant lg:hidden">
              Scroll horizontally to view all columns
            </p>

            <div className="w-full max-w-full overflow-x-auto pb-1">
              <table className="w-full min-w-[960px] text-left border-collapse" aria-label="Recent demo transactions">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low [&>th]:whitespace-nowrap [&>th]:font-bold [&>th]:text-light-on-surface">
                    <th scope="col" aria-sort="descending" className="py-2.5 px-3">
                      <span className="font-label text-label-md">Date</span>
                    </th>
                    <th scope="col" aria-sort="none" className="py-2.5 px-3">
                      <span className="font-label text-label-md">Description</span>
                    </th>
                    <th scope="col" aria-sort="none" className="py-2.5 px-3">
                      <span className="font-label text-label-md">Account</span>
                    </th>
                    <th scope="col" aria-sort="none" className="py-2.5 px-3">
                      <span className="font-label text-label-md">Category</span>
                    </th>
                    <th scope="col" aria-sort="none" className="py-2.5 px-3 text-right">
                      <span className="font-label text-label-md">Amount</span>
                    </th>
                    <th scope="col" aria-sort="none" className="py-2.5 px-3 text-right">
                      <span className="font-label text-label-md">Sync</span>
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-right">
                      <span className="font-label text-label-md">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody id="txn-tbody" className="divide-y divide-light-outline-variant">
                  {paginatedTransactions.map((t) => {
                    const imp: any = importByTxn.get(t.id)
                    const acc = accountById.get(t.bank_account_id)
                    const masked = formatMaskedAccountNumber(acc?.account_number_masked)
                    const accountLabel = acc
                      ? `${acc.display_name} ··${masked.replace('•••• ', '')}`
                      : 'Manual'
                    return (
                      <tr
                        key={t.id}
                        data-type={t.txn_type}
                        data-category={t.category_name || 'Other'}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="py-2.5 px-3 text-light-on-surface-variant tabular-nums whitespace-nowrap">
                          <span className="font-body text-body-sm">{t.txn_date}</span>
                        </td>
                        <td className="py-2.5 px-3 min-w-0">
                          <div className="flex flex-col min-w-0">
                            <span className="font-title text-title-md text-light-on-surface break-words">{t.description}</span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant break-words">
                              {t.merchant_name || 'Demo merchant'} · {shortExternalId(t.external_txn_id)}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 min-w-0">
                          <div className="flex items-center gap-2 min-w-0" title={acc ? `${acc.display_name} · ${acc.bank_name} · ${masked}` : 'Manual transaction'}>
                            <span className="w-8 h-8 rounded-md bg-light-surface-container flex items-center justify-center shrink-0">
                              <LogoMark name={acc?.bank_name} size={28} />
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface break-words">{accountLabel}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-light-on-surface-variant whitespace-nowrap">
                          <span className="font-body text-body-sm">{t.category_name || 'Other'}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          <span className={cn('font-title text-title-md', t.txn_type === 'CREDIT' ? 'text-light-secondary' : 'text-light-on-surface')}>
                            {t.txn_type === 'CREDIT' ? '+' : '-'}{formatCurrency(safeNumber(t.amount))}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {statusBadge(imp?.import_status || 'pending_review')}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
                              onClick={() => openEditTxn(t)}
                              aria-label="Edit transaction"
                              title="Edit transaction"
                            >
                              <Symbol name="edit" className="text-[16px]" />
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
                              onClick={() => { if (confirm('Delete this demo transaction? Balance will be recalculated.')) deleteTxn.mutate(t) }}
                              aria-label="Delete transaction"
                              title="Delete transaction"
                            >
                              <Symbol name="delete" className="text-[16px]" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-14 text-center">
                        <Symbol name="receipt_long" className="mx-auto mb-2 text-[32px] text-light-outline" />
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
              <div className="px-3.5 py-2.5 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-low">
                <span id="txn-count" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  Showing {(currentTxnPage - 1) * txnPageSize + 1}–{Math.min(currentTxnPage * txnPageSize, filtered.length)} of {filtered.length}
                </span>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-body text-body-sm text-light-on-surface-variant">Rows per page</span>
                    <select
                      value={txnPageSize}
                      onChange={(e) => { setTxnPageSize(Number(e.target.value)); setTxnPage(1) }}
                      aria-label="Rows per page"
                      className="pl-2 pr-6 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                    >
                      {TRANSACTION_PAGE_SIZES.map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTxnPage((p) => Math.max(1, p - 1))}
                      disabled={currentTxnPage <= 1}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Symbol name="chevron_left" className="text-[16px]" />
                      <span className="font-label text-label-md">Prev</span>
                    </button>
                    <span className="font-label text-label-md text-light-on-surface tabular-nums px-1">
                      Page {currentTxnPage} of {totalTxnPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTxnPage((p) => Math.min(totalTxnPages, p + 1))}
                      disabled={currentTxnPage >= totalTxnPages}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span className="font-label text-label-md">Next</span>
                      <Symbol name="chevron_right" className="text-[16px]" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {showAdd && (
        <Modal title="Add Demo Bank Account" onClose={() => setShowAdd(false)}>
          <div className="space-y-4">
            <div className="rounded-lg border border-warning-container bg-warning-container/40 px-3 py-2 font-body text-body-sm text-on-warning-container">
              Demo only. Do not enter real bank credentials. Account numbers are fictional.
            </div>
            <Field label="Demo bank">
              <Select value={form.bankName} onValueChange={(val) => setForm((f) => ({ ...f, bankName: val }))}>
                <SelectTrigger className="h-10 rounded border-light-outline-variant/50 bg-light-surface-container-lowest">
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

      {showTxn && (
        <Modal title={editingTxn ? 'Edit Demo Transaction' : 'Add Demo Transaction'} onClose={() => { setShowTxn(false); setEditingTxn(null) }}>
          <div className="space-y-4">
            <Field label="Account">
              <Select value={txnForm.accountId} onValueChange={(val) => setTxnForm((f) => ({ ...f, accountId: val }))} disabled={!!editingTxn}>
                <SelectTrigger className="h-10 rounded border-light-outline-variant/50 bg-light-surface-container-lowest">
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

      {showUpi && (
        <Modal title="Import UPI History (Safe)" onClose={() => setShowUpi(false)}>
          <div className="space-y-5">
            <div className="rounded-lg border border-warning-container bg-warning-container/40 px-3 py-2 font-body text-body-sm text-on-warning-container">
              Direct Google Pay/Paytm history access is not supported for third-party web apps. Paste UPI SMS/transaction messages you own, or add one manually. No UPI PIN, bank login, or OTP is collected.
            </div>

            <Field label="Apply to bank account">
              <Select value={upiTargetAccountId} onValueChange={(val) => setUpiTargetAccountId(val)}>
                <SelectTrigger className="h-10 rounded border-light-outline-variant/50 bg-light-surface-container-lowest">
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
                className="w-full rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest px-3 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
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
                    <SelectTrigger className="h-10 rounded border-light-outline-variant/50 bg-light-surface-container-lowest">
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
    </div>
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
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-light-on-surface/40 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-light-outline-variant bg-light-surface-container-lowest p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-lg sm:p-6 sm:shadow-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-light-outline-variant sm:hidden" aria-hidden="true" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-surface-container-low hover:text-light-on-surface"
            aria-label="Close"
          >
            <XCircle className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
