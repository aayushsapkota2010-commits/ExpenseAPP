import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { useAuth } from '../../app/providers'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { cn } from '../../shared/components/ui/button'
import { CommandPalette } from '../../shared/components/CommandPalette'
import { MobileBottomSheet } from '../../shared/components/MobileBottomSheet'
import { isNativeApp } from '../../lib/native/platform'

const NativeLayout = lazy(() => import('../native/NativeLayout').then((m) => ({ default: m.NativeLayout })))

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
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)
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
  const mobileMoreItems: NavItem[] = [
    coreNavItems[2],
    coreNavItems[4],
    ...secondaryNavItems,
    ...(profile?.is_admin ? [adminNavItem] : []),
    { href: '/settings', icon: 'settings', label: 'Settings' },
  ]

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
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    if (!isNativeApp()) return
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (mobileMoreOpen) {
        setMobileMoreOpen(false)
        return
      }
      if (location.pathname !== '/' && canGoBack) {
        navigate(-1)
      } else {
        void CapApp.minimizeApp()
      }
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [location.pathname, mobileMoreOpen, navigate])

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

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-shell" />}>
        <NativeLayout
          displayName={displayName}
          email={email}
          isOnline={isOnline}
          moreItems={mobileMoreItems}
          moreOpen={mobileMoreOpen}
          onMoreOpenChange={setMobileMoreOpen}
          onSignOut={() => void signOut()}
        >
          <Outlet />
        </NativeLayout>
      </Suspense>
    )
  }

  const tabItemClass = (active: boolean) =>
    cn(
      'flex h-full flex-col items-center justify-center gap-0.5 font-label text-[11px] leading-tight transition-colors duration-state-change ease-state-change',
      active ? 'text-light-primary' : 'text-light-on-surface-variant'
    )

  return (
    <div className="flex min-h-screen min-h-[100dvh] flex-col bg-light-surface text-light-on-surface">
      <CommandPalette />
      {!isOnline && (
        <div className="bg-light-error-container px-4 py-2 text-center font-label text-label-md text-light-on-error-container">
          You are offline. Changes will sync when you reconnect.
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface-container-lowest/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className={cn('flex h-16 items-center justify-between gap-10', pageContainerClass)}>
          <NavLink to="/" className="flex shrink-0 items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary">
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

          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            <NavLink
              to="/expenses/new"
              aria-label="Add expense"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-light-secondary-container/60 text-light-primary transition-colors active:bg-light-secondary-container"
            >
              <Symbol name="add" className="text-[24px]" />
            </NavLink>
            <NavLink
              to="/settings"
              aria-label="Account settings"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-light-primary font-label text-label-lg text-light-on-primary"
            >
              {displayName.charAt(0).toUpperCase()}
            </NavLink>
          </div>
        </div>
      </header>

      <main className="min-w-0 flex-1 pb-24 lg:pb-0">
        <div className={cn('flex flex-col gap-4 py-5', contentContainerClass)}>
          <Outlet />
        </div>
      </main>

      <footer className="mt-auto hidden border-t border-light-outline-variant bg-light-surface-container-lowest lg:block">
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

      <nav
        aria-label="Mobile tab bar"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-light-outline-variant bg-light-surface-container-lowest/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-stretch px-1">
          <NavLink to="/" end className={({ isActive }) => tabItemClass(isActive)}>
            {({ isActive }) => (
              <>
                <span className={cn('flex h-7 w-14 items-center justify-center rounded-full', isActive && 'bg-light-secondary-container')}>
                  <Symbol name="home" className="text-[22px]" filled={isActive} />
                </span>
                <span>Home</span>
              </>
            )}
          </NavLink>

          <NavLink to="/expenses" className={({ isActive }) => tabItemClass(isActive)}>
            {({ isActive }) => (
              <>
                <span className={cn('flex h-7 w-14 items-center justify-center rounded-full', isActive && 'bg-light-secondary-container')}>
                  <Symbol name="receipt_long" className="text-[22px]" filled={isActive} />
                </span>
                <span>Expenses</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/expenses/new"
            aria-label="Add expense"
            className="flex h-full flex-col items-center justify-center gap-0.5 font-label text-[11px] leading-tight text-light-primary"
          >
            <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-light-primary text-light-on-primary shadow-md shadow-light-primary/25">
              <Symbol name="add" className="text-[26px]" />
            </span>
            <span className="font-medium">Add</span>
          </NavLink>

          <NavLink to="/budgets" className={({ isActive }) => tabItemClass(isActive)}>
            {({ isActive }) => (
              <>
                <span className={cn('flex h-7 w-14 items-center justify-center rounded-full', isActive && 'bg-light-secondary-container')}>
                  <Symbol name="track_changes" className="text-[22px]" filled={isActive} />
                </span>
                <span>Budgets</span>
              </>
            )}
          </NavLink>

          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            aria-expanded={mobileMoreOpen}
            aria-haspopup="dialog"
            className={cn(tabItemClass(false), 'cursor-pointer border-0 bg-transparent focus-visible:outline-none')}
          >
            <span className="flex h-7 w-14 items-center justify-center rounded-full">
              <Symbol name="menu" className="text-[22px]" />
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>

      <MobileBottomSheet
        open={mobileMoreOpen}
        onOpenChange={setMobileMoreOpen}
        title="Menu"
        description={`${displayName} · ${email}`}
      >
        <div className="grid grid-cols-2 gap-2">
          {mobileMoreItems.map((item) => {
            const active = location.pathname === item.href || (item.href !== '/' && location.pathname.startsWith(`${item.href}/`))
            return (
              <NavLink
                key={item.href}
                to={item.href}
                onClick={() => setMobileMoreOpen(false)}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border p-3 font-label text-label-lg transition-colors',
                  active
                    ? 'border-light-outline-variant/40 bg-light-secondary-container text-light-on-secondary-container'
                    : 'border-light-outline-variant/50 bg-light-surface-container-low/50 text-light-on-surface hover:bg-light-surface-container-low'
                )}
              >
                <Symbol name={item.icon} className={cn('text-[20px]', active ? 'text-light-primary' : 'text-light-on-surface-variant')} />
                <span className="truncate">{item.label}</span>
              </NavLink>
            )
          })}
        </div>
        <div className="mt-3 border-t border-light-outline-variant pt-3">
          <button
            type="button"
            onClick={() => {
              setMobileMoreOpen(false)
              void signOut()
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 font-label text-label-lg text-light-error transition-colors hover:bg-light-error-container/40"
          >
            <Symbol name="logout" className="text-[20px]" />
            <span>Sign out</span>
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  )
}
