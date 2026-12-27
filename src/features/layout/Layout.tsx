import { useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../app/providers'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { cn } from '../../shared/components/ui/button'
import { CommandPalette } from '../../shared/components/CommandPalette'

type NavItem = { href: string; icon: string; label: string }

const coreNavItems: NavItem[] = [
  { href: '/', icon: 'grid_view', label: 'Dashboard' },
  { href: '/expenses', icon: 'receipt_long', label: 'Expenses' },
  { href: '/bank-accounts', icon: 'account_balance', label: 'Bank Accounts' },
  { href: '/budgets', icon: 'track_changes', label: 'Budgets' },
  { href: '/reports', icon: 'bar_chart', label: 'Reports' },
]

const secondaryNavItems: NavItem[] = [
  { href: '/categories', icon: 'sell', label: 'Categories' },
  { href: '/recurring', icon: 'autorenew', label: 'Recurring' },
  { href: '/ai-insights', icon: 'auto_awesome', label: 'AI Insights' },
  { href: '/household', icon: 'group', label: 'Household' },
  { href: '/pricing', icon: 'payments', label: 'Pricing' },
]

const adminNavItem: NavItem = { href: '/admin', icon: 'shield', label: 'Admin' }

const primaryNavItems = [...coreNavItems, ...secondaryNavItems.slice(0, 2)]
const dropdownNavItems = secondaryNavItems.slice(2)

const pageContainerClass = 'w-full px-3 sm:px-4 lg:px-6'
const contentContainerClass = 'mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-2 font-label text-label-lg transition-colors duration-state-change ease-state-change',
    isActive
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
  )

function Symbol({ name, className, filled }: { name: string; className?: string; filled?: boolean }) {
  return (
    <span
      className={cn('material-symbols-outlined text-[16px]', className)}
      style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}
      aria-hidden="true"
    >
      {name}
    </span>
  )
}

