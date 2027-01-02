import { Link, NavLink, useLocation } from 'react-router-dom'
import { nativeHaptic } from '../../lib/native/haptics'
import { NatSymbol } from './components'
import { NativeBottomSheet } from './NativeBottomSheet'

export type NativeNavItem = { href: string; icon: string; label: string }

export function NativeBottomNav({
  moreItems,
  moreOpen,
  onMoreOpenChange,
  displayName,
  email,
  onSignOut,
  lockEnabled,
  onOpenAppLock,
}: {
  moreItems: NativeNavItem[]
  moreOpen: boolean
  onMoreOpenChange: (open: boolean) => void
  displayName: string
  email: string
  onSignOut: () => void
  lockEnabled: boolean
  onOpenAppLock: () => void
}) {
  const location = useLocation()
  const primaryRoutes = ['/', '/expenses', '/bank-accounts', '/budgets']
  const isMoreRoute =
    !primaryRoutes.includes(location.pathname) &&
    moreItems.some(
      (item) =>
        location.pathname === item.href ||
        (item.href !== '/' && location.pathname.startsWith(`${item.href}/`)),
    )
  const moreActive = moreOpen || isMoreRoute
  const tap = () => {
    void nativeHaptic('light')
  }

  const tabClass = (active: boolean) =>
    active
      ? 'flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-[16px] bg-[var(--nat-surface-soft)] text-[var(--nat-primary)] transition-colors duration-state-change'
      : 'flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-[16px] text-[var(--nat-muted)] hover:text-[var(--nat-text)] transition-colors duration-state-change'

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="sticky bottom-0 z-20 bg-[color-mix(in_srgb,var(--nat-surface)_95%,transparent)] backdrop-blur-sm border-t border-[var(--nat-border)] px-2 pt-1.5 grid grid-cols-5 gap-1"
        style={{ paddingBottom: 'max(6px, var(--nat-safe-bottom))' }}
      >
        <NavLink to="/" end onClick={tap} className={({ isActive }) => tabClass(isActive)}>
          {({ isActive }) => (
            <>
              <NatSymbol name="dashboard" size={20} filled={isActive} />
              <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px]">Home</span>
            </>
          )}
        </NavLink>

        <NavLink to="/expenses" onClick={tap} className={({ isActive }) => tabClass(isActive)}>
          {({ isActive }) => (
            <>
              <NatSymbol name="receipt_long" size={20} filled={isActive} />
              <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px]">Expenses</span>
            </>
          )}
        </NavLink>

        <NavLink to="/bank-accounts" onClick={tap} className={({ isActive }) => tabClass(isActive)}>
          {({ isActive }) => (
            <>
              <NatSymbol name="account_balance" size={20} filled={isActive} />
              <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px]">Accounts</span>
            </>
          )}
        </NavLink>

        <NavLink to="/budgets" onClick={tap} className={({ isActive }) => tabClass(isActive)}>
          {({ isActive }) => (
            <>
              <NatSymbol name="track_changes" size={20} filled={isActive} />
              <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px]">Budgets</span>
            </>
          )}
        </NavLink>

        <button
          type="button"
          onClick={() => {
            tap()
            onMoreOpenChange(true)
          }}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          aria-current={!moreOpen && isMoreRoute ? 'page' : undefined}
          className={tabClass(moreActive)}
        >
          <NatSymbol name="apps" size={20} filled={moreActive} />
          <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px]">More</span>
        </button>
      </nav>

      <NativeBottomSheet
        open={moreOpen}
        onOpenChange={onMoreOpenChange}
        title="More"
        description={`${displayName} · ${email}`}
      >
        <div className="nat-grid-2">
          {moreItems.map((item) => {
            const active = location.pathname === item.href || (item.href !== '/' && location.pathname.startsWith(`${item.href}/`))
            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => onMoreOpenChange(false)}
                className="nat-action-tile"
                style={active ? { background: 'var(--nat-primary-soft)', borderColor: 'transparent' } : undefined}
              >
                <span className="nat-action-icon"><NatSymbol name={item.icon} size={21} /></span>
                <span className="nat-h3 nat-truncate" style={{ width: '100%' }}>{item.label}</span>
              </Link>
            )
          })}
        </div>
        <div className="nat-divider" style={{ margin: '18px 0 12px' }} />
        <button
          type="button"
          onClick={() => {
            onMoreOpenChange(false)
            onOpenAppLock()
          }}
          className="nat-btn"
          style={{ width: '100%', marginBottom: 10 }}
        >
          <NatSymbol name={lockEnabled ? 'lock' : 'lock_open'} size={19} />
          {lockEnabled ? 'App lock is on' : 'Set app lock'}
        </button>
        <button
          type="button"
          onClick={() => {
            onMoreOpenChange(false)
            onSignOut()
          }}
          className="nat-btn nat-truncate"
          data-variant="danger"
          style={{ width: '100%' }}
        >
          <NatSymbol name="logout" size={19} />
          Sign out
        </button>
      </NativeBottomSheet>
    </>
  )
}
