import { lazy, Suspense, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { usePlan } from '../../shared/hooks/usePlan'
import { CURRENCIES } from '../../shared/constants/currencies'
import {
  loadNotificationPrefs,
  readLocalNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPrefs,
} from '../../lib/notifications/preferences'
import { Bell, Copy, Lock, Sparkles, User, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { formatProPricePeriod, openBillingPortal, startCheckout } from '../../lib/billing/plan'
import { getWebBaseUrl, openExternalUrl, isNativeApp } from '../../lib/native/platform'

const NativeSettingsView = lazy(() => import('../native/views/NativeSettingsView'))

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const labelClass = 'font-label text-label-md text-light-on-surface'
const inputClass =
  'w-full rounded-xl border border-light-outline-variant/60 bg-light-surface-container-low px-3.5 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary'

export default function SettingsPage() {
  const { user, signOut } = useAuth()
  const { household, householdId } = useHousehold()
  const { plan, usage, proPrice } = usePlan()
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<'profile' | 'currency' | 'billing' | 'notifications' | 'security'>('profile')
  const [billingLoading, setBillingLoading] = useState<'checkout' | 'portal' | null>(null)
  const [fullName, setFullName] = useState('')
  const [currencyCode, setCurrencyCode] = useState('USD')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => readLocalNotificationPrefs())

  useEffect(() => {
    if (user?.user_metadata?.full_name) {
      setFullName(user.user_metadata.full_name)
    }
  }, [user])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    loadNotificationPrefs(user.id).then((loaded) => {
      if (active) setPrefs(loaded)
    })
    return () => {
      active = false
    }
  }, [user?.id])

  useEffect(() => {
    if (household?.currency_code) {
      setCurrencyCode(household.currency_code)
    }
  }, [household])

  const profileMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({
        data: { full_name: fullName.trim() },
      })
      if (error) throw error
    },
    onSuccess: () => toast.success('Profile updated'),
    onError: (err: any) => toast.error(err.message || 'Failed to update profile'),
  })

  const currencyMutation = useMutation({
    mutationFn: async () => {
      if (!householdId) throw new Error('No household found')
      const { error } = await (supabase as any)
        .from('households')
        .update({ currency_code: currencyCode })
        .eq('id', householdId)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['household'] })
      toast.success(`Default currency updated to ${currencyCode}`)
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update currency'),
  })

  const passwordMutation = useMutation({
    mutationFn: async () => {
      if (newPassword.length < 6) throw new Error('Password must be at least 6 characters')
      if (newPassword !== confirmPassword) throw new Error('Passwords do not match')
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
    },
    onSuccess: () => {
      setNewPassword('')
      setConfirmPassword('')
      toast.success('Password updated')
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update password'),
  })

  const togglePref = (key: keyof NotificationPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    saveNotificationPrefs(user?.id, next).catch((error: any) => {
      toast.error(error.message || 'Failed to save notification preference')
    })
    toast.success('Notification preference saved')
  }

  const tabs = [
    { id: 'profile' as const, label: 'Profile', icon: User, hide: false },
    { id: 'currency' as const, label: 'Household Currency', icon: Wallet, hide: !household },
    { id: 'billing' as const, label: 'Plan & Billing', icon: Sparkles, hide: false },
    { id: 'notifications' as const, label: 'Notifications', icon: Bell, hide: false },
    { id: 'security' as const, label: 'Security', icon: Lock, hide: false },
  ].filter((t) => !t.hide)

  const { data: referral } = useQuery({
    queryKey: ['my-referral', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_my_referral_stats')
      if (error) return null
      const row = Array.isArray(data) ? data[0] : data
      return row as { referral_code: string; total_invited: number; activated_count: number } | null
    },
  })

  const referralLink = referral?.referral_code ? `${getWebBaseUrl()}/register?ref=${referral.referral_code}` : ''

  const currentTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'profile'

  const notificationItems = [
    { key: 'budgetAlerts' as const, label: 'Budget threshold alerts', desc: 'Alert when spending reaches 75% or exceeds budget' },
    { key: 'aiAnomalies' as const, label: 'AI anomaly alerts', desc: 'Notify when an expense spikes above category average' },
    { key: 'weeklySummary' as const, label: 'Weekly spending summary', desc: 'Receive a weekly digest of household expenses' },
    { key: 'billRenewals' as const, label: 'Bill renewal reminders', desc: 'Email a reminder up to 7 days before a bill or subscription renews' },
  ]

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-44" /></div>}>
        <NativeSettingsView
          activeTab={currentTab}
          onTabChange={setActiveTab}
          householdName={household?.name}
          email={user?.email ?? ''}
          displayName={(user?.user_metadata?.full_name as string | undefined)?.trim() || user?.email?.split('@')[0] || 'User'}
          fullName={fullName}
          onFullNameChange={setFullName}
          onSaveProfile={() => profileMutation.mutate()}
          profileSaving={profileMutation.isPending}
          currencyCode={currencyCode}
          onCurrencyCodeChange={setCurrencyCode}
          currencies={CURRENCIES}
          onUpdateCurrency={() => currencyMutation.mutate()}
          currencySaving={currencyMutation.isPending}
          showCurrency={!!household}
          prefs={prefs}
          onTogglePref={togglePref}
          newPassword={newPassword}
          onNewPasswordChange={setNewPassword}
          confirmPassword={confirmPassword}
          onConfirmPasswordChange={setConfirmPassword}
          onChangePassword={() => passwordMutation.mutate()}
          passwordSaving={passwordMutation.isPending}
          onSignOut={() => void signOut()}
          planIsPro={plan.is_pro}
          planStatus={plan.status}
          planCancelAtPeriodEnd={plan.cancel_at_period_end}
          planPeriodEnd={plan.current_period_end}
          planMonthlyLimit={plan.monthly_expense_limit}
          planHouseholdLimit={plan.household_limit}
          usageExpensesThisMonth={usage.expenses_this_month}
          usageHouseholdsOwned={usage.households_owned}
          billingLoading={billingLoading}
          onManageBilling={async () => { setBillingLoading('portal'); try { await openExternalUrl(await openBillingPortal()) } catch (e: any) { toast.error(e?.message || 'Could not open billing portal') } finally { setBillingLoading(null) } }}
          onUpgrade={async () => { setBillingLoading('checkout'); try { await openExternalUrl(await startCheckout()) } catch (e: any) { toast.error(e?.message || 'Could not start checkout') } finally { setBillingLoading(null) } }}
          proPriceLabel={proPrice?.label ?? null}
          proPricePeriod={formatProPricePeriod(proPrice)}
          referralLink={referralLink}
          referralStats={referral ? { total_invited: referral.total_invited, activated_count: referral.activated_count } : null}
          onCopyReferral={async () => { await navigator.clipboard.writeText(referralLink); toast.success('Referral link copied') }}
        />
      </Suspense>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-sm sm:flex-row sm:items-center">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">Settings</h1>
          <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
            Manage your profile, household currency, notifications, and security.
          </p>
        </div>
        {household?.name && (
          <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-light-outline-variant/40 bg-light-surface-container-lowest px-3 py-1.5 sm:self-auto">
            <span className="h-2 w-2 rounded-full bg-light-primary" aria-hidden="true" />
            <span className="font-label text-label-md text-light-on-surface-variant">Workspace: {household.name}</span>
          </div>
        )}
      </div>

      {/* Two-Column Settings Layout */}
      <div className="grid grid-cols-1 items-start gap-gutter-md lg:grid-cols-12 lg:gap-gutter-xl">
        {/* Left Section Nav (Tabs) */}
        <aside
          aria-label="Settings sections"
          role="tablist"
          className="flex flex-row gap-2 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:col-span-3 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = tab.id === currentTab
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-left font-label text-label-lg transition-colors duration-150 lg:w-full lg:py-2 ${
                  isActive
                    ? 'border-light-outline-variant/40 bg-light-surface-container-lowest text-light-on-surface'
                    : 'border-transparent text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-light-primary' : ''}`} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </aside>

        {/* Right Settings Panel */}
        <div className="flex min-w-0 flex-col gap-gutter-lg lg:col-span-9">
          {currentTab === 'profile' && (
            <section aria-label="Profile settings" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-4 sm:p-gutter-lg">
              <div className="border-b border-light-outline-variant/25 pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface">Profile</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">Your account details and display identity.</p>
              </div>

              <form
                className="flex flex-col gap-gutter-md"
                onSubmit={(e) => {
                  e.preventDefault()
                  profileMutation.mutate()
                }}
              >
                <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className={labelClass}>Email</span>
                    <input
                      type="email"
                      value={user?.email ?? ''}
                      readOnly
                      className="w-full rounded-xl border border-light-outline-variant/50 bg-light-surface-container-low px-3.5 py-2 font-body text-body-md text-light-on-surface-variant focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={labelClass}>Display Name</span>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your name"
                      className={inputClass}
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-1">
                  <button type="submit" disabled={profileMutation.isPending} className={pillPrimary}>
                    {profileMutation.isPending ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {currentTab === 'currency' && household && (
            <section aria-label="Household currency settings" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-4 sm:p-gutter-lg">
              <div className="border-b border-light-outline-variant/25 pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface">Household Currency</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">Default currency for {household.name}</p>
              </div>

              <form
                className="flex flex-col items-stretch gap-gutter-md sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault()
                  currencyMutation.mutate()
                }}
              >
                <label className="flex flex-1 flex-col gap-1.5">
                  <span className={labelClass}>Default Currency</span>
                  <select
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value)}
                    className={`${inputClass} cursor-pointer`}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) â€” {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={currencyMutation.isPending} className={`${pillPrimary} shrink-0`}>
                  {currencyMutation.isPending ? 'Updating...' : 'Update Currency'}
                </button>
              </form>
            </section>
          )}

          {currentTab === 'billing' && (
            <section aria-label="Plan and billing" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-4 sm:p-gutter-lg">
              <div className="border-b border-light-outline-variant/25 pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface">Plan & Billing</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">Your subscription, usage, and referral link.</p>
              </div>

              <div className="grid gap-gutter-md sm:grid-cols-2">
                <div className="rounded-xl border border-light-outline-variant/30 bg-light-surface-container-low p-gutter-md">
                  <p className="font-label text-label-md text-light-on-surface-variant">Current plan</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-headline text-headline-sm text-light-on-surface">{plan.is_pro ? 'Pro' : 'Free'}</span>
                    <span className={`inline-flex rounded-full px-2 py-0.5 font-label text-label-md ${plan.is_pro ? 'bg-light-primary-container/40 text-light-on-primary-container' : 'bg-light-surface-container-high text-light-on-surface-variant'}`}>
                      {plan.status}
                    </span>
                  </div>
                  <p className="mt-2 font-body text-body-sm text-light-on-surface-variant">
                    {plan.is_pro
                      ? (plan.cancel_at_period_end ? 'Cancels at period end' : 'Unlimited households, expenses, and AI features.')
                      : '1 household Â· 100 expenses/month Â· AI locked.'}
                  </p>
                  {plan.current_period_end && (
                    <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                      Renews {new Date(plan.current_period_end).toLocaleDateString()}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-light-outline-variant/30 bg-light-surface-container-low p-gutter-md">
                  <p className="font-label text-label-md text-light-on-surface-variant">Usage this month</p>
                  <p className="mt-2 font-body text-body-md text-light-on-surface">
                    <span className="font-semibold">{usage.expenses_this_month}</span>
                    <span className="text-light-on-surface-variant"> / {plan.is_pro ? 'âˆž' : plan.monthly_expense_limit} expenses</span>
                  </p>
                  <p className="mt-1 font-body text-body-md text-light-on-surface">
                    <span className="font-semibold">{usage.households_owned}</span>
                    <span className="text-light-on-surface-variant"> / {plan.is_pro ? 'âˆž' : plan.household_limit} households owned</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-gutter-sm">
                {plan.is_pro ? (
                  <button
                    type="button"
                    disabled={billingLoading !== null}
                    onClick={async () => { setBillingLoading('portal'); try { await openExternalUrl(await openBillingPortal()) } catch (e: any) { toast.error(e?.message || 'Could not open billing portal') } finally { setBillingLoading(null) } }}
                    className={pillSecondary}
                  >
                    {billingLoading === 'portal' ? 'Openingâ€¦' : 'Manage billing'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={billingLoading !== null}
                    onClick={async () => { setBillingLoading('checkout'); try { await openExternalUrl(await startCheckout()) } catch (e: any) { toast.error(e?.message || 'Could not start checkout') } finally { setBillingLoading(null) } }}
                    className={pillPrimary}
                  >
                    {billingLoading === 'checkout'
                      ? 'Redirectingâ€¦'
                      : proPrice?.label
                        ? `Upgrade to Pro â€” ${proPrice.label}${formatProPricePeriod(proPrice)}`
                        : 'Upgrade to Pro'}
                  </button>
                )}
                <Link to="/pricing" className={pillSecondary}>View pricing</Link>
              </div>

              <div className="border-t border-light-outline-variant/25 pt-gutter-md">
                <p className="font-label text-label-lg text-light-on-surface">Invite friends</p>
                <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                  Share your link. When a friend signs up, itâ€™s tracked in your referral stats.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input readOnly value={referralLink || 'Generating your linkâ€¦'} className={`${inputClass} flex-1`} />
                  <button
                    type="button"
                    disabled={!referralLink}
                    onClick={async () => { await navigator.clipboard.writeText(referralLink); toast.success('Referral link copied') }}
                    className={pillSecondary}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copy
                  </button>
                </div>
                {referral && (
                  <p className="mt-2 font-body text-body-sm text-light-on-surface-variant">
                    {referral.total_invited} invited Â· {referral.activated_count} activated
                  </p>
                )}
              </div>
            </section>
          )}

          {currentTab === 'notifications' && (
            <section aria-label="Notification preferences" className="flex flex-col gap-gutter-sm rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
              <div className="border-b border-light-outline-variant/25 pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface">Notifications</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">Choose which alerts you want to receive.</p>
                <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                  Budget alerts are emailed to every household member who has them enabled.
                </p>
              </div>

              <div className="divide-y divide-light-outline-variant/25">
                {notificationItems.map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-gutter-md py-3.5">
                    <div>
                      <p className="font-label text-label-lg text-light-on-surface">{item.label}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs[item.key]}
                      aria-label={`Toggle ${item.label}`}
                      onClick={() => togglePref(item.key)}
                      className={`flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-150 ${
                        prefs[item.key] ? 'justify-end bg-light-primary' : 'justify-start bg-light-outline-variant/60'
                      }`}
                    >
                      <span className="h-5 w-5 rounded-full bg-light-on-primary shadow-sm" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {currentTab === 'security' && (
            <section aria-label="Security settings" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-4 sm:p-gutter-lg">
              <div className="border-b border-light-outline-variant/25 pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface">Security</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">Update your password</p>
              </div>

              <form
                className="flex flex-col gap-gutter-md"
                onSubmit={(e) => {
                  e.preventDefault()
                  passwordMutation.mutate()
                }}
              >
                <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className={labelClass}>New Password</span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className={inputClass}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={labelClass}>Confirm Password</span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className={inputClass}
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-1">
                  <button type="submit" disabled={!newPassword || passwordMutation.isPending} className={pillSecondary}>
                    {passwordMutation.isPending ? 'Updating...' : 'Change Password'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}




