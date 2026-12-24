import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { Shield, Users, CreditCard, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'

type AdminUser = {
  id: string
  email: string | null
  full_name: string | null
  is_admin: boolean
  plan: string
  status: string
  current_period_end: string | null
  households_owned: number
  expenses_this_month: number
  created_at: string
}

export default function AdminPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [q, setQ] = useState('')

  const { data: profile } = useQuery({
    queryKey: ['my-profile-admin', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await (supabase.from('profiles') as any)
        .select('is_admin')
        .eq('id', user!.id)
        .maybeSingle()
      if (error) return { is_admin: false }
      return data as { is_admin: boolean }
    },
  })

  const { data: users = [], isLoading, error } = useQuery({
    queryKey: ['admin-users'],
    enabled: !!profile?.is_admin,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('admin_list_users')
      if (error) throw error
      return (data as AdminUser[]) || []
    },
  })

  const setPlan = useMutation({
    mutationFn: async ({ id, plan }: { id: string; plan: 'free' | 'pro' }) => {
      const { error } = await (supabase as any).rpc('admin_set_plan', { target_user_id: id, new_plan: plan })
      if (error) throw error
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success('Plan updated')
    },
    onError: (e: any) => toast.error(e?.message || 'Could not update plan'),
  })

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return users
    return users.filter((u) =>
      (u.email || '').toLowerCase().includes(needle) || (u.full_name || '').toLowerCase().includes(needle)
    )
  }, [users, q])

  const stats = useMemo(() => {
    const total = users.length
    const pro = users.filter((u) => u.plan === 'pro').length
    const mrr = pro * 8
    const expenses = users.reduce((s, u) => s + (u.expenses_this_month || 0), 0)
    return { total, pro, mrr, expenses }
  }, [users])

  if (profile && !profile.is_admin) return <Navigate to="/" replace />

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm border-b border-light-outline-variant/40 pb-gutter-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-label text-label-lg font-semibold text-light-primary">Admin</p>
          <h1 className="mt-1 font-headline text-headline-md text-light-on-surface">Users & subscriptions</h1>
          <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">Manage plans and monitor usage across the product.</p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-light-outline-variant/40 bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-md text-light-on-surface-variant">
          <Shield className="h-4 w-4 text-light-primary" aria-hidden="true" />
          Admin access
        </div>
      </div>

      <div className="grid gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Total users" value={String(stats.total)} />
        <StatCard icon={CreditCard} label="Pro subscribers" value={String(stats.pro)} />
        <StatCard icon={TrendingUp} label="MRR (est.)" value={`$${stats.mrr}`} />
        <StatCard icon={Shield} label="Expenses this month" value={String(stats.expenses)} />
      </div>

      <div className="rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
        <div className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">All users</h2>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by email or name…"
            className="w-full max-w-xs rounded-xl border border-light-outline-variant/60 bg-light-surface-container-low px-3.5 py-2 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
          />
        </div>

        {error && <p className="mt-4 font-body text-body-sm text-light-error">{(error as any)?.message || 'Could not load users (is the migration applied and are you an admin?)'}</p>}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className="border-b border-light-outline-variant/40 font-label text-label-md text-light-on-surface-variant">
                <th className="py-2.5 pr-4 font-semibold">User</th>
                <th className="py-2.5 pr-4 font-semibold">Plan</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 pr-4 font-semibold">Households</th>
                <th className="py-2.5 pr-4 font-semibold">Expenses (mo)</th>
                <th className="py-2.5 pr-4 font-semibold">Joined</th>
                <th className="py-2.5 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="font-body text-body-sm text-light-on-surface">
              {isLoading && (
                <tr><td colSpan={7} className="py-6 text-light-on-surface-variant">Loading…</td></tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-light-on-surface-variant">No users found.</td></tr>
              )}
              {filtered.map((u) => (
                <tr key={u.id} className="border-b border-light-outline-variant/20 last:border-0">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-light-on-surface">{u.full_name || '—'}</div>
                    <div className="text-light-on-surface-variant">{u.email}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 font-label text-label-md ${u.plan === 'pro' ? 'bg-light-primary-container/40 text-light-on-primary-container' : 'bg-light-surface-container-low text-light-on-surface-variant'}`}>
                      {u.plan === 'pro' ? 'Pro' : 'Free'}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-light-on-surface-variant">{u.status}</td>
                  <td className="py-3 pr-4">{u.households_owned}</td>
                  <td className="py-3 pr-4">{u.expenses_this_month}</td>
                  <td className="py-3 pr-4 text-light-on-surface-variant">{new Date(u.created_at).toLocaleDateString()}</td>
                  <td className="py-3">
                    {u.plan === 'pro' ? (
                      <button
                        type="button"
                        disabled={setPlan.isPending}
                        onClick={() => setPlan.mutate({ id: u.id, plan: 'free' })}
                        className="cursor-pointer rounded-full border border-light-outline-variant/50 px-3 py-1 font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-60"
                      >
                        Set Free
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={setPlan.isPending}
                        onClick={() => setPlan.mutate({ id: u.id, plan: 'pro' })}
                        className="cursor-pointer rounded-full bg-light-primary px-3 py-1 font-label text-label-md text-light-on-primary hover:bg-light-primary-container disabled:opacity-60"
                      >
                        Grant Pro
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 font-body text-body-sm text-light-on-surface-variant">
          "Grant/Set" updates the plan in the database (manual override). Real billing state is driven by Stripe webhooks.
        </p>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-md">
      <div className="flex items-center justify-between">
        <span className="font-label text-label-md text-light-on-surface-variant">{label}</span>
        <Icon className="h-4 w-4 text-light-primary" aria-hidden="true" />
      </div>
      <div className="mt-2 font-headline text-headline-sm text-light-on-surface">{value}</div>
    </div>
  )
}
