import { useState, useEffect } from 'react'
import { NavLink, Outlet, Navigate } from 'react-router-dom'
import { useAuth } from '../../app/providers'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import {
  LogOut,
  LayoutDashboard,
  CreditCard,
  BarChart3,
  Settings,
  Users,
  RefreshCw,
  Tags,
  Target,
  Sparkles,
  Menu,
  X,
  Wallet,
  Landmark,
  BadgeDollarSign,
  Shield,
} from 'lucide-react'
import { cn } from '../../shared/components/ui/button'
import { CommandPalette } from '../../shared/components/CommandPalette'

const navItems = [
  { href: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/expenses', icon: CreditCard, label: 'Expenses' },
  { href: '/bank-accounts', icon: Landmark, label: 'Bank Accounts' },
  { href: '/categories', icon: Tags, label: 'Categories' },
  { href: '/budgets', icon: Target, label: 'Budgets' },
  { href: '/reports', icon: BarChart3, label: 'Reports' },
  { href: '/recurring', icon: RefreshCw, label: 'Recurring' },
  { href: '/ai-insights', icon: Sparkles, label: 'AI Insights' },
  { href: '/household', icon: Users, label: 'Household' },
  { href: '/pricing', icon: BadgeDollarSign, label: 'Pricing' },
  { href: '/settings', icon: Settings, label: 'Settings' },
]

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-label text-label-lg font-semibold transition-colors duration-150',
    isActive
      ? 'border-light-outline-variant/50 bg-light-surface-container-low text-light-primary'
      : 'border-transparent text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary'
  )

export default function Layout() {
  const { user, signOut, isConfigured } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)

  const { data: profile } = useQuery({
    queryKey: ['my-profile-nav', user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await (supabase.from('profiles') as any).select('is_admin').eq('id', user!.id).maybeSingle()
      return (data as { is_admin?: boolean } | null) ?? null
    },
  })

  const visibleNavItems = profile?.is_admin ? [...navItems, { href: '/admin', icon: Shield, label: 'Admin' }] : navItems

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

  if (!isConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
            <Wallet className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Setup required</h1>
          <p className="mt-1 text-sm text-slate-500">Connect Supabase to get started</p>
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm text-slate-600">
            <p className="font-medium text-slate-700">Add your credentials to .env:</p>
            <ul className="mt-2 space-y-1 text-xs text-slate-500">
              <li>1. Create a project at <a href="https://supabase.com" className="text-teal-700 underline underline-offset-2">supabase.com</a></li>
              <li>2. Copy the Project URL and anon public key</li>
              <li className="mt-1 rounded bg-white p-2 font-mono text-[11px] text-slate-700">VITE_SUPABASE_URL=https://your-project.supabase.co</li>
              <li className="rounded bg-white p-2 font-mono text-[11px] text-slate-700">VITE_SUPABASE_ANON_KEY=your-anon-key</li>
              <li>3. Run the migration SQL and restart the dev server</li>
            </ul>
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const email = user.email ?? ''
  const fullName = (user.user_metadata?.full_name as string | undefined)?.trim()
  const displayName = fullName || email.split('@')[0] || 'User'
  const initial = displayName.charAt(0).toUpperCase() || 'U'

  return (
    <div className="flex min-h-screen flex-col bg-light-surface text-light-on-surface">
      <CommandPalette />
      {!isOnline && (
        <div className="bg-warning px-4 py-2 text-center font-label text-label-md text-light-on-primary">
          You are offline. Changes will sync when you reconnect.
        </div>
      )}

      <header className="sticky top-0 z-50 border-b border-light-outline-variant/40 bg-light-surface-container-lowest/95 backdrop-blur supports-[backdrop-filter]:bg-light-surface-container-lowest/90">
        <div className="flex h-16 w-full items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-light-primary text-light-on-primary">
                <Wallet className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="whitespace-nowrap font-label text-title-md font-semibold text-light-on-surface">Expense Manager</span>
            </NavLink>

            <span className="hidden h-5 w-px shrink-0 bg-light-outline-variant/50 lg:block" aria-hidden="true" />

            <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 lg:flex">
              {visibleNavItems.map((item) => (
                <NavLink key={item.href} to={item.href} end={item.href === '/'} className={navLinkClass}>
                  <item.icon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-light-on-surface-variant transition-colors hover:bg-light-surface-container-low hover:text-light-on-surface lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-light-outline-variant/40 bg-light-surface-container-lowest lg:hidden">
            <nav className="grid gap-1 px-4 py-gutter-md sm:px-6 lg:px-8">
              {visibleNavItems.map((item) => (
                <NavLink
                  key={item.href}
                  to={item.href}
                  end={item.href === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 font-label text-label-lg font-semibold transition-colors',
                      isActive
                        ? 'bg-light-surface-container-low text-light-primary'
                        : 'text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary'
                    )
                  }
                >
                  <item.icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  void signOut()
                }}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 font-label text-label-md text-light-error transition-colors hover:bg-light-error-container hover:text-light-on-error-container"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-gutter-lg py-gutter-xl md:px-gutter-xl">
        <Outlet />
      </main>

      <footer className="border-t border-light-outline-variant/40 bg-light-surface-container-lowest/70">
        <div className="flex w-full flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <NavLink to="/settings" className="group inline-flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-light-primary font-label text-label-md text-light-on-primary">
              {initial}
            </span>
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-label text-label-lg font-semibold text-light-on-surface transition-colors group-hover:text-light-primary">{displayName}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">· {email}</span>
            </span>
          </NavLink>

          <div className="flex items-center gap-3">
            <NavLink
              to="/settings"
              className="font-label text-label-lg font-semibold text-light-on-surface-variant transition-colors hover:text-light-on-surface"
            >
              Account Settings
            </NavLink>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-3.5 py-1.5 font-label text-label-lg font-semibold text-light-on-surface-variant transition-colors hover:border-light-error-container hover:bg-light-error-container hover:text-light-on-error-container"
            >
              <LogOut className="h-[16px] w-[16px]" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
