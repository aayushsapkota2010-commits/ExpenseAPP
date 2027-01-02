import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, CircleAlert, Loader2, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { App as CapApp } from '@capacitor/app'
import { useAuth } from '../../app/providers'
import { usePlan } from '../../shared/hooks/usePlan'
import { formatProPricePeriod, openBillingPortal, startCheckout } from '../../lib/billing/plan'
import { openExternalUrl, isNativeApp } from '../../lib/native/platform'

const NativePricingView = lazy(() => import('../native/views/NativePricingView'))

const freeFeatures = [
  '1 household',
  'Up to 100 expenses / month',
  'Manual + bank-synced expenses',
  'Budgets, reports, CSV export',
  'Email budget alerts',
]

const proFeatures = [
  'Unlimited households',
  'Unlimited expenses',
  'AI Insights, chat coach & receipt OCR',
  'Everything in Free',
  'Priority support',
]

const pillPrimary =
  'inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg font-semibold text-light-on-primary transition-colors hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2'
const pillSecondary =
  'inline-flex w-full cursor-pointer items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-lg py-2.5 font-label text-label-lg font-semibold text-light-on-surface transition-colors hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2'
const pillCurrent =
  'inline-flex w-full items-center justify-center gap-2 rounded-full border border-light-primary/30 bg-light-primary-container/20 px-gutter-lg py-2.5 font-label text-label-lg font-semibold text-light-primary'
const pillMuted =
  'inline-flex w-full items-center justify-center gap-2 rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg font-semibold text-light-on-surface-variant'

function formatDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

type PlanCardProps = {
  name: string
  description: string
  price: string | null
  period?: string
  pricePending?: boolean
  features: string[]
  isCurrent: boolean
  statusReady: boolean
  children: ReactNode
}

function PlanCard({ name, description, price, period = '/mo', pricePending = false, features, isCurrent, statusReady, children }: PlanCardProps) {
  const selected = isCurrent && statusReady
  return (
    <article
      aria-current={selected ? 'true' : undefined}
      aria-label={`${name} plan${selected ? ', your current plan' : ''}`}
      className={`flex flex-col rounded-2xl border p-gutter-xl transition-colors ${
        selected
          ? 'border-light-primary/60 bg-light-surface-container-lowest ring-1 ring-light-primary/20'
          : 'border-light-outline-variant/40 bg-light-surface-container-lowest'
      }`}
    >
      <div className="flex items-start justify-between gap-gutter-md">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-headline-sm text-light-on-surface">{name}</h2>
            {selected && (
              <span className="inline-flex items-center gap-1 rounded-full bg-light-primary/10 px-2.5 py-0.5 font-label text-label-md font-semibold text-light-primary">
                <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Current plan
              </span>
            )}
          </div>
          <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">{description}</p>
        </div>
        <div className="shrink-0 text-right">
          {price ? (
            <>
              <span className="font-headline text-headline-md tabular-nums text-light-on-surface">{price}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">{period}</span>
            </>
          ) : pricePending ? (
            <span className="font-headline text-headline-md tabular-nums text-light-on-surface-variant">…</span>
          ) : (
            <span className="font-label text-label-md text-light-on-surface-variant">See checkout</span>
          )}
        </div>
      </div>

      <ul className="mt-6 flex flex-col gap-3">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 font-body text-body-md text-light-on-surface">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-light-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-gutter-xl">{children}</div>
    </article>
  )
}

