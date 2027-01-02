import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { NatSkeleton, NatSymbol } from '../components'
import { NativeBottomSheet } from '../NativeBottomSheet'
import { formatCurrency } from '../../../shared/utils/currency'
import { formatMaskedAccountNumber } from '../../../shared/utils/bankAccounts'
import { getBankLogo, getUpiLogo } from '../../../shared/utils/brandLogos'
import { DEMO_BANKS } from '../../../lib/banking/types'
import type { BankAccount, BankTransaction, FinancialSummary } from '../../../lib/banking/types'
import type { UpiSourceApp } from '../../../lib/upi/types'

type FilterState = { q: string; type: string; category: string; account: string }
type AccountFormState = { bankName: string; accountType: 'savings' | 'current'; displayName: string; openingBalance: string }
type TxnFormState = { accountId: string; description: string; merchantName: string; amount: string; txnType: 'CREDIT' | 'DEBIT'; categoryName: string; txnDate: string }
type UpiManualState = { sourceApp: UpiSourceApp; txnType: 'CREDIT' | 'DEBIT'; amount: string; txnDate: string; payeeOrPayer: string; note: string; upiTxnId: string }

export interface NativeBankAccountsProps {
  isLoading: boolean
  currencyCode: string
  accounts: BankAccount[]
  visibleAccounts: BankAccount[]
  categoryOptions: string[]
  summary: FinancialSummary
  importByTxn: Map<string, any>
  accountById: Map<string, BankAccount>

  filter: FilterState
  setFilter: Dispatch<SetStateAction<FilterState>>
  txnPage: number
  setTxnPage: Dispatch<SetStateAction<number>>
  txnPageSize: number
  setTxnPageSize: Dispatch<SetStateAction<number>>
  paginatedTransactions: BankTransaction[]
  filteredCount: number
  totalTxnPages: number

  showAdd: boolean
  setShowAdd: (open: boolean) => void
  form: AccountFormState
  setForm: Dispatch<SetStateAction<AccountFormState>>
  createAccountPending: boolean
  onCreateAccount: () => void

  showTxn: boolean
  onShowTxnChange: (open: boolean) => void
  editingTxn: BankTransaction | null
  txnForm: TxnFormState
  setTxnForm: Dispatch<SetStateAction<TxnFormState>>
  txnSaving: boolean
  onSaveTxn: () => void
  onOpenAddTxn: (accountId?: string) => void
  onOpenEditTxn: (txn: BankTransaction) => void
  onDeleteTxn: (txn: BankTransaction) => void
  deleteTxnPending: boolean

  showUpi: boolean
  setShowUpi: (open: boolean) => void
  onOpenUpi: () => void
  upiTargetAccountId: string
  setUpiTargetAccountId: (id: string) => void
  upiSms: string
  setUpiSms: (value: string) => void
  upiManual: UpiManualState
  setUpiManual: Dispatch<SetStateAction<UpiManualState>>
  onImportUpi: (mode: 'sms' | 'manual') => void
  upiPending: boolean

  onSyncPending: () => void
  syncPending: boolean
  onDeleteAccount: (id: string) => void
  deleteAccountPending: boolean
  onGenerateDemo: (accountId: string, days: 30 | 90 | 180) => void
  generateDemoPending: boolean
  onResetDemo: (accountId: string) => void
  resetDemoPending: boolean
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PAGE_SIZES = [5, 10, 25]
const UPI_APP_OPTIONS: Array<{ id: UpiSourceApp; label: string }> = [
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'bhim', label: 'BHIM' },
  { id: 'other', label: 'Other UPI' },
]

const BANK_PICKER_OPTIONS = DEMO_BANKS.map((b) => ({ value: b.name, label: b.name }))
const UPI_PICKER_OPTIONS = UPI_APP_OPTIONS.map((a) => ({ value: a.id, label: a.label }))

