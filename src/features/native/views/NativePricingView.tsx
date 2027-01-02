import { NatSymbol } from '../components'
import type { PlanInfo, ProPriceInfo, UsageInfo } from '../../../lib/billing/plan'
import { formatProPricePeriod } from '../../../lib/billing/plan'

export interface NativePricingProps {
  plan: PlanInfo
  usage: UsageInfo
  statusReady: boolean
  isPlanLoading: boolean
  isPlanError: boolean
  isPlanFetching: boolean
  proPrice: ProPriceInfo | null
  isProPriceLoading: boolean
  billingNotice: string | null
  actionLoading: 'checkout' | 'portal' | null
  onUpgrade: () => void
  onManage: () => void
  onRefresh: () => void
  onDismissNotice: () => void
}

const proFeatures = [
  'Unlimited bank & UPI statement imports',
  'AI Financial Coach & anomaly alerts',
  '6-month trend reports & CSV export',
]

const starterFeatures = [
  'Up to 2 household members',
  '5 active category budgets',
]

function formatDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function NativePricingView({
  plan,
  statusReady,
  isPlanLoading,
  isPlanError,
  isPlanFetching,
  proPrice,
  isProPriceLoading,
  billingNotice,
  actionLoading,
  onUpgrade,
  onManage,
  onRefresh,
  onDismissNotice,
}: NativePricingProps) {
  const isPro = statusReady && plan.is_pro
  const isFree = statusReady && !plan.is_pro
  const renewalDate = formatDate(plan.current_period_end)
  const proPeriod = formatProPricePeriod(proPrice)
  const priceText = proPrice?.label ?? (isProPriceLoading ? '…' : '$9')
  const periodText = proPeriod === '/mo' ? '/ month' : proPeriod.replace('/', '/ ')
  const proButtonLabel = !statusReady
    ? isPlanLoading ? 'Checking plan…' : 'Plan unavailable'
    : isPro
      ? actionLoading === 'portal' ? 'Opening…' : 'Manage billing'
      : actionLoading === 'checkout' ? 'Redirecting…' : 'Upgrade to Pro'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">Plans &amp; Pricing</h1>
      </div>

      <article className="bg-[var(--nat-surface)] border-2 border-[var(--nat-primary)] rounded-[16px] p-4 flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Pro</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">AI coaching &amp; unlimited sync</p>
          </div>
          {isPro ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-primary-soft)] text-[var(--nat-primary)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] shrink-0">
              <NatSymbol name="check_circle" size={14} filled />
              <span>Current plan</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-primary-soft)] text-[var(--nat-primary)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] shrink-0">
              <NatSymbol name="auto_awesome" size={14} />
              <span>Popular</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-['Space_Grotesk',sans-serif] font-bold text-[36px] leading-[42px] tracking-[-0.75px] text-[var(--nat-text)] tabular-nums">{priceText}</span>
          <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">{periodText}</span>
        </div>

        <ul className="flex flex-col gap-2 pt-2 border-t border-[rgba(190,201,194,0.25)]">
          {proFeatures.map((feature) => (
            <li key={feature} className="flex items-center gap-2">
              <NatSymbol name="check_circle" size={17} className="text-[var(--nat-primary)] shrink-0" filled />
              <span className="text-[13px] leading-[18px] text-[var(--nat-text)]">{feature}</span>
            </li>
          ))}
        </ul>

        {isPro ? (
          <div className="flex flex-col gap-2">
            <div className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--nat-primary-soft)] text-[var(--nat-primary)] py-2.5 font-semibold text-[14px] leading-[20px]">
              <NatSymbol name="check_circle" size={18} filled />
              <span>Your current plan</span>
            </div>
            <button
              type="button"
              onClick={onManage}
              disabled={actionLoading !== null}
              className="w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] py-2.5 font-semibold text-[14px] leading-[20px] transition-colors duration-[120ms] disabled:opacity-60"
            >
              {actionLoading === 'portal' ? 'Opening…' : 'Manage billing'}
            </button>
            <p className="text-center text-[13px] leading-[18px] text-[var(--nat-muted)]">
              {plan.cancel_at_period_end
                ? `Cancels${renewalDate ? ` on ${renewalDate}` : ' at period end'}`
                : renewalDate
                  ? `Renews ${renewalDate}`
                  : 'Unlimited households, expenses, and AI insights'}
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={onUpgrade}
            disabled={actionLoading !== null || !statusReady}
            className="w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] py-2.5 font-semibold text-[14px] leading-[20px] hover:bg-[var(--nat-primary-deep)] transition-colors duration-[120ms] disabled:opacity-60"
          >
            {proButtonLabel}
          </button>
        )}
      </article>

      <article className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-4 flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Starter</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Essential daily expense tracking</p>
          </div>
          {isFree && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-2.5 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)] shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--nat-primary)]" aria-hidden="true" />
              <span>Current</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-['Space_Grotesk',sans-serif] font-bold text-[36px] leading-[42px] tracking-[-0.75px] text-[var(--nat-text)] tabular-nums">$0</span>
          <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">/ forever</span>
        </div>

        <ul className="flex flex-col gap-2 pt-2 border-t border-[rgba(190,201,194,0.25)]">
          {starterFeatures.map((feature) => (
            <li key={feature} className="flex items-center gap-2">
              <NatSymbol name="check_circle" size={17} className="text-[var(--nat-primary)] shrink-0" filled />
              <span className="text-[13px] leading-[18px] text-[var(--nat-text)]">{feature}</span>
            </li>
          ))}
        </ul>

        {isFree ? (
          <div className="w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-muted)] py-2.5 font-semibold text-[14px] leading-[20px]">
            <span>Current Plan</span>
          </div>
        ) : isPro ? (
          <button
            type="button"
            onClick={onManage}
            disabled={actionLoading !== null}
            className="w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] py-2.5 font-semibold text-[14px] leading-[20px] transition-colors duration-[120ms] disabled:opacity-60"
          >
            {actionLoading === 'portal' ? 'Opening…' : 'Manage subscription'}
          </button>
        ) : (
          <div className="w-full inline-flex items-center justify-center rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-muted)] py-2.5 font-semibold text-[14px] leading-[20px]">
            {isPlanLoading ? 'Checking plan…' : 'Plan unavailable'}
          </div>
        )}
      </article>

      <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] text-center pt-1">
        Cancel anytime · Encrypted storage · No hidden fees
      </p>
    </div>
  )
}
