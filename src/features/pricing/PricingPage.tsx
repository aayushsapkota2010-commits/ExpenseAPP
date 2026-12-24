import { useState } from 'react'
import { Check, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../app/providers'
import { usePlan } from '../../shared/hooks/usePlan'
import { openBillingPortal, startCheckout } from '../../lib/billing/plan'
import { useNavigate } from 'react-router-dom'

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

export default function PricingPage() {
  const { user } = useAuth()
  const { plan, usage } = usePlan()
  const navigate = useNavigate()
  const [loading, setLoading] = useState<'checkout' | 'portal' | null>(null)

  const goCheckout = async () => {
    if (!user) { navigate('/login'); return }
    setLoading('checkout')
    try {
      const url = await startCheckout()
      window.location.href = url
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
      window.location.href = url
    } catch (e: any) {
      toast.error(e?.message || 'Could not open billing portal')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-gutter-lg">
      <div className="text-center">
        <p className="font-label text-label-lg font-semibold text-light-primary">Pricing</p>
        <h1 className="mt-2 font-headline text-headline-md text-light-on-surface">Simple, honest pricing</h1>
        <p className="mx-auto mt-2 max-w-xl font-body text-body-md text-light-on-surface-variant">
          Start free. Upgrade when you need unlimited households and AI-powered insights.
        </p>
      </div>

      <div className="grid gap-gutter-lg md:grid-cols-2">
        <div className="rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-xl">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Free</h2>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">For personal tracking</p>
            </div>
            <div className="text-right">
              <span className="font-headline text-headline-md text-light-on-surface">$0</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">/mo</span>
            </div>
          </div>
          <ul className="mt-6 flex flex-col gap-3">
            {freeFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2.5 font-body text-body-md text-light-on-surface">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-light-primary" aria-hidden="true" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            {!plan.is_pro ? (
              <div className="inline-flex w-full items-center justify-center rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface-variant">
                Current plan
              </div>
            ) : (
              <button type="button" onClick={goPortal} disabled={loading !== null} className="inline-flex w-full cursor-pointer items-center justify-center rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-high disabled:opacity-60">
                {loading === 'portal' ? 'Opening…' : 'Manage subscription'}
              </button>
            )}
          </div>
          {!plan.is_pro && (
            <p className="mt-3 text-center font-body text-body-sm text-light-on-surface-variant">
              {usage.expenses_this_month} / 100 expenses used this month
            </p>
          )}
        </div>

        <div className="relative rounded-2xl border border-light-primary/30 bg-light-surface-container-lowest p-gutter-xl ring-1 ring-light-primary/20">
          <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-light-primary-container/40 px-2.5 py-1 font-label text-label-md text-light-on-primary-container">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Recommended
          </span>
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Pro</h2>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">For power users & households</p>
            </div>
            <div className="text-right">
              <span className="font-headline text-headline-md text-light-on-surface">$8</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">/mo</span>
            </div>
          </div>
          <ul className="mt-6 flex flex-col gap-3">
            {proFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2.5 font-body text-body-md text-light-on-surface">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-light-primary" aria-hidden="true" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            {plan.is_pro ? (
              <button type="button" onClick={goPortal} disabled={loading !== null} className="inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary hover:bg-light-primary-container disabled:opacity-60">
                {loading === 'portal' ? 'Opening…' : 'Manage subscription'}
              </button>
            ) : (
              <button type="button" onClick={goCheckout} disabled={loading !== null} className="inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary hover:bg-light-primary-container disabled:opacity-60">
                {loading === 'checkout' ? 'Redirecting…' : 'Upgrade to Pro'}
              </button>
            )}
          </div>
          {plan.is_pro && (
            <p className="mt-3 text-center font-body text-body-sm text-light-on-surface-variant">
              {plan.cancel_at_period_end ? 'Cancels at period end' : 'Pro active'}
              {plan.current_period_end ? ` · renews ${new Date(plan.current_period_end).toLocaleDateString()}` : ''}
            </p>
          )}
        </div>
      </div>

      <p className="text-center font-body text-body-sm text-light-on-surface-variant">
        Payments are handled securely by Stripe. You can cancel anytime from the billing portal.
      </p>
    </div>
  )
}