export default function Layout() {
  const { user, signOut, isConfigured, loading } = useAuth()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const navRef = useRef<HTMLDivElement>(null)

  const { data: profile } = useQuery({
    queryKey: ['my-profile-nav', user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await (supabase.from('profiles') as any).select('is_admin').eq('id', user!.id).maybeSingle()
      return (data as { is_admin?: boolean } | null) ?? null
    },
  })

  const moreNavItems = profile?.is_admin ? [...dropdownNavItems, adminNavItem] : dropdownNavItems
  const allNavItems = [...primaryNavItems, ...moreNavItems]

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setMoreOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false)
        setMobileOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  if (!isConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-surface p-4">
        <div className="w-full max-w-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded bg-light-primary text-light-on-primary">
            <Symbol name="account_balance_wallet" className="text-[24px]" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-light-on-surface">Setup required</h1>
          <p className="mt-1 text-sm text-light-on-surface-variant">Connect Supabase to get started</p>
          <div className="mt-5 rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 text-left text-sm text-light-on-surface-variant">
            <p className="font-medium text-light-on-surface">Add your credentials to .env:</p>
            <ul className="mt-2 space-y-1 text-xs">
              <li>1. Create a project at <a href="https://supabase.com" className="text-light-secondary underline underline-offset-2">supabase.com</a></li>
              <li>2. Copy the Project URL and anon public key</li>
              <li className="mt-1 rounded bg-light-surface-container-lowest p-2 font-mono text-[11px] text-light-on-surface">VITE_SUPABASE_URL=https://your-project.supabase.co</li>
              <li className="rounded bg-light-surface-container-lowest p-2 font-mono text-[11px] text-light-on-surface">VITE_SUPABASE_ANON_KEY=your-anon-key</li>
              <li>3. Run the migration SQL and restart the dev server</li>
            </ul>
          </div>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-light-surface">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-primary border-t-transparent" aria-label="Loading session" />
      </main>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const email = user.email ?? ''
  const fullName = (user.user_metadata?.full_name as string | undefined)?.trim()
  const displayName = fullName || email.split('@')[0] || 'User'

  return (
    <div className="flex min-h-screen flex-col bg-light-surface text-light-on-surface">
      <CommandPalette />
      {!isOnline && (
        <div className="bg-light-error-container px-4 py-2 text-center font-label text-label-md text-light-on-error-container">
          You are offline. Changes will sync when you reconnect.
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface-container-lowest/95 backdrop-blur-sm">
        <div className={cn('flex h-16 items-center justify-between gap-10', pageContainerClass)}>
          <NavLink to="/" className="flex shrink-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded">
            <span className="flex h-8 w-8 items-center justify-center rounded bg-light-primary text-light-on-primary">
              <Symbol name="account_balance_wallet" className="text-[18px]" />
            </span>
            <span className="whitespace-nowrap font-headline text-title-md text-light-on-surface">Expense Manager</span>
          </NavLink>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {primaryNavItems.map((item) => (
              <NavLink key={item.href} to={item.href} end={item.href === '/'} className={navLinkClass}>
                {({ isActive }) => (
                  <>
                    <Symbol name={item.icon} filled={isActive} />
                    <span className="font-label text-label-lg">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}

            <div className="relative shrink-0" ref={navRef}>
              <button
                id="nav-more-btn"
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                aria-haspopup="true"
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded px-3 py-2 font-label text-label-lg text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                More
                <Symbol name="expand_more" className="text-[18px]" />
              </button>

              {moreOpen && (
                <div id="nav-more-menu" className="absolute right-0 top-full z-40 mt-2 w-48 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest py-1.5 shadow-sm">
                  {moreNavItems.map((item) => {
                    const active = location.pathname === item.href
                    return (
                      <NavLink
                        key={item.href}
                        to={item.href}
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          'flex items-center gap-2.5 px-3.5 py-2 transition-colors duration-state-change ease-state-change',
                          active
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'text-light-on-surface hover:bg-light-surface-container-low'
                        )}
                      >
                        <Symbol name={item.icon} className="text-[18px] text-light-on-surface-variant" />
                        <span className="font-label text-label-lg">{item.label}</span>
                      </NavLink>
                    )
                  })}
                  <div className="my-1 border-t border-light-outline-variant"></div>
                  <NavLink
                    to="/settings"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low"
                  >
                    <Symbol name="settings" className="text-[18px] text-light-on-surface-variant" />
                    <span className="font-label text-label-lg">Settings</span>
                  </NavLink>
                </div>
              )}
            </div>
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded text-light-on-surface-variant transition-colors hover:bg-light-surface-container-low hover:text-light-on-surface lg:hidden"
          >
            <Symbol name={mobileOpen ? 'close' : 'menu'} className="text-[22px]" />
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-light-outline-variant bg-light-surface-container-lowest lg:hidden">
            <nav aria-label="Mobile navigation" className={cn('grid gap-1 py-3', pageContainerClass)}>
              {allNavItems.map((item) => (
                <NavLink
                  key={item.href}
                  to={item.href}
                  end={item.href === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass}
                >
                  <Symbol name={item.icon} />
                  <span className="font-label text-label-lg">{item.label}</span>
                </NavLink>
              ))}
              <NavLink
                to="/settings"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass}
              >
                <Symbol name="settings" />
                <span className="font-label text-label-lg">Settings</span>
              </NavLink>
              <button
                type="button"
                onClick={() => { setMobileOpen(false); void signOut() }}
                className="mt-1 flex cursor-pointer items-center gap-2 rounded px-2.5 py-2 text-light-error transition-colors duration-state-change hover:bg-light-surface-container-low"
              >
                <Symbol name="logout" />
                <span className="font-label text-label-lg">Sign out</span>
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="min-w-0 flex-1">
        <div className={cn('flex flex-col gap-4 py-5', contentContainerClass)}>
          <Outlet />
        </div>
      </main>

      <footer className="mt-auto border-t border-light-outline-variant bg-light-surface-container-lowest">
        <div className={cn('flex flex-wrap items-center justify-between gap-4 py-3', pageContainerClass)}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-light-primary text-light-on-primary">
              <span className="font-label text-label-md">{displayName.charAt(0).toUpperCase()}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-title text-title-md text-light-on-surface">{displayName}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">· {email}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NavLink
              to="/settings"
              className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-on-surface"
            >
              <Symbol name="settings" className="text-[17px]" />
              <span className="font-label text-label-md">Account Settings</span>
            </NavLink>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container"
            >
              <Symbol name="logout" className="text-[17px]" />
              <span className="font-label text-label-md">Sign out</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
