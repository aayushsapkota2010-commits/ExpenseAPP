import type { ReactNode } from 'react'
import { NatSymbol } from '../components'
import { formatCurrency } from '../../../shared/utils/currency'

type Insight = {
  id: string
  title: string
  description: string
  amount_impact: number
}

type Flag = {
  id: string
  reason: string
  confidence_score: number
  suggested_action: string | null
  alternative_amount: number | null
  is_resolved: boolean
}

type Rec = {
  id: string
  title: string
  description: string
  potential_savings: number
  is_implemented: boolean
}

type CoachMessage = { role: 'user' | 'ai'; text: string; meta?: string }

export interface NativeAIInsightsProps {
  currency: string
  projected30Day: number
  burnRate: number
  anomaliesCount: number
  anomalyLabel: string
  cutPercent: number
  onCutPercentChange: (value: number) => void
  topCatName: string
  simulatedMonthlySave: number
  simulatedAnnualSave: number
  activeTab: 'overview' | 'unwanted' | 'savings'
  onTabChange: (tab: 'overview' | 'unwanted' | 'savings') => void
  displayInsights: Insight[]
  displayFlags: Flag[]
  displayRecs: Rec[]
  coachMessages: CoachMessage[]
  coachInput: string
  onCoachInputChange: (value: string) => void
  onAskCoach: (question: string) => void
  onRunScan: () => void
  isScanning: boolean
  isCoachTyping: boolean
  coachEndRef: React.RefObject<HTMLDivElement | null>
}

const card = 'bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px]'
const soft = 'bg-[var(--nat-surface-soft)] rounded-[12px]'
const pillBase = 'rounded-full px-3.5 py-1.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] whitespace-nowrap shrink-0 transition-colors duration-state-change'