export default function PricingPage() {
  const { user } = useAuth()
  const { plan, usage, isPlanLoading, isPlanFetching, isPlanError, proPrice, isProPriceLoading, refetch } = usePlan()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [loading, setLoading] = useState<'checkout' | 'portal' | null>(null)

  useEffect(() => {
    void refetch()
  }, [refetch])

  useEffect(() => {
    if (!isNativeApp()) return
    let sub: { remove: () => Promise<void> } | null = null
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void refetch()
    }).then((handle) => { sub = handle })
    return () => { void sub?.remove() }
  }, [refetch])

  const statusReady = !isPlanLoading && !isPlanError
  const isFree = !plan.is_pro
  const expenseLimit = plan.monthly_expense_limit || 100
  const usageCount = usage.expenses_this_month
  const usagePercent = Math.min(100, Math.round((usageCount / expenseLimit) * 100))
  const renewalDate = formatDate(plan.current_period_end)
  const proPeriod = formatProPricePeriod(proPrice)
  const proUpgradeLabel = proPrice?.label
    ? `Upgrade to Pro - ${proPrice.label}${proPeriod}`
    : 'Upgrade to Pro'
  const billingNotice = searchParams.get('billing')

  useEffect(() => {
    if (billingNotice !== 'success') return
    void refetch()
    const t1 = window.setTimeout(() => { void refetch() }, 2000)
    const t2 = window.setTimeout(() => { void refetch() }, 5000)
    return () => { window.clearTimeout(t1); window.clearTimeout(t2) }
  }, [billingNotice, refetch])

  const goCheckout = async () => {
    if (!user) {
      navigate('/login')
      return
    }
    setLoading('checkout')
    try {
      const url = await startCheckout()
      await openExternalUrl(url)
    } catch (e: any) {
      toast.error(e?.message || 'Could not start checkout')
    } finally {
      setLoading(null)
    }
  }

  const goPortal = async () => {
    setLoading('portal')
    try {
      const url = await openBillingPortal()
      await openExternalUrl(url)
    } catch (e: any) {
      toast.error(e?.message || 'Could not open billing portal')
    } finally {
      setLoading(null)
    }
  }

  const dismissNotice = () => {
    setSearchParams(
      (prev) => {
        prev.delete('billing')
        return prev
      },
      { replace: true }
    )
  }

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-44" /></div>}>
        <NativePricingView
          plan={plan}
          usage={usage}
          statusReady={statusReady}
          isPlanLoading={isPlanLoading}
          isPlanError={isPlanError}
          isPlanFetching={isPlanFetching}
          proPrice={proPrice}
          isProPriceLoading={isProPriceLoading}
          billingNotice={billingNotice}
          actionLoading={loading}
          onUpgrade={goCheckout}
          onManage={goPortal}
          onRefresh={() => { void refetch() }}
          onDismissNotice={dismissNotice}
        />
      </Suspense>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-gutter-lg">
      <div className="text-center">
        <h1 className="font-headline text-headline-lg text-light-on-surface">Simple, honest pricing</h1>
        <p className="mx-auto mt-2 max-w-xl font-body text-body-md text-light-on-surface-variant">
          Start free. Move to Pro for unlimited households, unlimited expenses, and AI insights.
        </p>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-gutter-md rounded-2xl border px-gutter-lg py-gutter-md ${
          isPlanError
            ? 'border-light-error/40 bg-light-error-container/30'
            : 'border-light-outline-variant/40 bg-light-surface-container-low'
        }`}
      >
        <div className="flex min-w-0 items-start gap-gutter-md">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isPlanError
                ? 'bg-light-error-container text-light-on-error-container'
                : 'bg-light-primary/10 text-light-primary'
            }`}
          >
            {isPlanError ? (
              <CircleAlert className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            ) : isPlanLoading ? (
              <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Check className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="font-label text-label-md text-light-on-surface-variant">Your current plan</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-headline text-headline-sm text-light-on-surface">
                {isPlanLoading ? 'Checking…' : isPlanError ? 'Unavailable' : plan.is_pro ? 'Pro' : 'Free'}
              </span>
              {statusReady && (
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 font-label text-label-md font-semibold ${
                    plan.is_pro
                      ? 'bg-light-primary/10 text-light-primary'
                      : 'bg-light-surface-container-high text-light-on-surface-variant'
                  }`}
                >
                  {plan.is_pro
                    ? plan.cancel_at_period_end
                      ? 'Cancels at period end'
                      : 'Subscription active'
                    : 'Free'}
                </span>
              )}
            </div>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
              {isPlanLoading
                ? 'Confirming your subscription details'
                : isPlanError
                  ? 'We could not load your subscription details. Retry to see which plan you are on.'
                  : plan.is_pro
                    ? `Unlimited households, expenses, and AI insights${
                        renewalDate ? ` · ${plan.cancel_at_period_end ? 'ends' : 'renews'} ${renewalDate}` : ''
                      }`
                    : `1 household · ${expenseLimit} expenses/month · ${usageCount} / ${expenseLimit} used this month`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isPlanFetching}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-3.5 py-1.5 font-label text-label-md font-semibold text-light-on-surface-variant transition-colors hover:bg-light-surface-container hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isPlanFetching ? 'animate-spin' : ''}`} strokeWidth={1.75} aria-hidden="true" />
          {isPlanFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {billingNotice === 'cancelled' && (
        <div className="flex items-center justify-between gap-gutter-md rounded-xl border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-md py-3">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Checkout cancelled. Your current plan is unchanged.
          </p>
          <button
            type="button"
            onClick={dismissNotice}
            aria-label="Dismiss notice"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}
      {billingNotice === 'success' && (
        <div className="flex items-center justify-between gap-gutter-md rounded-xl border border-light-primary/30 bg-light-primary/5 px-gutter-md py-3">
          <p className="font-body text-body-sm text-light-on-surface">
            Subscription updated. Your plan status will refresh shortly.
          </p>
          <button
            type="button"
            onClick={dismissNotice}
            aria-label="Dismiss notice"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid items-stretch gap-gutter-lg md:grid-cols-2">
        <PlanCard
          name="Free"
          description="For personal tracking"
          price="$0"
          features={freeFeatures}
          isCurrent={isFree}
          statusReady={statusReady}
        >
          {!statusReady ? (
            <div className={pillMuted}>{isPlanLoading ? 'Checking plan…' : 'Plan unavailable'}</div>
          ) : isFree ? (
            <div className="flex flex-col gap-gutter-md">
              <div>
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-light-on-surface-variant">Expenses this month</span>
                  <span className="font-label text-label-md tabular-nums text-light-on-surface">
                    {usageCount} / {expenseLimit}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-light-surface-container-high">
                  <div
                    className={`h-full rounded-full ${usageCount >= expenseLimit ? 'bg-warning' : 'bg-light-primary'}`}
                    style={{ width: `${usagePercent}%` }}
                  />
                </div>
              </div>
              <div className={pillCurrent}>
                <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Your current plan
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <button type="button" onClick={goPortal} disabled={loading !== null} className={pillSecondary}>
                {loading === 'portal' ? 'Opening…' : 'Manage subscription'}
              </button>
              <p className="text-center font-body text-body-sm text-light-on-surface-variant">
                Change or cancel your Pro subscription
              </p>
            </div>
          )}
        </PlanCard>

        <PlanCard
          name="Pro"
          description="For power users & households"
          price={proPrice?.label ?? null}
          period={proPeriod}
          pricePending={isProPriceLoading}
          features={proFeatures}
          isCurrent={!isFree}
          statusReady={statusReady}
        >
          {!statusReady ? (
            <div className={pillMuted}>{isPlanLoading ? 'Checking plan…' : 'Plan unavailable'}</div>
          ) : !isFree ? (
            <div className="flex flex-col gap-gutter-sm">
              <div className={pillCurrent}>
                <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Your current plan
              </div>
              <button type="button" onClick={goPortal} disabled={loading !== null} className={pillSecondary}>
                {loading === 'portal' ? 'Opening…' : 'Manage billing'}
              </button>
              <p className="text-center font-body text-body-sm text-light-on-surface-variant">
                {plan.cancel_at_period_end
                  ? `Cancels${renewalDate ? ` on ${renewalDate}` : ' at period end'}`
                  : renewalDate
                    ? `Renews ${renewalDate}`
                    : 'Unlimited households, expenses, and AI insights'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <button type="button" onClick={goCheckout} disabled={loading !== null} className={pillPrimary}>
                {loading === 'checkout' ? 'Redirecting…' : proUpgradeLabel}
              </button>
              <p className="text-center font-body text-body-sm text-light-on-surface-variant">
                Cancel anytime from the billing portal
              </p>
            </div>
          )}
        </PlanCard>
      </div>

      <p className="text-center font-body text-body-sm text-light-on-surface-variant">
        Payments are handled securely by Stripe. You can cancel anytime from the billing portal.
      </p>
    </div>
  )
}