function safeNumber(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function formatShortDate(isoDate: string) {
  const [, month, day] = String(isoDate || '').slice(0, 10).split('-').map(Number)
  if (!month || !day || month < 1 || month > 12) return isoDate || ''
  return `${SHORT_MONTHS[month - 1]} ${day}`
}

function formatSyncDate(isoTimestamp?: string | null) {
  if (!isoTimestamp) return ''
  const d = new Date(isoTimestamp)
  if (Number.isNaN(d.getTime())) return formatShortDate(isoTimestamp)
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`
}

function formatBankMoney(amount: number, currencyCode?: string) {
  const code = String(currencyCode || 'INR').toUpperCase()
  if (code === 'INR') {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount)
  }
  return formatCurrency(amount, code)
}

const labelMd = "font-['Geist',sans-serif] font-semibold text-[12px] leading-[16px] tracking-[0.2px]"
const labelLg = "font-['Geist',sans-serif] font-semibold text-[14px] leading-[20px]"
const bodySm = "font-['Geist',sans-serif] font-normal text-[13px] leading-[18px]"
const titleMd = "font-['Geist',sans-serif] font-semibold text-[16px] leading-[22px]"
const headlineMd = "font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px]"
const headlineSm = "font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px]"
const monoMd = "font-['Space_Mono',monospace] font-normal text-[13px] leading-[18px]"

const inputClass =
  "w-full rounded-[12px] border border-[#BEC9C2]/60 bg-[#F1F4F0] px-3.5 py-2.5 font-['Geist',sans-serif] text-[14px] leading-[20px] text-[#181C1A] placeholder:text-[#3F4944]/60 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E] focus:bg-white"
const inlineFont = { fontFamily: "'Geist', sans-serif" }

function PaytmMark() {
  return (
    <svg width="26" height="12" viewBox="0 0 64 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M4.2 16.5V5.5H9.1C11.7 5.5 13.4 6.9 13.4 9.1C13.4 11.4 11.7 12.8 9.1 12.8H6.8V16.5H4.2ZM6.8 10.6H8.8C10.1 10.6 10.8 10 10.8 9.1C10.8 8.2 10.1 7.6 8.8 7.6H6.8V10.6Z" fill="#002E6E" />
      <path d="M16.9 16.7C15.1 16.7 14 15.6 14 14.1C14 12.4 15.4 11.5 17.8 11.3L19.6 11.1V10.7C19.6 9.8 19 9.3 18 9.3C17.1 9.3 16.5 9.7 16.3 10.4L14.2 10C14.6 8.4 16 7.4 18.1 7.4C20.6 7.4 22 8.6 22 10.9V16.5H19.7V15.4C19.1 16.2 18.1 16.7 16.9 16.7ZM17.6 14.9C18.8 14.9 19.6 14.1 19.6 13V12.6L18.1 12.8C17 12.9 16.4 13.3 16.4 14C16.4 14.5 16.9 14.9 17.6 14.9Z" fill="#002E6E" />
      <path d="M24.8 19.5L26 16.3L22.7 7.6H25.3L27.3 13.4L29.2 7.6H31.8L27.3 19.5H24.8Z" fill="#002E6E" />
      <path d="M35.5 16.6C33.8 16.6 32.9 15.7 32.9 14V9.6H31.5V7.6H32.9V5.4H35.4V7.6H37.4V9.6H35.4V13.7C35.4 14.4 35.8 14.7 36.5 14.7C36.9 14.7 37.2 14.6 37.4 14.5V16.4C37 16.5 36.3 16.6 35.5 16.6Z" fill="#00BAF2" />
      <path d="M38.8 16.5V7.6H41.2V8.8C41.8 7.9 42.7 7.4 43.9 7.4C45.1 7.4 46 7.9 46.5 8.9C47.2 7.9 48.2 7.4 49.5 7.4C51.4 7.4 52.6 8.6 52.6 10.7V16.5H50.1V11.2C50.1 10 49.5 9.4 48.5 9.4C47.5 9.4 46.9 10.1 46.9 11.3V16.5H44.4V11.2C44.4 10 43.8 9.4 42.8 9.4C41.8 9.4 41.2 10.1 41.2 11.3V16.5H38.8Z" fill="#00BAF2" />
    </svg>
  )
}

const STATUS_BADGE: Record<string, { label: string; dot: string; cls: string }> = {
  imported: { label: 'Imported', dot: 'bg-[#0F766E]', cls: 'bg-[#F1F4F0] border-[#BEC9C2]/40 text-[#181C1A]' },
  pending_review: { label: 'Pending review', dot: 'bg-[#B45309]', cls: 'bg-[#FEF3C7] border-[#B45309]/30 text-[#78350F]' },
  excluded: { label: 'Excluded', dot: 'bg-[#6F7973]', cls: 'bg-[#F1F4F0] border-[#BEC9C2]/40 text-[#3F4944]' },
  failed: { label: 'Failed', dot: 'bg-[#BA1A1A]', cls: 'bg-[#FFDAD6] border-[#BA1A1A]/30 text-[#93000A]' },
}

function txnVisual(t: BankTransaction) {
  const hay = `${t.description || ''} ${t.merchant_name || ''}`.toLowerCase()
  const cat = String(t.category_name || '').toLowerCase()
  if (hay.includes('paytm')) return { kind: 'paytm' as const }
  if (cat.includes('transport') || /auto fare|auto rickshaw|\bcab\b|uber|\bola\b|metro|fuel|taxi/.test(hay)) {
    return { kind: 'icon' as const, icon: 'directions_car', tile: 'bg-[#FEF3C7]/75 border-[#B45309]/25 text-[#78350F]' }
  }
  if (cat.includes('food') || cat.includes('dining') || /swiggy|zomato|grocery|restaurant|cafe|coffee|lunch|dinner/.test(hay)) {
    return { kind: 'icon' as const, icon: 'restaurant', tile: 'bg-[#6CF8BB]/45 border-[#0F766E]/25 text-[#0F766E]' }
  }
  if (cat.includes('shop') || /amazon|flipkart|shopping/.test(hay)) {
    return { kind: 'icon' as const, icon: 'shopping_bag', tile: 'bg-[#6CF8BB]/45 border-[#0F766E]/25 text-[#0F766E]' }
  }
  return { kind: 'icon' as const, icon: 'account_balance', tile: 'bg-[#6CF8BB]/45 border-[#0F766E]/25 text-[#0F766E]' }
}

function txnSourceLabel(t: BankTransaction, account?: BankAccount) {
  const hay = `${t.description || ''} ${t.merchant_name || ''}`.toLowerCase()
  if (hay.includes('paytm')) return 'Paytm UPI'
  if (account && account.bank_name !== 'UPI Imports') {
    return account.bank_name.replace(/\s+Bank$/i, '')
  }
  return t.category_name || account?.bank_name || 'Other'
}

const BANK_FALLBACK_BRAND: Record<string, { short: string; bg: string; fg: string }> = {
  'HDFC Demo Bank': { short: 'H', bg: '#E6EEF7', fg: '#004C8F' },
  'SBI Demo Bank': { short: 'SBI', bg: '#EAF1FC', fg: '#2A6AC8' },
  'ICICI Demo Bank': { short: 'I', bg: '#FDEEE6', fg: '#E35F18' },
  'Axis Demo Bank': { short: 'A', bg: '#F5E9EE', fg: '#7A1F45' },
  'Kotak Demo Bank': { short: 'K', bg: '#FCEBEC', fg: '#D83A3F' },
}

function BankLogoMark({ name, size = 32 }: { name: string; size?: number }) {
  const logo = getBankLogo(name)
  if (logo) {
    return (
      <img
        src={logo.src}
        alt={logo.alt}
        className="shrink-0 rounded-[8px] bg-white object-contain ring-1 ring-[#BEC9C2]/40"
        style={{ width: size, height: size, padding: Math.max(2, Math.round(size * 0.08)) }}
      />
    )
  }
  const brand = BANK_FALLBACK_BRAND[name] || { short: (name || 'B').slice(0, 1).toUpperCase(), bg: '#EEF2F6', fg: '#344054' }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-[8px] font-semibold"
      style={{ width: size, height: size, backgroundColor: brand.bg, color: brand.fg, fontSize: Math.max(9, Math.round(size * (brand.short.length > 2 ? 0.34 : 0.42))) }}
    >
      {brand.short}
    </span>
  )
}

function UpiLogoMark({ id, size = 32 }: { id: string; size?: number }) {
  const logo = getUpiLogo(id)
  if (logo) {
    return (
      <img
        src={logo.src}
        alt={logo.alt}
        className="shrink-0 rounded-[8px] bg-white object-contain ring-1 ring-[#BEC9C2]/40"
        style={{ width: size, height: size, padding: Math.max(2, Math.round(size * 0.08)) }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-[8px] font-semibold"
      style={{ width: size, height: size, backgroundColor: '#F1F3F4', color: '#475467', fontSize: Math.max(9, Math.round(size * 0.34)) }}
    >
      UPI
    </span>
  )
}

function LogoPicker({
  label,
  buttonAriaLabel,
  listId,
  listAriaLabel,
  value,
  options,
  onChange,
  renderLogo,
  hiddenName,
  className = '',
}: {
  label: string
  buttonAriaLabel: string
  listId: string
  listAriaLabel: string
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
  renderLogo: (value: string, size: number) => ReactNode
  hiddenName?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const selected = options.find((o) => o.value === value) || options[0]

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      setOpen(false)
    }
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node | null)) setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open])

  return (
    <div
      ref={containerRef}
      className={`flex flex-col gap-1.5 font-['Geist',sans-serif] ${className}`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <span className={`${labelMd} text-[#181C1A]`}>{label}</span>
      <button
        type="button"
        aria-label={buttonAriaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        style={inlineFont}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 rounded-[12px] border border-[#BEC9C2]/60 bg-[#F1F4F0] px-3 py-2 text-left focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
      >
        {renderLogo(selected.value, 32)}
        <span className={`${labelLg} flex-1 min-w-0 truncate text-[#181C1A]`}>{selected.label}</span>
        <NatSymbol name="expand_more" size={20} className={`text-[#3F4944] transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={listAriaLabel}
          className="flex flex-col gap-1 rounded-[12px] border border-[#BEC9C2]/60 bg-white p-1.5"
        >
          {options.map((o) => {
            const active = o.value === selected.value
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={active}
                style={inlineFont}
                onClick={() => {
                  onChange(o.value)
                  setOpen(false)
                }}
                className={`w-full flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors ${active ? 'bg-[#F1F4F0]' : 'hover:bg-[#F1F4F0]/60'}`}
              >
                {renderLogo(o.value, 36)}
                <span className={`${labelLg} flex-1 min-w-0 text-[#181C1A]`}>{o.label}</span>
                {active && <NatSymbol name="check" size={18} className="text-[#0F766E]" filled />}
              </button>
            )
          })}
        </div>
      )}
      {hiddenName && <input type="hidden" name={hiddenName} value={selected.value} />}
    </div>
  )
}

