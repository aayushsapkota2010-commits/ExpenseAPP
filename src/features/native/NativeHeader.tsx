import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { NatSymbol } from './components'

const mainTabs = ['/', '/expenses', '/budgets']

export function NativeHeader({
  title,
  subtitle,
  displayName,
  right,
}: {
  title: string
  subtitle?: string
  displayName: string
  right?: ReactNode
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
      className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[rgba(190,201,194,0.4)]"
      style={{ paddingTop: 'var(--nat-safe-top)' }}
      data-scrolled={scrolled}
    >
      <div className="h-14 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {showBack ? (
            <button
              type="button"
              className="w-9 h-9 rounded-full bg-[#F1F4F0] border border-[rgba(190,201,194,0.4)] text-[#181C1A] flex items-center justify-center shrink-0"
              aria-label="Go back"
              onClick={() => navigate(-1)}
            >
              <NatSymbol name="arrow_back_ios_new" size={18} />
            </button>
          ) : (
            <span className="w-8 h-8 rounded-[12px] bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <NatSymbol name="account_balance_wallet" size={18} filled />
            </span>
          )}
          <div className="min-w-0">
            <div className="font-semibold text-[16px] leading-[22px] text-[#181C1A] truncate">{title}</div>
            {subtitle && <div className="text-[12px] leading-[16px] text-[#6F7973] truncate">{subtitle}</div>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {right}
          <Link
            to="/expenses/new"
            aria-label="Add expense"
            className="w-9 h-9 rounded-full bg-[#F1F4F0] border border-[rgba(190,201,194,0.4)] text-[#181C1A] flex items-center justify-center hover:bg-[#E6E9E5] transition-colors"
          >
            <NatSymbol name="add" size={18} />
          </Link>
          <Link
            to="/settings"
            aria-label="Account settings"
            className="w-9 h-9 rounded-full bg-[#0F766E] text-white flex items-center justify-center font-semibold text-[12px] tracking-[0.2px]"
          >
            {displayName.charAt(0).toUpperCase()}
          </Link>
        </div>
      </div>
    </header>
  )
}
