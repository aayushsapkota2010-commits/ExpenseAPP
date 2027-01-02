import type { FieldErrors, UseFormHandleSubmit, UseFormRegister, UseFormSetValue } from 'react-hook-form'
import { NatEmptyState, NatSkeleton, NatSymbol } from '../components'
import { CURRENCIES } from '../../../shared/constants/currencies'
import type { ExpenseFormData } from '../../expenses/ExpenseFormPage'
import type { BankAccount } from '../../../lib/banking/types'
import { getBankLogo, getUpiLogo } from '../../../shared/utils/brandLogos'

export interface NativeExpenseFormProps {
  isEdit: boolean
  pageLoading: boolean
  householdId: string | null
  noCategories: boolean
  bankAccounts: BankAccount[]
  categories: Array<{ id: string; name: string }>
  register: UseFormRegister<ExpenseFormData>
  setValue: UseFormSetValue<ExpenseFormData>
  errors: FieldErrors<ExpenseFormData>
  handleSubmit: UseFormHandleSubmit<ExpenseFormData>
  onSubmit: (data: ExpenseFormData) => void
  currency: string
  selectedBankId: string
  selectedCategoryId: string
  aiSuggestion: { id?: string | null; name: string | null } | null
  receiptFile: File | null
  setReceiptFile: (file: File | null) => void
  isScanning: boolean
  onCameraCapture: () => void
  onScanReceipt: (file: File) => void
  loading: boolean
  onCancel: () => void
}

const inputClass =
  'w-full min-h-[40px] rounded-[12px] border border-[var(--nat-border-strong)] bg-[var(--nat-surface-soft)] px-3 py-2 text-[14px] leading-[20px] text-[var(--nat-text)] outline-none focus:border-[var(--nat-primary)] focus:bg-[var(--nat-surface)] transition-colors duration-[120ms]'
const labelClass = 'font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]'

function BankBadge({ name }: { name: string }) {
  const lower = name.toLowerCase()
  const logo = lower.includes('paytm')
    ? getUpiLogo('paytm')
    : getBankLogo(name) ||
      (lower.includes('hdfc') ? getBankLogo('HDFC Demo Bank') : null) ||
      (lower.includes('icici') ? getBankLogo('ICICI Demo Bank') : null)

  if (logo) {
    return <img src={logo.src} alt={logo.alt} className="h-7 w-7 shrink-0 rounded-[8px] bg-white object-contain" />
  }

  const initials = name
    ? name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase()
    : 'B'
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[var(--nat-primary-soft)] font-semibold text-[11px] text-[var(--nat-primary-ink)]"
    >
      {initials}
    </span>
  )
}