export default function NativeBankAccountsView(props: NativeBankAccountsProps) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [manageAccount, setManageAccount] = useState<BankAccount | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<BankAccount | null>(null)
  const [selectedTxn, setSelectedTxn] = useState<BankTransaction | null>(null)
  const [confirmDeleteTxn, setConfirmDeleteTxn] = useState(false)

  const currencyCode = props.currencyCode || 'INR'
  const currencyLabel = currencyCode.toUpperCase()
  const summary = props.summary

  const activeFilterCount = [
    props.filter.type !== 'all',
    props.filter.category !== 'all',
    props.filter.account !== 'all',
  ].filter(Boolean).length
  const hasAnyFilter = Boolean(props.filter.q.trim() || activeFilterCount > 0)

  const openManage = (a: BankAccount) => {
    setManageAccount(a)
    setConfirmReset(false)
  }

  const openTxnDetails = (t: BankTransaction) => {
    setSelectedTxn(t)
    setConfirmDeleteTxn(false)
  }

  const clearAllFilters = () => {
    props.setFilter({ q: '', type: 'all', category: 'all', account: 'all' })
    props.setTxnPage(1)
  }

  const clearDropdownFilters = () => {
    props.setFilter((f) => ({ ...f, type: 'all', category: 'all', account: 'all' }))
    props.setTxnPage(1)
  }

  return (
    <div className="flex flex-col gap-4 font-['Geist',sans-serif] text-[#181C1A]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className={`${headlineMd} text-[#181C1A]`}>Bank Accounts</h1>
            <span className={`${labelMd} inline-flex items-center gap-1 rounded-full bg-white border border-[#BEC9C2]/40 px-2.5 py-0.5 text-[#3F4944] shrink-0`}>
              <NatSymbol name="verified_user" size={14} className="text-[#0F766E]" />
              <span>Safe Mode</span>
            </span>
          </div>
        </div>
      </div>

      <section aria-label="Account actions" className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => props.setShowAdd(true)}
          className={`${labelLg} w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F766E] text-white py-2.5 hover:bg-[#115E59] transition-colors duration-state-change`}
        >
          <NatSymbol name="add" size={18} />
          <span>Add Demo Bank Account</span>
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={props.onSyncPending}
            disabled={props.syncPending || !props.accounts.length}
            className={`${labelMd} inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 text-[#181C1A] py-2 hover:bg-[#E6E9E5] disabled:opacity-50 transition-colors duration-state-change`}
          >
            <NatSymbol name="sync" size={16} className={props.syncPending ? 'animate-spin' : undefined} />
            <span>Sync Pending</span>
          </button>
          <button
            type="button"
            onClick={props.onOpenUpi}
            className={`${labelMd} inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 text-[#181C1A] py-2 hover:bg-[#E6E9E5] transition-colors duration-state-change`}
          >
            <NatSymbol name="upload_file" size={16} />
            <span>Import UPI</span>
          </button>
        </div>
      </section>

      <section aria-label="Bank account summary" className="grid grid-cols-2 gap-3">
        <article className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-3.5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className={`${labelMd} text-[#3F4944]`}>Total balance</h2>
            <span className="w-7 h-7 rounded-full bg-[#F1F4F0] flex items-center justify-center text-[#0F766E] shrink-0">
              <NatSymbol name="account_balance" size={16} />
            </span>
          </div>
          <p className={`${headlineMd} text-[#181C1A] tabular-nums`}>{formatBankMoney(summary.currentBalance, currencyCode)}</p>
        </article>

        <article className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-3.5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className={`${labelMd} text-[#3F4944]`}>Net savings</h2>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${summary.netMonthlySavings < 0 ? 'bg-[#FFDAD6]/60 text-[#BA1A1A]' : 'bg-[#F1F4F0] text-[#0F766E]'}`}>
              <NatSymbol name={summary.netMonthlySavings < 0 ? 'trending_down' : 'trending_up'} size={16} />
            </span>
          </div>
          <p className={`${headlineMd} tabular-nums ${summary.netMonthlySavings < 0 ? 'text-[#BA1A1A]' : 'text-[#181C1A]'}`}>
            {formatBankMoney(summary.netMonthlySavings, currencyCode)}
          </p>
        </article>

        <article className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-3.5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className={`${labelMd} text-[#3F4944]`}>Monthly credits</h2>
            <span className="w-7 h-7 rounded-full bg-[#F1F4F0] flex items-center justify-center text-[#0F766E] shrink-0">
              <NatSymbol name="south_west" size={16} />
            </span>
          </div>
          <p className={`${headlineMd} text-[#181C1A] tabular-nums`}>{formatBankMoney(summary.totalMonthlyIncome, currencyCode)}</p>
        </article>

        <article className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-3.5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className={`${labelMd} text-[#3F4944]`}>Monthly debits</h2>
            <span className="w-7 h-7 rounded-full bg-[#F1F4F0] flex items-center justify-center text-[#3F4944] shrink-0">
              <NatSymbol name="north_east" size={16} />
            </span>
          </div>
          <p className={`${headlineMd} text-[#181C1A] tabular-nums`}>{formatBankMoney(summary.totalMonthlyExpenses, currencyCode)}</p>
        </article>
      </section>

      <section aria-label="Connected demo accounts" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className={`${headlineSm} text-[#181C1A]`}>Connected Accounts</h2>
          <span className={`${monoMd} text-[#3F4944] shrink-0`}>{props.accounts.length} linked</span>
        </div>

        {props.isLoading ? (
          <>
            <NatSkeleton className="h-28 w-full rounded-[16px]" />
            <NatSkeleton className="h-28 w-full rounded-[16px]" />
          </>
        ) : props.accounts.length === 0 ? (
          <div className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#F1F4F0] text-[#3F4944] flex items-center justify-center">
              <NatSymbol name="account_balance" size={24} />
            </div>
            <h3 className={`${headlineSm} text-[#181C1A]`}>No demo bank accounts</h3>
            <p className={`${bodySm} text-[#3F4944]`}>Add a fictional account to generate transactions and test syncing.</p>
            <button
              type="button"
              onClick={() => props.setShowAdd(true)}
              className={`${labelMd} inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] text-white px-4 py-2.5 hover:bg-[#115E59] transition-colors duration-state-change`}
            >
              <NatSymbol name="add" size={16} />
              <span>Add Demo Bank Account</span>
            </button>
          </div>
        ) : (
          props.accounts.map((a) => (
            <article key={a.id} className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openManage(a)}
                  aria-label={`Manage ${a.display_name}`}
                  className="min-w-0 text-left flex-1 rounded-[8px] focus:outline-none"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className={`${titleMd} text-[#181C1A] min-w-0 truncate`}>{a.display_name}</h3>
                    <span className={`${labelMd} rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 px-2 py-0.5 text-[#3F4944] shrink-0`}>
                      {a.provider_name || 'DEMO'}
                    </span>
                  </div>
                  <p className={`${monoMd} text-[#3F4944] mt-0.5 break-words`}>
                    {a.bank_name} · {a.account_type} · {a.account_number_masked}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${a.display_name}`}
                  onClick={() => setDeleteAccountTarget(a)}
                  className="w-8 h-8 rounded-full text-[#3F4944] hover:bg-[#FFDAD6] hover:text-[#93000A] flex items-center justify-center shrink-0 transition-colors duration-state-change"
                >
                  <NatSymbol name="delete" size={18} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => openManage(a)}
                aria-label={`View balance and options for ${a.display_name}`}
                className="w-full flex items-baseline justify-between gap-2 text-left"
              >
                <span className={`${headlineMd} text-[#181C1A] tabular-nums min-w-0`}>
                  {formatBankMoney(safeNumber(a.current_balance), currencyCode)}
                </span>
                <span className={`${bodySm} inline-flex items-center gap-1 text-[#3F4944] shrink-0`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
                  <span>{a.last_synced_at ? `Synced ${formatSyncDate(a.last_synced_at)}` : 'Connected'}</span>
                </span>
              </button>
            </article>
          ))
        )}
      </section>

      <section aria-label="Recent demo transactions" className="bg-white border border-[#BEC9C2]/40 rounded-[16px] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className={`${headlineSm} text-[#181C1A]`}>Demo Transactions</h2>
            <p className={`${bodySm} text-[#3F4944]`}>Latest synced activity</p>
          </div>
          <button
            type="button"
            onClick={() => props.onOpenAddTxn()}
            disabled={!props.visibleAccounts.length}
            className={`${labelMd} inline-flex items-center gap-1 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 px-3 py-1 text-[#181C1A] shrink-0 disabled:opacity-50 transition-colors duration-state-change`}
          >
            <NatSymbol name="add" size={15} />
            <span>Add</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="search"
            placeholder="Search demo transactions..."
            aria-label="Search demo transactions"
            value={props.filter.q}
            onChange={(e) => {
              const q = e.target.value
              props.setFilter((f) => ({ ...f, q }))
              props.setTxnPage(1)
            }}
            className="flex-1 min-w-0 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/50 px-3.5 py-2 text-[13px] leading-[18px] text-[#181C1A] placeholder:text-[#3F4944]/60 focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            aria-label="Filter transactions"
            onClick={() => setFiltersOpen(true)}
            className="relative w-9 h-9 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/50 text-[#3F4944] flex items-center justify-center shrink-0"
          >
            <NatSymbol name="tune" size={18} />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0F766E] text-white text-[10px] leading-4 font-semibold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {props.paginatedTransactions.length === 0 ? (
          <div className="py-8 flex flex-col items-center text-center gap-2">
            <div className="w-11 h-11 rounded-full bg-[#F1F4F0] text-[#3F4944] flex items-center justify-center">
              <NatSymbol name="receipt_long" size={22} />
            </div>
            <p className={labelLg}>{hasAnyFilter ? 'No matching transactions' : 'No transactions found'}</p>
            <p className={`${bodySm} text-[#3F4944]`}>
              {hasAnyFilter ? 'Try adjusting your search or filters.' : 'Add a demo account and generate transactions to see activity here.'}
            </p>
            {hasAnyFilter ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className={`${labelMd} mt-1 inline-flex items-center rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 px-3.5 py-2 text-[#181C1A]`}
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                disabled={!props.visibleAccounts.length}
                onClick={() => props.onOpenAddTxn()}
                className={`${labelMd} mt-1 inline-flex items-center gap-1 rounded-full bg-[#0F766E] text-white px-4 py-2 disabled:opacity-50`}
              >
                <NatSymbol name="add" size={16} />
                <span>Add Transaction</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#BEC9C2]/25">
            {props.paginatedTransactions.map((t) => {
              const imp = props.importByTxn.get(t.id)
              const statusKey = imp?.import_status || 'pending_review'
              const status = STATUS_BADGE[statusKey] || STATUS_BADGE.pending_review
              const acc = props.accountById.get(t.bank_account_id)
              const visual = txnVisual(t)
              const isCredit = t.txn_type === 'CREDIT'
              const meta = `${txnSourceLabel(t, acc)} · ${formatShortDate(t.txn_date)}`
              const amountText = `${isCredit ? '+' : '-'}${formatBankMoney(Math.abs(safeNumber(t.amount)), currencyCode)}`

              return (
                <li key={t.id} className="py-3 last:pb-0">
                  <button
                    type="button"
                    onClick={() => openTxnDetails(t)}
                    aria-label={`Transaction ${t.description}`}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-[16px] border flex items-center justify-center shrink-0 ${visual.kind === 'paytm' ? 'bg-[#F1F4F0] border-[#BEC9C2]/40' : visual.tile}`}
                        aria-hidden="true"
                      >
                        {visual.kind === 'paytm' ? <PaytmMark /> : <NatSymbol name={visual.icon} size={18} />}
                      </span>
                      <span className="min-w-0 flex-1 block">
                        <span className={`${labelLg} text-[#181C1A] truncate block`}>{t.description}</span>
                        <span className="flex items-center flex-wrap gap-1.5 mt-0.5">
                          <span className={`${bodySm} text-[#3F4944] whitespace-nowrap`}>{meta}</span>
                          <span
                            role="status"
                            className={`${labelMd} inline-flex items-center gap-1 rounded-full border px-2 py-0.5 whitespace-nowrap ${status.cls}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} aria-hidden="true" />
                            <span>{status.label}</span>
                          </span>
                        </span>
                      </span>
                    </span>
                    <span className={`font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] tabular-nums shrink-0 ${isCredit ? 'text-[#0F766E]' : 'text-[#181C1A]'}`}>
                      {amountText}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {props.filteredCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#BEC9C2]/25">
            <span className={`${bodySm} text-[#3F4944] tabular-nums`}>
              Showing {(props.txnPage - 1) * props.txnPageSize + 1}–{Math.min(props.txnPage * props.txnPageSize, props.filteredCount)} of {props.filteredCount}
            </span>
            {props.totalTxnPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={props.txnPage <= 1}
                  onClick={() => props.setTxnPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous transactions page"
                  className={`${labelMd} inline-flex items-center gap-0.5 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 px-2.5 py-1 text-[#181C1A] disabled:opacity-50`}
                >
                  <NatSymbol name="chevron_left" size={16} />
                  <span>Prev</span>
                </button>
                <span className={`${labelMd} text-[#3F4944] tabular-nums px-1`}>
                  {props.txnPage}/{props.totalTxnPages}
                </span>
                <button
                  type="button"
                  disabled={props.txnPage >= props.totalTxnPages}
                  onClick={() => props.setTxnPage((p) => Math.min(props.totalTxnPages, p + 1))}
                  aria-label="Next transactions page"
                  className={`${labelMd} inline-flex items-center gap-0.5 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 px-2.5 py-1 text-[#181C1A] disabled:opacity-50`}
                >
                  <span>Next</span>
                  <NatSymbol name="chevron_right" size={16} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <NativeBottomSheet
        open={props.showAdd}
        onOpenChange={props.setShowAdd}
        title="Add Demo Bank Account"
        description="Connect a fictional bank account to simulate banking activity"
        footer={
          <>
            <button type="button" style={inlineFont} className="nat-btn" data-variant="secondary" onClick={() => props.setShowAdd(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="native-bank-account-form"
              style={inlineFont}
              className="nat-btn"
              data-variant="primary"
              disabled={props.createAccountPending || !props.form.displayName.trim()}
            >
              {props.createAccountPending ? 'Creating...' : 'Create Demo Account'}
            </button>
          </>
        }
      >
        <form
          id="native-bank-account-form"
          className="flex flex-col gap-3.5 font-['Geist',sans-serif]"
          onSubmit={(e) => {
            e.preventDefault()
            props.onCreateAccount()
          }}
        >
          <div className={`${bodySm} rounded-[12px] border border-[#B45309]/25 bg-[#FEF3C7]/60 px-3 py-2 text-[#78350F]`}>
            Demo only. Do not enter real bank credentials. Account numbers are fictional.
          </div>
          <LogoPicker
            label="Demo bank"
            buttonAriaLabel="Demo bank"
            listId="native-demo-bank-list"
            listAriaLabel="Demo bank options"
            value={props.form.bankName}
            options={BANK_PICKER_OPTIONS}
            onChange={(bankName) => props.setForm((f) => ({ ...f, bankName }))}
            renderLogo={(name, size) => <BankLogoMark name={name} size={size} />}
            hiddenName="bankName"
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Account type</span>
              <select
                className={inputClass}
                style={inlineFont}
                value={props.form.accountType}
                onChange={(e) => props.setForm((f) => ({ ...f, accountType: e.target.value as 'savings' | 'current' }))}
              >
                <option value="savings">Savings</option>
                <option value="current">Current</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Initial demo balance ({currencyLabel})</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                required
                className={inputClass}
                style={inlineFont}
                value={props.form.openingBalance}
                onChange={(e) => props.setForm((f) => ({ ...f, openingBalance: e.target.value }))}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Display name</span>
            <input
              required
              type="text"
              placeholder="e.g. My Salary Account"
              className={inputClass}
              style={inlineFont}
              value={props.form.displayName}
              onChange={(e) => props.setForm((f) => ({ ...f, displayName: e.target.value }))}
            />
          </label>
        </form>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={props.showTxn}
        onOpenChange={(open) => props.onShowTxnChange(open)}
        title={props.editingTxn ? 'Edit Demo Transaction' : 'Add Demo Transaction'}
        description={props.editingTxn ? 'Update transaction details and synced expense' : 'New transactions sync to your expenses automatically'}
        footer={
          <>
            <button
              type="button"
              style={inlineFont}
              className="nat-btn"
              data-variant="secondary"
              onClick={() => props.onShowTxnChange(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="native-bank-txn-form"
              style={inlineFont}
              className="nat-btn"
              data-variant="primary"
              disabled={props.txnSaving}
            >
              {props.txnSaving ? 'Saving...' : props.editingTxn ? 'Update Transaction' : 'Add Transaction'}
            </button>
          </>
        }
      >
        <form
          id="native-bank-txn-form"
          className="flex flex-col gap-3.5 font-['Geist',sans-serif]"
          onSubmit={(e) => {
            e.preventDefault()
            props.onSaveTxn()
          }}
        >
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Account</span>
            <select
              required
              className={inputClass}
              style={inlineFont}
              disabled={!!props.editingTxn}
              value={props.txnForm.accountId}
              onChange={(e) => props.setTxnForm((f) => ({ ...f, accountId: e.target.value }))}
            >
              <option value="">Select account</option>
              {props.visibleAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.display_name} ({a.bank_name})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Type</span>
              <select
                className={inputClass}
                style={inlineFont}
                value={props.txnForm.txnType}
                onChange={(e) => props.setTxnForm((f) => ({ ...f, txnType: e.target.value as 'CREDIT' | 'DEBIT' }))}
              >
                <option value="DEBIT">Debit (expense)</option>
                <option value="CREDIT">Credit (income)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Amount ({currencyLabel})</span>
              <input
                required
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                className={inputClass}
                style={inlineFont}
                value={props.txnForm.amount}
                onChange={(e) => props.setTxnForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Description</span>
            <input
              required
              type="text"
              placeholder="e.g. Grocery purchase"
              className={inputClass}
              style={inlineFont}
              value={props.txnForm.description}
              onChange={(e) => props.setTxnForm((f) => ({ ...f, description: e.target.value }))}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Merchant</span>
              <input
                type="text"
                placeholder="e.g. SuperMart"
                className={inputClass}
                style={inlineFont}
                value={props.txnForm.merchantName}
                onChange={(e) => props.setTxnForm((f) => ({ ...f, merchantName: e.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className={`${labelMd} text-[#181C1A]`}>Date</span>
              <input
                required
                type="date"
                className={inputClass}
                style={inlineFont}
                value={props.txnForm.txnDate}
                onChange={(e) => props.setTxnForm((f) => ({ ...f, txnDate: e.target.value }))}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Category</span>
            <select
              className={inputClass}
              style={inlineFont}
              value={props.txnForm.categoryName}
              onChange={(e) => props.setTxnForm((f) => ({ ...f, categoryName: e.target.value }))}
            >
              {props.categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </form>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={props.showUpi}
        onOpenChange={props.setShowUpi}
        title="Import UPI History (Safe)"
        description="Consent-based UPI SMS or manual history import"
        footer={
          <button type="button" style={inlineFont} className="nat-btn" data-variant="secondary" onClick={() => props.setShowUpi(false)}>
            Close
          </button>
        }
      >
        <div className="flex flex-col gap-4 font-['Geist',sans-serif] text-[#181C1A]">
          <div className={`${bodySm} rounded-[12px] border border-[#B45309]/25 bg-[#FEF3C7]/60 px-3 py-2.5 text-[#78350F]`}>
            Direct Google Pay/Paytm history access is not supported for third-party apps. Paste UPI SMS/transaction messages you own, or add one manually. No UPI PIN, bank login, or OTP is collected.
          </div>

          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Apply to bank account</span>
            <select
              className={inputClass}
              style={inlineFont}
              value={props.upiTargetAccountId}
              onChange={(e) => props.setUpiTargetAccountId(e.target.value)}
            >
              <option value="">Select bank account</option>
              {props.visibleAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.display_name} ({a.bank_name})
                </option>
              ))}
            </select>
            <span className={`${bodySm} text-[#3F4944]`}>The selected account balance will be updated by each imported UPI transaction.</span>
          </label>

          <div className="flex flex-col gap-2.5 border-t border-[#BEC9C2]/30 pt-3.5">
            <label className="flex flex-col gap-1.5">
              <span className={`${labelMd} text-[#181C1A]`}>Paste UPI SMS / messages (one per line)</span>
              <textarea
                rows={4}
                value={props.upiSms}
                onChange={(e) => props.setUpiSms(e.target.value)}
                placeholder={'Rs.250.00 debited via UPI to Swiggy on 12-04-2026 Ref 123456789012\nINR 1200 credited to your account from Rahul via Google Pay on 10-04-2026'}
                className={`${inputClass} resize-y`}
                style={inlineFont}
              />
            </label>
            <p className={`${bodySm} text-[#3F4944]`}>We detect amount/date/debit-credit and dedupe by UPI ref/id.</p>
            <button
              type="button"
              onClick={() => props.onImportUpi('sms')}
              disabled={props.upiPending || !props.upiSms.trim()}
              className={`${labelLg} w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F766E] text-white py-2.5 hover:bg-[#115E59] disabled:opacity-50 transition-colors duration-state-change`}
            >
              <NatSymbol name="upload_file" size={18} />
              <span>{props.upiPending ? 'Importing...' : 'Import pasted SMS'}</span>
            </button>
          </div>

          <div className="flex flex-col gap-3.5 border-t border-[#BEC9C2]/30 pt-4">
            <p className={labelLg}>Or add a UPI transaction manually</p>
            <div className="grid grid-cols-2 gap-3">
              <LogoPicker
                className="col-span-2"
                label="App"
                buttonAriaLabel="App"
                listId="native-upi-app-list"
                listAriaLabel="UPI app options"
                value={props.upiManual.sourceApp}
                options={UPI_PICKER_OPTIONS}
                onChange={(sourceApp) => props.setUpiManual((f) => ({ ...f, sourceApp: sourceApp as UpiSourceApp }))}
                renderLogo={(id, size) => <UpiLogoMark id={id} size={size} />}
                hiddenName="sourceApp"
              />
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className={`${labelMd} text-[#181C1A]`}>Type</span>
                <select
                  className={inputClass}
                  style={inlineFont}
                  value={props.upiManual.txnType}
                  onChange={(e) => props.setUpiManual((f) => ({ ...f, txnType: e.target.value as 'CREDIT' | 'DEBIT' }))}
                >
                  <option value="DEBIT">Paid (debit)</option>
                  <option value="CREDIT">Received (credit)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className={`${labelMd} text-[#181C1A]`}>Amount ({currencyLabel})</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  className={inputClass}
                  style={inlineFont}
                  value={props.upiManual.amount}
                  onChange={(e) => props.setUpiManual((f) => ({ ...f, amount: e.target.value }))}
                />
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className={`${labelMd} text-[#181C1A]`}>Date</span>
                <input
                  type="date"
                  className={inputClass}
                  style={inlineFont}
                  value={props.upiManual.txnDate}
                  onChange={(e) => props.setUpiManual((f) => ({ ...f, txnDate: e.target.value }))}
                />
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className={`${labelMd} text-[#181C1A]`}>To/From</span>
                <input
                  type="text"
                  placeholder="Merchant or person"
                  className={inputClass}
                  style={inlineFont}
                  value={props.upiManual.payeeOrPayer}
                  onChange={(e) => props.setUpiManual((f) => ({ ...f, payeeOrPayer: e.target.value }))}
                />
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className={`${labelMd} text-[#181C1A]`}>UPI Ref/Txn ID (optional)</span>
                <input
                  type="text"
                  placeholder="For dedupe"
                  className={inputClass}
                  style={inlineFont}
                  value={props.upiManual.upiTxnId}
                  onChange={(e) => props.setUpiManual((f) => ({ ...f, upiTxnId: e.target.value }))}
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className={`${labelMd} text-[#181C1A]`}>Note</span>
              <input
                type="text"
                placeholder="e.g. Lunch"
                className={inputClass}
                style={inlineFont}
                value={props.upiManual.note}
                onChange={(e) => props.setUpiManual((f) => ({ ...f, note: e.target.value }))}
              />
            </label>
            <button
              type="button"
              onClick={() => props.onImportUpi('manual')}
              disabled={props.upiPending}
              className={`${labelMd} w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 text-[#181C1A] py-2.5 disabled:opacity-50 transition-colors duration-state-change`}
            >
              <NatSymbol name="add" size={16} />
              <span>{props.upiPending ? 'Saving...' : 'Add UPI transaction'}</span>
            </button>
          </div>
        </div>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter transactions"
        description="Filter by type, category, or bank account"
        footer={
          <>
            <button type="button" style={inlineFont} className="nat-btn" data-variant="secondary" onClick={clearDropdownFilters}>
              Reset filters
            </button>
            <button type="button" style={inlineFont} className="nat-btn" data-variant="primary" onClick={() => setFiltersOpen(false)}>
              {`Show ${props.filteredCount}`}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5 font-['Geist',sans-serif]">
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Type</span>
            <select
              className={inputClass}
              style={inlineFont}
              aria-label="Filter by type"
              value={props.filter.type}
              onChange={(e) => {
                const type = e.target.value
                props.setFilter((f) => ({ ...f, type }))
                props.setTxnPage(1)
              }}
            >
              <option value="all">All types</option>
              <option value="DEBIT">Debit</option>
              <option value="CREDIT">Credit</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Category</span>
            <select
              className={inputClass}
              style={inlineFont}
              aria-label="Filter by category"
              value={props.filter.category}
              onChange={(e) => {
                const category = e.target.value
                props.setFilter((f) => ({ ...f, category }))
                props.setTxnPage(1)
              }}
            >
              <option value="all">All categories</option>
              {props.categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Account</span>
            <select
              className={inputClass}
              style={inlineFont}
              aria-label="Filter by account"
              value={props.filter.account}
              onChange={(e) => {
                const account = e.target.value
                props.setFilter((f) => ({ ...f, account }))
                props.setTxnPage(1)
              }}
            >
              <option value="all">All accounts</option>
              {props.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.display_name} ({formatMaskedAccountNumber(a.account_number_masked)})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={`${labelMd} text-[#181C1A]`}>Rows per page</span>
            <select
              className={inputClass}
              style={inlineFont}
              value={props.txnPageSize}
              onChange={(e) => {
                props.setTxnPageSize(Number(e.target.value))
                props.setTxnPage(1)
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!manageAccount}
        onOpenChange={(open) => {
          if (!open) setManageAccount(null)
        }}
        title={manageAccount?.display_name || 'Account'}
        description={manageAccount ? `${manageAccount.bank_name} · ${manageAccount.account_number_masked}` : undefined}
        footer={
          <button type="button" style={inlineFont} className="nat-btn" data-variant="secondary" onClick={() => setManageAccount(null)}>
            Close
          </button>
        }
      >
        {manageAccount && (
          <div className="flex flex-col gap-4 font-['Geist',sans-serif] text-[#181C1A]">
            <div className="rounded-[16px] bg-[#F1F4F0] p-3.5 flex flex-col gap-1">
              <span className={`${labelMd} text-[#3F4944]`}>Current balance</span>
              <span className={`${headlineMd} text-[#181C1A] tabular-nums`}>
                {formatBankMoney(safeNumber(manageAccount.current_balance), currencyCode)}
              </span>
              <span className={`${bodySm} text-[#3F4944]`}>
                {manageAccount.last_synced_at ? `Synced ${formatSyncDate(manageAccount.last_synced_at)}` : 'Connected'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                const targetId = manageAccount.bank_name !== 'UPI Imports' ? manageAccount.id : undefined
                setManageAccount(null)
                props.onOpenAddTxn(targetId)
              }}
              className={`${labelLg} w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F766E] text-white py-2.5 hover:bg-[#115E59] transition-colors duration-state-change`}
            >
              <NatSymbol name="add" size={18} />
              <span>Add transaction</span>
            </button>

            {manageAccount.bank_name !== 'UPI Imports' && (
              <>
                <div className="flex flex-col gap-2">
                  <span className={`${labelMd} text-[#3F4944]`}>Generate demo transactions</span>
                  <div className="grid grid-cols-3 gap-2">
                    {([30, 90, 180] as const).map((days) => (
                      <button
                        key={days}
                        type="button"
                        disabled={props.generateDemoPending}
                        onClick={() => props.onGenerateDemo(manageAccount.id, days)}
                        className={`${labelMd} inline-flex items-center justify-center gap-1 rounded-full bg-[#F1F4F0] border border-[#BEC9C2]/40 py-2.5 text-[#181C1A] disabled:opacity-50`}
                      >
                        <span>{days}d</span>
                      </button>
                    ))}
                  </div>
                  <span className={`${bodySm} text-[#3F4944]`}>Duplicates are skipped and demo expenses sync automatically.</span>
                </div>

                <div className="flex flex-col gap-2 border-t border-[#BEC9C2]/30 pt-3">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className={`${labelMd} w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-[#BA1A1A]/30 text-[#BA1A1A] py-2.5`}
                    >
                      <NatSymbol name="restart_alt" size={16} />
                      <span>Reset demo data</span>
                    </button>
                  ) : (
                    <div className="rounded-[12px] bg-[#FFDAD6]/50 p-3 flex flex-col gap-2.5">
                      <p className={`${bodySm} text-[#93000A]`}>
                        Reset demo data for this account? This removes demo transactions and synced demo expenses but keeps manual expenses.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className={`${labelMd} flex-1 rounded-full bg-white py-2 text-[#181C1A] border border-[#BEC9C2]/40`}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={props.resetDemoPending}
                          onClick={() => {
                            props.onResetDemo(manageAccount.id)
                            setManageAccount(null)
                            setConfirmReset(false)
                          }}
                          className={`${labelMd} flex-1 rounded-full bg-[#BA1A1A] text-white py-2 disabled:opacity-50`}
                        >
                          {props.resetDemoPending ? 'Resetting...' : 'Confirm reset'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!deleteAccountTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteAccountTarget(null)
        }}
        title="Remove account?"
        description={deleteAccountTarget?.display_name}
        footer={
          <>
            <button type="button" style={inlineFont} className="nat-btn" data-variant="secondary" onClick={() => setDeleteAccountTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              style={inlineFont}
              className="nat-btn"
              data-variant="danger"
              disabled={props.deleteAccountPending}
              onClick={() => {
                if (deleteAccountTarget) props.onDeleteAccount(deleteAccountTarget.id)
                setDeleteAccountTarget(null)
              }}
            >
              {props.deleteAccountPending ? 'Removing...' : 'Remove'}
            </button>
          </>
        }
      >
        <p className={`${bodySm} text-[#3F4944] font-['Geist',sans-serif]`}>
          {deleteAccountTarget?.bank_name === 'UPI Imports'
            ? 'Delete this UPI import account and its imported transactions? Synced expenses from this account will also be removed.'
            : 'Delete this demo account and its demo transactions? Synced expenses from this account will also be removed.'}
        </p>
      </NativeBottomSheet>

      <NativeBottomSheet
        open={!!selectedTxn}
        onOpenChange={(open) => {
          if (!open) setSelectedTxn(null)
        }}
        title={confirmDeleteTxn ? 'Delete transaction?' : selectedTxn?.description || 'Transaction'}
        description={selectedTxn ? `${selectedTxn.txn_type === 'CREDIT' ? '+' : '-'}${formatBankMoney(Math.abs(safeNumber(selectedTxn.amount)), currencyCode)}` : undefined}
        footer={
          selectedTxn && confirmDeleteTxn ? (
            <>
              <button type="button" style={inlineFont} className="nat-btn" data-variant="secondary" onClick={() => setConfirmDeleteTxn(false)}>
                Cancel
              </button>
              <button
                type="button"
                aria-label="Confirm delete transaction"
                style={inlineFont}
                className="nat-btn"
                data-variant="danger"
                disabled={props.deleteTxnPending}
                onClick={() => {
                  props.onDeleteTxn(selectedTxn)
                  setSelectedTxn(null)
                  setConfirmDeleteTxn(false)
                }}
              >
                {props.deleteTxnPending ? 'Deleting...' : 'Delete'}
              </button>
            </>
          ) : (
            <>
              <button type="button" style={inlineFont} className="nat-btn" data-variant="danger" onClick={() => setConfirmDeleteTxn(true)}>
                Delete
              </button>
              <button
                type="button"
                style={inlineFont}
                className="nat-btn"
                data-variant="primary"
                onClick={() => {
                  if (selectedTxn) props.onOpenEditTxn(selectedTxn)
                  setSelectedTxn(null)
                  setConfirmDeleteTxn(false)
                }}
              >
                Edit
              </button>
            </>
          )
        }
      >
        {selectedTxn && (
          <div className="flex flex-col gap-3 font-['Geist',sans-serif] text-[#181C1A]">
            {(() => {
              const acc = props.accountById.get(selectedTxn.bank_account_id)
              const imp = props.importByTxn.get(selectedTxn.id)
              const st = STATUS_BADGE[imp?.import_status || 'pending_review'] || STATUS_BADGE.pending_review
              return (
                <>
                  <div className="flex items-center justify-between text-[13px] leading-[18px]">
                    <span className="text-[#3F4944]">Sync status</span>
                    <span role="status" className={`${labelMd} inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${st.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                      <span>{st.label}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[13px] leading-[18px]">
                    <span className="text-[#3F4944]">Date</span>
                    <span className={`${labelMd} tabular-nums`}>{selectedTxn.txn_date}</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px] leading-[18px]">
                    <span className="text-[#3F4944]">Category</span>
                    <span className={labelMd}>{selectedTxn.category_name || 'Other'}</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px] leading-[18px] gap-3">
                    <span className="text-[#3F4944]">Account</span>
                    <span className={`${labelMd} text-right`}>{acc ? acc.display_name : 'Manual'}</span>
                  </div>
                  {selectedTxn.merchant_name && (
                    <div className="flex items-center justify-between text-[13px] leading-[18px]">
                      <span className="text-[#3F4944]">Merchant</span>
                      <span className={labelMd}>{selectedTxn.merchant_name}</span>
                    </div>
                  )}
                </>
              )
            })()}
          </div>
        )}
      </NativeBottomSheet>
    </div>
  )
}
