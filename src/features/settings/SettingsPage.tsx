import { useState, useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { CURRENCIES } from '../../shared/constants/currencies'
import {
  loadNotificationPrefs,
  readLocalNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPrefs,
} from '../../lib/notifications/preferences'
import { Bell, Lock, User, Wallet } from 'lucide-react'
import { toast } from 'sonner'

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'
const labelClass = 'font-label text-label-md text-light-on-surface'
const inputClass =
  'w-full rounded-xl border border-light-outline-variant/60 bg-light-surface-container-low px-3.5 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 transition-colors duration-150 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary'

export default function SettingsPage() {
  const { user } = useAuth()
  const { household, householdId } = useHousehold()
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<'profile' | 'currency' | 'notifications' | 'security'>('profile')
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
    { id: 'notifications' as const, label: 'Notifications', icon: Bell, hide: false },
    { id: 'security' as const, label: 'Security', icon: Lock, hide: false },
  ].filter((t) => !t.hide)

  const currentTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'profile'

  const notificationItems = [
    { key: 'budgetAlerts' as const, label: 'Budget threshold alerts', desc: 'Alert when spending reaches 75% or exceeds budget' },
    { key: 'aiAnomalies' as const, label: 'AI anomaly alerts', desc: 'Notify when an expense spikes above category average' },
    { key: 'weeklySummary' as const, label: 'Weekly spending summary', desc: 'Receive a weekly digest of household expenses' },
  ]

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
      <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
        {/* Left Section Nav (Tabs) */}
        <aside aria-label="Settings sections" role="tablist" className="flex flex-col gap-1 lg:sticky lg:top-24 lg:col-span-3">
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
                className={`inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left font-label text-label-lg transition-colors duration-150 ${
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
        <div className="flex flex-col gap-gutter-lg lg:col-span-9">
          {currentTab === 'profile' && (
            <section aria-label="Profile settings" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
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
            <section aria-label="Household currency settings" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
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
                        {c.code} ({c.symbol}) — {c.name}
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
            <section aria-label="Security settings" className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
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
