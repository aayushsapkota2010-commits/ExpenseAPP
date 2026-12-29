import type { FieldErrors, UseFormHandleSubmit, UseFormRegister, UseFormSetValue } from 'react-hook-form'
import { NatBadge, NatCard, NatEmptyState, NatField, NatSkeleton, NatSymbol } from '../components'
import { CURRENCIES } from '../../../shared/constants/currencies'
import type { ExpenseFormData } from '../../expenses/ExpenseFormPage'
import type { BankAccount } from '../../../lib/banking/types'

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

  return (
    <div className="nat-stack" style={{ gap: 14 }}>
      <form id="native-expense-form" onSubmit={props.handleSubmit(props.onSubmit)} className="nat-stack" style={{ gap: 14 }}>
        <input type="hidden" {...props.register('category_id')} />

        <NatCard tone="hero">
          <div className="nat-row-between">
            <span className="nat-eyebrow">Amount</span>
            <NatBadge tone="hero">{props.currency}</NatBadge>
          </div>
          <div className="nat-row" style={{ marginTop: 8, gap: 8 }}>
            <input
              {...props.register('amount')}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0.00"
              aria-label="Amount"
              className="nat-amount"
              style={{
                flex: 1,
                minWidth: 0,
                background: 'transparent',
                border: 0,
                outline: 'none',
                color: '#ffffff',
                fontSize: 40,
                padding: 0,
              }}
            />
          </div>
          {props.errors.amount && (
            <p style={{ color: '#ffdad6', fontSize: 12, marginTop: 8 }}>{props.errors.amount.message}</p>
          )}
        </NatCard>

        <section className="nat-stack" style={{ gap: 8 }}>
          <div className="nat-row-between" style={{ padding: '0 2px' }}>
            <span className="nat-label" style={{ margin: 0 }}>Category</span>
            {props.aiSuggestion?.id && props.aiSuggestion.id !== props.selectedCategoryId && (
              <button
                type="button"
                className="nat-section-link"
                onClick={() => props.setValue('category_id', props.aiSuggestion!.id!, { shouldValidate: true })}
              >
                <NatSymbol name="auto_awesome" size={16} />
                AI: {props.aiSuggestion.name}
              </button>
            )}
          </div>
          <div className="nat-scroll-x">
            {props.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="nat-chip"
                data-active={props.selectedCategoryId === cat.id}
                onClick={() => props.setValue('category_id', cat.id, { shouldValidate: true })}
              >
                {cat.name}
              </button>
            ))}
          </div>
          {props.errors.category_id && (
            <p className="nat-faint" style={{ color: 'var(--nat-danger)' }}>{props.errors.category_id.message}</p>
          )}
        </section>

        <NatCard className="nat-stack" style={{ gap: 14 }}>
          {props.bankAccounts.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p className="nat-h3">Add a bank account before adding expenses</p>
              <p className="nat-muted">Every expense must be linked to a bank transaction so balances stay accurate.</p>
              <a href="#/bank-accounts" className="nat-btn" data-variant="secondary">Go to Bank Accounts</a>
            </div>
          ) : (
            <NatField label="Bank account" error={props.errors.bank_account_id?.message} hint="Deducted from this account's balance">
              <select {...props.register('bank_account_id')} className="nat-input">
                <option value="">Select bank account</option>
                {props.bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.display_name} · {a.bank_name}</option>
                ))}
              </select>
            </NatField>
          )}

          <div className="nat-grid-2">
            <NatField label="Date" error={props.errors.expense_date?.message}>
              <input {...props.register('expense_date')} type="date" className="nat-input" />
            </NatField>
            <NatField label="Currency">
              <select {...props.register('currency_code')} className="nat-input">
                {CURRENCIES.map((option) => (
                  <option key={option.code} value={option.code}>{option.code} — {option.name}</option>
                ))}
              </select>
            </NatField>
          </div>

          <NatField label="Description">
            <input {...props.register('description')} placeholder="e.g. Grocery shopping" className="nat-input" />
          </NatField>
        </NatCard>

        <NatCard className="nat-stack" style={{ gap: 12 }}>
          <div>
            <div className="nat-h3">Receipt <span className="nat-faint">(optional)</span></div>
            <p className="nat-faint" style={{ marginTop: 2 }}>AI scan fills amount, merchant, date and currency.</p>
          </div>
          <button type="button" className="nat-btn" data-variant="secondary" onClick={props.onCameraCapture} disabled={props.isScanning}>
            <NatSymbol name="photo_camera" size={20} />
            {props.isScanning ? 'Scanning receipt...' : 'Take receipt photo'}
          </button>
          <input
            id="native-receipt"
            type="file"
            accept="image/*,.pdf"
            className="sr-only"
            onChange={(e) => props.setReceiptFile(e.target.files?.[0] || null)}
          />
          <label htmlFor="native-receipt" className="nat-btn" data-variant="outline">
            <NatSymbol name="attach_file" size={18} />
            Choose file
          </label>
          {props.receiptFile && (
            <div className="nat-row-between" style={{ padding: '8px 12px', borderRadius: 12, background: 'var(--nat-surface-soft)' }}>
              <span className="nat-muted nat-truncate" style={{ flex: 1 }}>{props.receiptFile.name}</span>
              <button
                type="button"
                className="nat-icon-btn"
                style={{ width: 34, height: 34, boxShadow: 'none' }}
                aria-label="Remove receipt"
                onClick={() => props.setReceiptFile(null)}
              >
                <NatSymbol name="close" size={16} />
              </button>
            </div>
          )}
          {props.receiptFile && (
            <button
              type="button"
              className="nat-btn"
              data-variant="primary"
              disabled={props.isScanning}
              onClick={() => props.onScanReceipt(props.receiptFile!)}
            >
              <NatSymbol name="auto_awesome" size={18} />
              {props.isScanning ? 'Scanning...' : 'Scan receipt with AI'}
            </button>
          )}
        </NatCard>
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
          {props.loading ? 'Saving...' : props.isEdit ? 'Update Expense' : 'Add Expense'}
        </button>
      </div>
    </div>
  )
}
