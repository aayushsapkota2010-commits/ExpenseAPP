import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { NatSymbol } from './components'

const mainTabs = ['/', '/expenses', '/budgets', '/reports', '/categories', '/bank-accounts']

export function NativeHeader({
  title,
  subtitle,
  displayName,
  right,
  hideAdd = false,
  hideProfile = false,
}: {
  title: string
  subtitle?: string
  displayName: string
  right?: ReactNode
  hideAdd?: boolean
  hideProfile?: boolean
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const showBack = !mainTabs.includes(location.pathname)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.pathname])

  return (
    <header
      className="sticky top-0 z-20 bg-[color-mix(in_srgb,var(--nat-surface)_95%,transparent)] backdrop-blur-sm border-b border-[var(--nat-border)]"
      style={{ paddingTop: 'var(--nat-safe-top)' }}
      data-scrolled={scrolled}
    >
      <div className="h-14 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {showBack ? (
            <button
              type="button"
              className="w-9 h-9 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] flex items-center justify-center shrink-0"
              aria-label="Go back"
              onClick={() => navigate(-1)}
            >
              <NatSymbol name="arrow_back" size={20} />
            </button>
          ) : (
            <span className="w-8 h-8 rounded-[12px] bg-[var(--nat-primary)] text-[var(--nat-on-primary)] flex items-center justify-center shrink-0">
              <NatSymbol name="account_balance_wallet" size={18} filled />
            </span>
          )}
          <div className="min-w-0">
            <div className="font-semibold text-[16px] leading-[22px] text-[var(--nat-text)] truncate">{title}</div>
            {subtitle && <div className="text-[12px] leading-[16px] text-[var(--nat-faint)] truncate">{subtitle}</div>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {right}
          {!hideAdd && (
            <Link
              to="/expenses/new"
              aria-label="Add expense"
              className="w-9 h-9 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] flex items-center justify-center hover:bg-[var(--nat-surface-alt)] transition-colors duration-state-change"
            >
              <NatSymbol name="add" size={18} />
            </Link>
          )}
          {!hideProfile && (
            <Link
              to="/settings"
              aria-label={`Account profile ${displayName}`}
              className="w-9 h-9 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] flex items-center justify-center font-semibold text-[12px] leading-[16px] tracking-[0.2px]"
            >
              {displayName.charAt(0).toUpperCase()}
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