export default function NativeExpenseFormView(props: NativeExpenseFormProps) {
  if (props.pageLoading) {
    return (
      <div className="nat-stack">
        <NatSkeleton className="h-40 w-full" />
        <NatSkeleton className="h-16 w-full" />
        <NatSkeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!props.householdId) {
    return (
      <NatEmptyState
        icon="group_add"
        title="No household"
        description="Create a household first to add expenses"
        action={<a href="#/household" className="nat-btn" data-variant="primary">Create household</a>}
      />
    )
  }

  if (props.noCategories) {
    return (
      <NatEmptyState
        icon="sell"
        title="No categories yet"
        description="Create categories first in the Categories page"
        action={<a href="#/categories" className="nat-btn" data-variant="secondary">Create categories</a>}
      />
    )
  }

  const selectedBank = props.bankAccounts.find((a) => a.id === props.selectedBankId) || props.bankAccounts[0]

  return (
    <div className="flex flex-col gap-4">
      <form id="native-expense-form" onSubmit={props.handleSubmit(props.onSubmit)} className="flex flex-col gap-4">
        <input type="hidden" {...props.register('category_id')} />

        <section className="flex flex-col gap-2.5 rounded-[16px] border border-[var(--nat-border)] bg-[var(--nat-surface)] p-4 shadow-[var(--nat-shadow-sm)]">
          <label htmlFor="native-bank-account" className={labelClass}>Bank account</label>
          {props.bankAccounts.length === 0 ? (
            <div className="flex flex-col gap-2.5">
              <p className="nat-muted">Add a bank account before adding expenses.</p>
              <a href="#/bank-accounts" className="nat-btn" data-variant="secondary">Go to Bank Accounts</a>
            </div>
          ) : (
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3 z-10 flex items-center justify-center">
                <BankBadge name={selectedBank?.bank_name || ''} />
              </span>
              <select
                id="native-bank-account"
                {...props.register('bank_account_id')}
                className={`${inputClass} appearance-none pl-12 pr-9`}
              >
                {props.bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.display_name} ({a.bank_name})</option>
                ))}
              </select>
              <NatSymbol name="expand_more" size={18} className="pointer-events-none absolute right-3 text-[var(--nat-muted)]" />
            </div>
          )}
          {props.errors.bank_account_id && (
            <p className="text-[12px] leading-[16px] text-[var(--nat-danger)]">{props.errors.bank_account_id.message}</p>
          )}
        </section>

        <section className="flex flex-col gap-3.5 rounded-[16px] border border-[var(--nat-border)] bg-[var(--nat-surface)] p-4 shadow-[var(--nat-shadow-sm)]">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="native-category" className={labelClass}>Category</label>
              <div className="relative flex items-center">
                <select
                  id="native-category"
                  value={props.selectedCategoryId}
                  onChange={(e) => props.setValue('category_id', e.target.value, { shouldValidate: true })}
                  className={`${inputClass} appearance-none pr-8`}
                >
                  <option value="">Select category</option>
                  {props.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
                <NatSymbol name="expand_more" size={18} className="pointer-events-none absolute right-2.5 text-[var(--nat-muted)]" />
              </div>
              {props.errors.category_id && (
                <p className="text-[12px] leading-[16px] text-[var(--nat-danger)]">{props.errors.category_id.message}</p>
              )}
              {props.aiSuggestion?.id && props.aiSuggestion.id !== props.selectedCategoryId && (
                <button
                  type="button"
                  onClick={() => props.setValue('category_id', props.aiSuggestion!.id!, { shouldValidate: true })}
                  className="inline-flex items-center gap-1 self-start text-[12px] font-semibold leading-[16px] text-[var(--nat-primary-ink)]"
                >
                  <NatSymbol name="auto_awesome" size={14} />
                  AI: {props.aiSuggestion.name}
                </button>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="native-amount" className={labelClass}>Amount</label>
              <div className="relative flex items-center">
                <input
                  id="native-amount"
                  {...props.register('amount')}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  className={`${inputClass} pr-12 font-[var(--nat-font-mono)] tabular-nums`}
                />
                <span className="pointer-events-none absolute right-3 font-semibold text-[12px] leading-[16px] text-[var(--nat-muted)]">
                  {props.currency}
                </span>
              </div>
              {props.errors.amount && (
                <p className="text-[12px] leading-[16px] text-[var(--nat-danger)]">{props.errors.amount.message}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="native-currency" className={labelClass}>Currency</label>
              <div className="relative flex items-center">
                <select id="native-currency" {...props.register('currency_code')} className={`${inputClass} appearance-none pr-9`}>
                  {CURRENCIES.map((option) => (
                    <option key={option.code} value={option.code}>{option.code} - {option.name}</option>
                  ))}
                </select>
                <NatSymbol name="expand_more" size={18} className="pointer-events-none absolute right-3 text-[var(--nat-muted)]" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="native-date" className={labelClass}>Date</label>
              <input id="native-date" {...props.register('expense_date')} type="date" className={inputClass} />
              {props.errors.expense_date && (
                <p className="text-[12px] leading-[16px] text-[var(--nat-danger)]">{props.errors.expense_date.message}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="native-description" className={labelClass}>Description</label>
            <input
              id="native-description"
              {...props.register('description')}
              placeholder="e.g. Grocery shopping"
              className={inputClass}
            />
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-[16px] border border-[var(--nat-border)] bg-[var(--nat-surface)] p-4 shadow-[var(--nat-shadow-sm)]">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>Receipt (optional)</span>
            <span className="font-medium text-[11px] leading-[14px] tracking-[0.3px] text-[var(--nat-primary-ink)]">Auto-fills fields</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={props.onCameraCapture}
              disabled={props.isScanning}
              className="flex flex-col items-center justify-center gap-1.5 rounded-[12px] border border-[color-mix(in_srgb,var(--nat-primary)_30%,transparent)] bg-[var(--nat-primary-soft)] px-3 py-3 text-center disabled:opacity-60"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)]">
                <NatSymbol name="photo_camera" size={18} />
              </span>
              <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-primary-ink)]">Take Photo</span>
            </button>

            <label
              htmlFor="native-receipt"
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[12px] border border-dashed border-[var(--nat-border-strong)] bg-[var(--nat-surface-soft)] px-3 py-3 text-center hover:bg-[var(--nat-surface-alt)]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--nat-border)] bg-[var(--nat-surface)] text-[var(--nat-text)]">
                <NatSymbol name="upload_file" size={18} />
              </span>
              <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">Choose File</span>
              <input
                id="native-receipt"
                type="file"
                accept="image/*,.pdf"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null
                  props.setReceiptFile(file)
                  if (file) props.onScanReceipt(file)
                }}
              />
            </label>
          </div>

          <div className="flex items-center gap-2 rounded-[12px] bg-[var(--nat-surface-soft)] px-3 py-2">
            <NatSymbol name="receipt_long" size={16} className="shrink-0 text-[var(--nat-muted)]" />
            <p className="nat-truncate flex-1 text-[13px] leading-[18px] text-[var(--nat-muted)]">
              {props.isScanning
                ? 'Scanning receipt...'
                : props.receiptFile
                  ? `${props.receiptFile.name} · Ready for AI scan`
                  : 'No file chosen'}
            </p>
            {props.receiptFile && (
              <button
                type="button"
                aria-label="Remove receipt"
                onClick={() => props.setReceiptFile(null)}
                className="shrink-0 text-[var(--nat-muted)]"
              >
                <NatSymbol name="close" size={16} />
              </button>
            )}
          </div>

          {props.receiptFile && !props.isScanning && (
            <button
              type="button"
              onClick={() => props.onScanReceipt(props.receiptFile!)}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-full bg-[var(--nat-primary-soft)] px-3 py-1.5 font-semibold text-[12px] leading-[16px] text-[var(--nat-primary-ink)]"
            >
              <NatSymbol name="auto_awesome" size={15} />
              Scan receipt with AI
            </button>
          )}
        </section>
      </form>

      <div className="nat-sticky-bar">
        <button type="button" className="nat-btn" data-variant="secondary" onClick={props.onCancel}>Cancel</button>
        <button
          type="submit"
          form="native-expense-form"
          data-grow="2"
          className="nat-btn"
          data-variant="primary"
          disabled={props.loading || props.bankAccounts.length === 0}
        >
          <NatSymbol name="add" size={18} />
          {props.loading ? 'Saving...' : props.isEdit ? 'Update Expense' : 'Add Expense'}
        </button>
      </div>
    </div>
  )
}