export default function NativeAIInsightsView({
  currency,
  projected30Day,
  burnRate,
  anomaliesCount,
  anomalyLabel,
  cutPercent,
  onCutPercentChange,
  topCatName,
  simulatedMonthlySave,
  simulatedAnnualSave,
  activeTab,
  onTabChange,
  displayInsights,
  displayFlags,
  displayRecs,
  coachMessages,
  coachInput,
  onCoachInputChange,
  onAskCoach,
  onRunScan,
  isScanning,
  isCoachTyping,
  coachEndRef,
}: NativeAIInsightsProps) {
  const tabs = [
    { id: 'overview' as const, label: `Insights & Coach (${displayInsights.length})` },
    { id: 'unwanted' as const, label: `Unwanted (${displayFlags.length})` },
    { id: 'savings' as const, label: `Save Money (${displayRecs.length})` },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">AI Insights</h1>
        </div>
        <button
          type="button"
          onClick={onRunScan}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-3.5 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] hover:opacity-95 transition-opacity duration-state-change shrink-0 disabled:opacity-60"
        >
          <NatSymbol name="auto_awesome" size={16} />
          <span>{isScanning ? 'Scanning...' : 'Run scan'}</span>
        </button>
      </div>

      <section aria-label="AI telemetry" className="grid grid-cols-2 gap-3">
        <article className={`${card} p-3.5 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between gap-1">
            <h2 className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-primary)]">30-Day forecast</h2>
            <NatSymbol name="trending_up" size={16} className="text-[var(--nat-primary)]" />
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)] tabular-nums break-words">{formatCurrency(projected30Day, currency)}</p>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] mt-0.5 tabular-nums">{formatCurrency(burnRate, currency)}/day pace</p>
          </div>
        </article>

        <article className="bg-[var(--nat-warning-soft)] border border-[color-mix(in_srgb,var(--nat-warning)_40%,transparent)] rounded-[16px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1">
            <h2 className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-on-warning-container)]">Anomaly</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--nat-warning-soft)] text-[var(--nat-on-warning-container)] px-2 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--nat-warning)]" aria-hidden="true" />
              <span>{anomaliesCount > 0 ? 'Spike' : 'Clear'}</span>
            </span>
          </div>
          <div>
            <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-on-warning-container)] tabular-nums">{anomaliesCount} flagged</p>
            <p className="text-[13px] leading-[18px] text-[var(--nat-on-warning-container)] mt-0.5 truncate">{anomalyLabel}</p>
          </div>
        </article>
      </section>

      <section aria-label="What-if savings simulator" className={`${card} p-4 flex flex-col gap-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-primary)]">What-if savings simulator</h2>
          <span className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[var(--nat-muted)] tabular-nums">{formatCurrency(simulatedMonthlySave, currency)}/mo</span>
        </div>
        <p className="font-['Space_Grotesk',sans-serif] font-bold text-[36px] leading-[42px] tracking-[-0.75px] text-[var(--nat-text)] tabular-nums">{formatCurrency(simulatedAnnualSave, currency)}<span className="text-[16px] leading-[22px] font-semibold tracking-normal text-[var(--nat-muted)]">/yr</span></p>
        <input
          type="range"
          min={5}
          max={40}
          step={5}
          value={cutPercent}
          onChange={(e) => onCutPercentChange(Number(e.target.value))}
          aria-label={`Percentage cut for ${topCatName}`}
          className="w-full accent-[var(--nat-primary)] cursor-pointer"
        />
        <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">
          Cut <span className="font-semibold text-[var(--nat-text)]">{topCatName}</span> by {cutPercent}%
        </p>
      </section>

      <div role="tablist" aria-label="Insight categories" className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`${pillBase} ${activeTab === tab.id ? 'bg-[var(--nat-primary)] text-[var(--nat-on-primary)]' : 'bg-[var(--nat-surface)] border border-[var(--nat-border)] text-[var(--nat-muted)] hover:bg-[var(--nat-surface-soft)]'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <>
          <section aria-label="Smart spending insights" className={`${card} p-4 flex flex-col gap-3`}>
            <div>
              <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Smart spending insights</h2>
              <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">AI-analyzed patterns &amp; alerts</p>
            </div>
            <div className="flex flex-col gap-2.5">
              {displayInsights.length === 0 ? (
                <div className={`${soft} p-4 text-center`}>
                  <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">No insights yet. Add a few expenses to see patterns.</p>
                </div>
              ) : displayInsights.slice(0, 4).map((insight) => (
                <div key={insight.id} className={`${soft} p-3 flex items-start justify-between gap-3`}>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)]">{insight.title}</h3>
                    <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] mt-0.5">{insight.description}</p>
                  </div>
                  <span className="font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-primary)] tabular-nums shrink-0">{formatCurrency(Number(insight.amount_impact || 0), currency)}</span>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Ask AI Financial Coach" className={`${card} p-4 flex flex-col gap-3`}>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[var(--nat-on-secondary-container)]" style={{ backgroundColor: 'var(--nat-reports-tile)' }}>
                <NatSymbol name="auto_awesome" size={18} />
              </span>
              <div>
                <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Ask AI Financial Coach</h2>
                <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Answers from your household expenses</p>
              </div>
            </div>

            <div className="flex flex-col gap-2 max-h-72 overflow-y-auto rounded-[12px] bg-[var(--nat-surface-soft)] p-3">
              {coachMessages.map((m, idx) => (
                <div key={idx} className={`max-w-[92%] rounded-2xl px-3.5 py-2 ${m.role === 'user' ? 'ml-auto bg-[var(--nat-primary)] text-[var(--nat-on-primary)]' : 'mr-auto border border-[var(--nat-border)] bg-[var(--nat-surface)] text-[var(--nat-text)]'}`}>
                  <p className="whitespace-pre-line text-[13px] leading-[18px]">{m.text}</p>
                  {m.meta && <p className={`mt-1 text-[11px] leading-[14px] ${m.role === 'user' ? 'text-[color-mix(in_srgb,var(--nat-on-primary)_80%,transparent)]' : 'text-[var(--nat-muted)]'}`}>{m.meta}</p>}
                </div>
              ))}
              {isCoachTyping && (
                <div className="mr-auto inline-flex items-center gap-2 rounded-2xl border border-[var(--nat-border)] bg-[var(--nat-surface)] px-3.5 py-2 text-[13px] leading-[18px] text-[var(--nat-muted)]">
                  <span className="inline-flex gap-1"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--nat-primary)]" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--nat-primary)] [animation-delay:120ms]" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--nat-primary)] [animation-delay:240ms]" /></span>
                  Analyzing...
                </div>
              )}
              <div ref={coachEndRef} />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Top spend?', q: 'Where am I spending most?' },
                { label: 'How to save?', q: 'How can I save this month?' },
                { label: 'Any spikes?', q: 'Any unusual spending?' },
              ].map((a) => (
                <button key={a.label} type="button" onClick={() => onAskCoach(a.q)} className="rounded-full bg-[var(--nat-surface-soft)] hover:bg-[var(--nat-surface-alt)] px-3 py-1.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)] transition-colors duration-state-change">
                  {a.label}
                </button>
              ))}
            </div>

            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); onAskCoach(coachInput) }}>
              <input
                type="text"
                value={coachInput}
                onChange={(e) => onCoachInputChange(e.target.value)}
                placeholder="Ask anything..."
                aria-label="Ask AI Financial Coach"
                className="flex-1 min-w-0 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-4 py-2 text-[14px] leading-[20px] text-[var(--nat-text)] placeholder:text-[var(--nat-muted)] focus:bg-[var(--nat-surface)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none"
              />
              <button type="submit" aria-label="Send question" disabled={!coachInput.trim() || isCoachTyping} className="w-10 h-10 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] flex items-center justify-center hover:opacity-95 transition-opacity duration-state-change shrink-0 disabled:opacity-60">
                <NatSymbol name="send" size={18} />
              </button>
            </form>
          </section>
        </>
      )}

      {activeTab === 'unwanted' && (
        <section aria-label="Spending to review" className={`${card} p-4 flex flex-col gap-3`}>
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Spending to review</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Unusual or high-impact purchases</p>
          </div>
          <div className="flex flex-col gap-2.5">
            {displayFlags.length === 0 ? (
              <div className={`${soft} p-4 text-center`}><p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Nothing unusual detected.</p></div>
            ) : displayFlags.map((flag) => (
              <div key={flag.id} className="bg-[var(--nat-warning-soft)]/60 rounded-[12px] p-3 flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)]">{flag.reason}</p>
                  {flag.is_resolved && <span className="text-[11px] leading-[14px] font-semibold text-[var(--nat-success)] shrink-0">Reviewed</span>}
                </div>
                <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Confidence {Math.round(flag.confidence_score * 100)}% · {flag.suggested_action || 'review'}</p>
                {flag.alternative_amount != null && <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] tabular-nums">Try around {formatCurrency(Number(flag.alternative_amount), currency)}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'savings' && (
        <section aria-label="Ways to save" className={`${card} p-4 flex flex-col gap-3`}>
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Ways to save</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Practical actions based on real spending</p>
          </div>
          <div className="flex flex-col gap-2.5">
            {displayRecs.length === 0 ? (
              <div className={`${soft} p-4 text-center`}><p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">No savings tips yet.</p></div>
            ) : displayRecs.map((rec) => (
              <div key={rec.id} className={`${soft} p-3 flex items-start justify-between gap-3`}>
                <div className="min-w-0">
                  <h3 className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)]">{rec.title}</h3>
                  <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] mt-0.5">{rec.description}</p>
                </div>
                <span className="rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] px-2.5 py-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-on-secondary-container)] tabular-nums shrink-0">
                  {formatCurrency(Number(rec.potential_savings), currency)}/mo
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
