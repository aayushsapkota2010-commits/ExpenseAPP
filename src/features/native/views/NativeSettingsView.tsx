import { NatSymbol } from '../components'
import type { NotificationPrefs } from '../../../lib/notifications/preferences'
import type { CURRENCIES } from '../../../shared/constants/currencies'

type Currency = (typeof CURRENCIES)[number]

export interface NativeSettingsProps {
  activeTab: 'profile' | 'currency' | 'billing' | 'notifications' | 'security'
  onTabChange: (tab: 'profile' | 'currency' | 'billing' | 'notifications' | 'security') => void
  householdName?: string | null
  email: string
  displayName: string
  fullName: string
  onFullNameChange: (v: string) => void
  onSaveProfile: () => void
  profileSaving: boolean
  currencyCode: string
  onCurrencyCodeChange: (v: string) => void
  currencies: readonly Currency[]
  onUpdateCurrency: () => void
  currencySaving: boolean
  showCurrency: boolean
  prefs: NotificationPrefs
  onTogglePref: (key: keyof NotificationPrefs) => void
  newPassword: string
  onNewPasswordChange: (v: string) => void
  confirmPassword: string
  onConfirmPasswordChange: (v: string) => void
  onChangePassword: () => void
  passwordSaving: boolean
  onSignOut: () => void
  planIsPro: boolean
  planStatus: string
  planCancelAtPeriodEnd: boolean
  planPeriodEnd?: string | null
  planMonthlyLimit: number
  planHouseholdLimit: number
  usageExpensesThisMonth: number
  usageHouseholdsOwned: number
  billingLoading: 'checkout' | 'portal' | null
  onManageBilling: () => void
  onUpgrade: () => void
  proPriceLabel?: string | null
  proPricePeriod?: string
  referralLink: string
  referralStats?: { total_invited: number; activated_count: number } | null
  onCopyReferral: () => void
}

const card = 'bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px]'
const label = 'font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]'
const input =
  'w-full rounded-[12px] bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3.5 py-2.5 text-[14px] leading-[20px] text-[var(--nat-text)] placeholder:text-[var(--nat-muted)] focus:bg-[var(--nat-surface)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none transition-colors duration-state-change'
const inputReadOnly =
  'w-full rounded-[12px] bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3.5 py-2.5 text-[14px] leading-[20px] text-[var(--nat-muted)] focus:outline-none'
const btnPrimary =
  'w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] py-2.5 font-semibold text-[14px] leading-[20px] hover:opacity-95 transition-opacity duration-state-change disabled:opacity-60'
const btnSecondary =
  'w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] py-2.5 font-semibold text-[14px] leading-[20px] hover:bg-[var(--nat-surface-alt)] transition-colors duration-state-change disabled:opacity-60'

