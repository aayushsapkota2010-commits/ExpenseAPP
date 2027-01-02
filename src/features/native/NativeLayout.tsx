import { useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { NativeHeader } from './NativeHeader'
import { NativeBottomNav } from './NativeBottomNav'
import type { NativeNavItem } from './NativeBottomNav'
import { NativeAppLock } from './NativeAppLock'
import { NativeAppLockSettings } from './NativeAppLockSettings'
import { useNativeCapabilities } from './useNativeCapabilities'
import { NatSymbol } from './components'
import { NATIVE_EXPENSES_CSV_EVENT } from '../../lib/native/platform'

const routeMeta: Record<string, { title: string; subtitle?: string }> = {
  '/': { title: 'Expense Manager' },
  '/expenses': { title: 'Expenses' },
  '/expenses/new': { title: 'Add New Expense' },
  '/bank-accounts': { title: 'Expense Manager' },
  '/budgets': { title: 'Expense Manager' },
  '/categories': { title: 'Expense Manager' },
  '/recurring': { title: 'Recurring' },
  '/ai-insights': { title: 'AI Insights' },
  '/household': { title: 'Household' },
  '/reports': { title: 'Expense Manager' },
  '/settings': { title: 'Settings' },
  '/pricing': { title: 'Pricing' },
  '/admin': { title: 'Admin' },
}

export function NativeLayout({
  children,
  displayName,
  email,
  isOnline,
  moreItems,
  moreOpen,
  onMoreOpenChange,
  onSignOut,
}: {
  children: ReactNode
  displayName: string
  email: string
  isOnline: boolean
  moreItems: NativeNavItem[]
  moreOpen: boolean
  onMoreOpenChange: (open: boolean) => void
  onSignOut: () => void
}) {
  const location = useLocation()
  const [lockSettingsOpen, setLockSettingsOpen] = useState(false)
  const capabilities = useNativeCapabilities()
  const isEdit = /^\/expenses\/[^/]+\/edit$/.test(location.pathname)
  const meta = isEdit
    ? { title: 'Edit Expense' }
    : routeMeta[location.pathname] ?? { title: 'Expense Manager' }
  const isForm = location.pathname === '/expenses/new' || isEdit
  const isExpenses = location.pathname === '/expenses'

  return (
    <div className="nat-shell">
      <NativeHeader
        title={meta.title}
        subtitle={meta.subtitle}
        displayName={displayName}
        hideAdd={isExpenses}
        hideProfile={isForm}
        right={
          isExpenses ? (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(NATIVE_EXPENSES_CSV_EVENT))}
              aria-label="Import CSV"
              className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3 py-1.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)] transition-colors duration-state-change hover:bg-[var(--nat-surface-alt)]"
            >
              <NatSymbol name="upload_file" size={16} />
              <span>CSV</span>
            </button>
          ) : undefined
        }
      />
      {!isOnline && <div className="nat-offline">You are offline. Changes will sync when you reconnect.</div>}
      <main className="nat-main" data-form={isForm}>
        {children}
      </main>
      <NativeBottomNav
        moreItems={moreItems}
        moreOpen={moreOpen}
        onMoreOpenChange={onMoreOpenChange}
        displayName={displayName}
        email={email}
        onSignOut={onSignOut}
        lockEnabled={capabilities.lockEnabled}
        onOpenAppLock={() => setLockSettingsOpen(true)}
      />
      <NativeAppLockSettings
        open={lockSettingsOpen}
        onOpenChange={setLockSettingsOpen}
        enabled={capabilities.lockEnabled}
        onChanged={() => void capabilities.refreshLockState()}
      />
      {capabilities.appLocked && <NativeAppLock onUnlock={() => capabilities.setAppLocked(false)} />}
    </div>
  )
}