function Switch({
  checked,
  onChange,
  labelText,
}: {
  checked: boolean
  onChange: () => void
  labelText: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`Toggle ${labelText}`}
      onClick={onChange}
      className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors duration-state-change shrink-0 ${checked ? 'bg-[var(--nat-primary)] justify-end' : 'bg-[var(--nat-border)] justify-start'}`}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
    </button>
  )
}

export default function NativeSettingsView(props: NativeSettingsProps) {
  const {
    activeTab,
    onTabChange,
    householdName,
    email,
    displayName,
    fullName,
    onFullNameChange,
    onSaveProfile,
    profileSaving,
    currencyCode,
    onCurrencyCodeChange,
    currencies,
    onUpdateCurrency,
    currencySaving,
    showCurrency,
    prefs,
    onTogglePref,
    newPassword,
    onNewPasswordChange,
    confirmPassword,
    onConfirmPasswordChange,
    onChangePassword,
    passwordSaving,
    onSignOut,
    planIsPro,
    planStatus,
    planCancelAtPeriodEnd,
    planPeriodEnd,
    planMonthlyLimit,
    planHouseholdLimit,
    usageExpensesThisMonth,
    usageHouseholdsOwned,
    billingLoading,
    onManageBilling,
    onUpgrade,
    proPriceLabel,
    proPricePeriod,
    referralLink,
    referralStats,
    onCopyReferral,
  } = props

  const tabs = [
    { id: 'profile' as const, label: 'Profile', icon: 'person' },
    { id: 'currency' as const, label: 'Currency', icon: 'payments', hide: !showCurrency },
    { id: 'billing' as const, label: 'Plan', icon: 'workspace_premium' },
    { id: 'notifications' as const, label: 'Alerts', icon: 'notifications' },
    { id: 'security' as const, label: 'Security', icon: 'lock' },
  ].filter((t) => !t.hide)

  const notificationItems: { key: keyof NotificationPrefs; label: string; desc: string }[] = [
    { key: 'budgetAlerts', label: 'Budget threshold alerts', desc: 'Alert at 75% or budget limit' },
    { key: 'aiAnomalies', label: 'AI anomaly alerts', desc: 'Notify on spending spikes' },
    { key: 'weeklySummary', label: 'Weekly spending summary', desc: 'Weekly digest of expenses' },
    { key: 'billRenewals', label: 'Bill renewal reminders', desc: 'Reminder before renewals' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">Settings</h1>
        </div>
        {householdName && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] px-2.5 py-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)] shrink-0 max-w-[45%]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--nat-primary)] shrink-0" aria-hidden="true" />
            <span className="truncate">{householdName}</span>
          </span>
        )}
      </div>

      <div role="tablist" aria-label="Settings sections" className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {tabs.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                active
                  ? 'bg-[var(--nat-primary)] text-[var(--nat-on-primary)]'
                  : 'bg-[var(--nat-surface)] border border-[var(--nat-border)] text-[var(--nat-muted)] hover:bg-[var(--nat-surface-soft)]'
              }`}
            >
              <NatSymbol name={tab.icon} size={16} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {activeTab === 'profile' && (
        <section aria-label="Profile settings" className={`${card} p-4 flex flex-col gap-3.5`}>
          <div className="pb-2.5 border-b border-[var(--nat-border)]">
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Profile</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Your account details and display identity.</p>
          </div>
          <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); onSaveProfile() }}>
            <label className="flex flex-col gap-1">
              <span className={label}>Email</span>
              <input type="email" value={email} readOnly className={inputReadOnly} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>Display Name</span>
              <input type="text" value={fullName} onChange={(e) => onFullNameChange(e.target.value)} placeholder="Enter your name" className={input} />
            </label>
            <button type="submit" disabled={profileSaving} className={btnPrimary}>
              {profileSaving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </section>
      )}

      {activeTab === 'currency' && showCurrency && (
        <section aria-label="Household currency settings" className={`${card} p-4 flex flex-col gap-3.5`}>
          <div className="pb-2.5 border-b border-[var(--nat-border)]">
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Household Currency</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Default currency for {householdName || 'your household'}</p>
          </div>
          <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); onUpdateCurrency() }}>
            <label className="flex flex-col gap-1">
              <span className={label}>Default Currency</span>
              <select value={currencyCode} onChange={(e) => onCurrencyCodeChange(e.target.value)} className={input}>
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} ({c.symbol}) — {c.name}</option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={currencySaving} className={btnPrimary}>
              {currencySaving ? 'Updating...' : 'Update Currency'}
            </button>
          </form>
        </section>
      )}

      {activeTab === 'billing' && (
        <section aria-label="Plan and billing" className={`${card} p-4 flex flex-col gap-3.5`}>
          <div className="pb-2.5 border-b border-[var(--nat-border)]">
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Plan & Billing</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Your subscription, usage, and referral link.</p>
          </div>

          <div className="rounded-[12px] bg-[var(--nat-surface-soft)] p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">Current plan</p>
              <span className={`inline-flex rounded-full px-2 py-0.5 font-semibold text-[11px] leading-[14px] ${planIsPro ? 'bg-[var(--nat-primary-soft)] text-[var(--nat-primary)]' : 'bg-[var(--nat-surface-alt)] text-[var(--nat-muted)]'}`}>{planStatus}</span>
            </div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">{planIsPro ? 'Pro' : 'Free'}</p>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">
              {planIsPro ? (planCancelAtPeriodEnd ? 'Cancels at period end.' : 'Unlimited households, expenses, and AI features.') : `${planHouseholdLimit} household · ${planMonthlyLimit} expenses/month · AI locked.`}
            </p>
            {planPeriodEnd && <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Renews {new Date(planPeriodEnd).toLocaleDateString()}</p>}
          </div>

          <div className="rounded-[12px] bg-[var(--nat-surface-soft)] p-3.5 flex flex-col gap-1">
            <p className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">Usage this month</p>
            <p className="text-[14px] leading-[20px] text-[var(--nat-text)]"><span className="font-semibold">{usageExpensesThisMonth}</span> <span className="text-[var(--nat-muted)]">/ {planIsPro ? '∞' : planMonthlyLimit} expenses</span></p>
            <p className="text-[14px] leading-[20px] text-[var(--nat-text)]"><span className="font-semibold">{usageHouseholdsOwned}</span> <span className="text-[var(--nat-muted)]">/ {planIsPro ? '∞' : planHouseholdLimit} households owned</span></p>
          </div>

          {planIsPro ? (
            <button type="button" disabled={billingLoading !== null} onClick={onManageBilling} className={btnSecondary}>
              {billingLoading === 'portal' ? 'Opening…' : 'Manage billing'}
            </button>
          ) : (
            <button type="button" disabled={billingLoading !== null} onClick={onUpgrade} className={btnPrimary}>
              {billingLoading === 'checkout' ? 'Redirecting…' : (proPriceLabel ? `Upgrade to Pro — ${proPriceLabel}${proPricePeriod || ''}` : 'Upgrade to Pro')}
            </button>
          )}

          <div className="pt-2.5 border-t border-[var(--nat-border)] flex flex-col gap-2">
            <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)]">Invite friends</p>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Share your link. Signups are tracked in your referral stats.</p>
            <div className="flex items-center gap-2">
              <input readOnly value={referralLink || 'Generating your link…'} className={`${inputReadOnly} flex-1 min-w-0`} />
              <button type="button" disabled={!referralLink} onClick={onCopyReferral} className="w-10 h-10 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] flex items-center justify-center shrink-0 disabled:opacity-50" aria-label="Copy referral link">
                <NatSymbol name="content_copy" size={18} />
              </button>
            </div>
            {referralStats && <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">{referralStats.total_invited} invited · {referralStats.activated_count} activated</p>}
          </div>
        </section>
      )}

      {activeTab === 'notifications' && (
        <section aria-label="Notification preferences" className={`${card} p-4 flex flex-col gap-2`}>
          <div className="pb-2.5 border-b border-[var(--nat-border)]">
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Notifications</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Choose which alerts you receive.</p>
          </div>
          <div className="divide-y divide-[var(--nat-border)]">
            {notificationItems.map((item) => (
              <div key={item.key} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)]">{item.label}</p>
                  <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">{item.desc}</p>
                </div>
                <Switch checked={prefs[item.key]} onChange={() => onTogglePref(item.key)} labelText={item.label} />
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'security' && (
        <section aria-label="Security settings" className={`${card} p-4 flex flex-col gap-3.5`}>
          <div className="pb-2.5 border-b border-[var(--nat-border)]">
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Security</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Update your password</p>
          </div>
          <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); onChangePassword() }}>
            <label className="flex flex-col gap-1">
              <span className={label}>New Password</span>
              <input type="password" value={newPassword} onChange={(e) => onNewPasswordChange(e.target.value)} placeholder="Min 6 characters" className={input} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>Confirm Password</span>
              <input type="password" value={confirmPassword} onChange={(e) => onConfirmPasswordChange(e.target.value)} placeholder="Repeat password" className={input} />
            </label>
            <button type="submit" disabled={!newPassword || passwordSaving} className={btnSecondary}>
              {passwordSaving ? 'Updating...' : 'Change Password'}
            </button>
          </form>
        </section>
      )}

      <section aria-label="Account actions" className={`${card} p-4 flex items-center justify-between gap-3`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] flex items-center justify-center font-semibold text-[12px] leading-[16px] tracking-[0.2px] shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)] truncate">{displayName}</p>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] truncate">{email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nat-border)] bg-[var(--nat-surface-soft)] px-3.5 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)] hover:bg-[var(--nat-danger-soft)] hover:text-[var(--nat-danger)] hover:border-transparent transition-colors duration-state-change shrink-0"
        >
          <NatSymbol name="logout" size={16} />
          <span>Sign out</span>
        </button>
      </section>
    </div>
  )
}
