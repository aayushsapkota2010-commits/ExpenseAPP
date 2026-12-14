import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { Bell, Check, CheckCircle2, Send, Sparkles, TrendingUp, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { formatCurrency } from '../../shared/utils/currency'

interface AIInsight {
  id: string
  household_id: string
  title: string
  description: string
  insight_type: string
  severity: 'info' | 'warning' | 'critical'
  amount_impact: number
  category_id: string | null
  is_read: boolean
  created_at: string
}

interface UnwantedExpenseFlag {
  id: string
  household_id: string
  expense_id: string | null
  reason: string
  confidence_score: number
  suggested_action: string | null
  alternative_amount: number | null
  is_resolved: boolean
  created_at: string
}

interface SavingsRecommendation {
  id: string
  household_id: string
  title: string
  description: string
  recommendation_type: string
  potential_savings: number
  category_id: string | null
  is_implemented: boolean
  created_at: string
}

const coachPrompts = ['Where am I spending the most?', 'How can I save more?', 'Any unusual spikes?']

export default function AIInsightsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { householdId, isLoading: householdLoading } = useHousehold()
  const [cutPercent, setCutPercent] = useState(20)
  const [activeTab, setActiveTab] = useState<'overview' | 'unwanted' | 'savings'>('overview')
  const [coachInput, setCoachInput] = useState('')
  const [coachMessages, setCoachMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    {
      role: 'ai',
      text: 'Hi! I am your AI Financial Coach. Ask me about your top spending category, monthly forecast, or how to save more.',
    },
  ])

  const { data: liveExpenses = [] } = useQuery({
    queryKey: ['ai', 'expenses', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('expenses')
        .select('id, amount, currency_code, description, expense_date, categories(name)')
        .eq('household_id', householdId!)
        .order('expense_date', { ascending: false })
      return (data as any[]) || []
    },
  })

  const { data: insights = [], isLoading: insightsLoading } = useQuery<AIInsight[]>({
    queryKey: ['ai-insights', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data: i } = await supabase
        .from('ai_insights')
        .select('*')
        .eq('household_id', householdId!)
        .order('created_at', { ascending: false })
      return (i as AIInsight[]) || []
    },
  })

  const { data: unwantedFlags = [], isLoading: unwantedLoading } = useQuery<UnwantedExpenseFlag[]>({
    queryKey: ['unwanted-expense-flags'],
    queryFn: async () => {
      const { data: members } = (await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', (user as any)?.id)
        .maybeSingle()) as any

      if (members?.household_id) {
        const { data: f } = await supabase
          .from('unwanted_expense_flags')
          .select('*')
          .eq('household_id', members.household_id)
          .order('created_at', { ascending: false })
        return (f as UnwantedExpenseFlag[]) || []
      }
      return []
    },
    enabled: !!user,
  })

  const { data: savingsRecs = [], isLoading: savingsLoading } = useQuery<SavingsRecommendation[]>({
    queryKey: ['savings-recommendations'],
    queryFn: async () => {
      const { data: members } = (await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', (user as any)?.id)
        .maybeSingle()) as any

      if (members?.household_id) {
        const { data: s } = await supabase
          .from('savings_recommendations')
          .select('*')
          .eq('household_id', members.household_id)
          .order('potential_savings', { ascending: false })
        return (s as SavingsRecommendation[]) || []
      }
      return []
    },
    enabled: !!user,
  })

  // ---- Derived live analytics ----
  const now = new Date()
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const thisMonthExpenses = liveExpenses.filter((e: any) => (e.expense_date || '').startsWith(currentMonthKey))
  const thisMonthTotal = thisMonthExpenses.reduce((s: number, e: any) => s + Number(e.amount), 0)
  const dayOfMonth = Math.max(1, now.getDate())
  const projected30Day = (thisMonthTotal / dayOfMonth) * 30
  const burnRate = thisMonthTotal / dayOfMonth

  const catTotals: Record<string, { sum: number; count: number }> = {}
  liveExpenses.forEach((e: any) => {
    const name = e.categories?.name || 'Uncategorized'
    if (!catTotals[name]) catTotals[name] = { sum: 0, count: 0 }
    catTotals[name].sum += Number(e.amount)
    catTotals[name].count += 1
  })
  const topCat = Object.entries(catTotals).sort((a, b) => b[1].sum - a[1].sum)[0]
  const topCatName = topCat?.[0] || 'Spending'
  const topCatTotal = topCat?.[1]?.sum || 0
  const simulatedMonthlySave = (topCatTotal * cutPercent) / 100
  const simulatedAnnualSave = simulatedMonthlySave * 12

  const overallAvg =
    liveExpenses.length > 0
      ? liveExpenses.reduce((s: number, e: any) => s + Number(e.amount), 0) / liveExpenses.length
      : 0
  const discretionaryKw = ['shopping', 'coffee', 'entertainment', 'subscription', 'snack', 'gift', 'uber', 'taxi', 'fruit']
  const anomalies = liveExpenses.filter((e: any) => {
    const name = e.categories?.name || 'Uncategorized'
    const stat = catTotals[name]
    const desc = `${e.description || ''} ${name}`.toLowerCase()
    if (stat && stat.count >= 2) {
      return Number(e.amount) > (stat.sum / stat.count) * 1.8
    }
    return Number(e.amount) > overallAvg * 1.25 || discretionaryKw.some((k) => desc.includes(k))
  })

  const computedInsights: AIInsight[] =
    liveExpenses.length > 0
      ? [
          ...(topCatTotal > 0
            ? [
                {
                  id: 'live-top-cat',
                  household_id: householdId || '',
                  title: `Top Spend: ${topCatName}`,
                  description: `${topCatName} is your largest category at ${formatCurrency(topCatTotal, 'USD')}. Trimming 20% saves ${formatCurrency(topCatTotal * 0.2, 'USD')}/mo.`,
                  insight_type: 'category_trend',
                  severity: (topCatTotal > 500 ? 'warning' : 'info') as 'warning' | 'info',
                  amount_impact: Number((topCatTotal * 0.2).toFixed(2)),
                  category_id: null,
                  is_read: false,
                  created_at: new Date().toISOString(),
                },
              ]
            : []),
          ...(projected30Day > 0
            ? [
                {
                  id: 'live-forecast',
                  household_id: householdId || '',
                  title: '30-Day Spending Pace',
                  description: `At ${formatCurrency(burnRate, 'USD')}/day, your 30-day projected spend is ${formatCurrency(projected30Day, 'USD')}.`,
                  insight_type: 'spending_pattern',
                  severity: (projected30Day > 1500 ? 'warning' : 'info') as 'warning' | 'info',
                  amount_impact: Number(projected30Day.toFixed(2)),
                  category_id: null,
                  is_read: false,
                  created_at: new Date().toISOString(),
                },
              ]
            : []),
        ]
      : []

  const computedFlags: UnwantedExpenseFlag[] = anomalies.slice(0, 5).map((e: any) => ({
    id: `live-flag-${e.id}`,
    household_id: householdId || '',
    expense_id: e.id,
    reason: `High ${e.categories?.name || 'expense'}: "${e.description || 'Unnamed'}" (${formatCurrency(e.amount, e.currency_code)}) is >1.8x category average.`,
    confidence_score: 0.88,
    suggested_action: 'reduce',
    alternative_amount: Number((Number(e.amount) * 0.6).toFixed(2)),
    is_resolved: false,
    created_at: new Date().toISOString(),
  }))

  const computedRecs: SavingsRecommendation[] =
    topCatTotal > 0
      ? [
          {
            id: 'live-rec-1',
            household_id: householdId || '',
            title: `Optimize ${topCatName} Spending`,
            description: `Reducing ${topCatName} by ${cutPercent}% saves ${formatCurrency(simulatedMonthlySave, 'USD')}/month (${formatCurrency(simulatedAnnualSave, 'USD')}/year).`,
            recommendation_type: 'budget_adjustment',
            potential_savings: Number(simulatedMonthlySave.toFixed(2)),
            category_id: null,
            is_implemented: false,
            created_at: new Date().toISOString(),
          },
        ]
      : []

  const displayInsights = insights.length > 0 ? insights : computedInsights
  const displayFlags = unwantedFlags.length > 0 ? unwantedFlags : computedFlags
  const displayRecs = savingsRecs.length > 0 ? savingsRecs : computedRecs
  const totalPotentialSavings = displayRecs.reduce((sum, r) => sum + r.potential_savings, 0)
  const unreadInsights = insights.filter((i) => !i.is_read).length
  const unresolvedFlags = unwantedFlags.filter((f) => !f.is_resolved).length

  // ---- Mutations ----
  const markInsightRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('ai_insights').update({ is_read: true }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] })
    },
  })

  const resolveUnwantedFlag = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('unwanted_expense_flags')
        .update({ is_resolved: true, resolved_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unwanted-expense-flags'] })
      toast.success('Expense flag resolved')
    },
  })

  const implementSavings = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('savings_recommendations')
        .update({ is_implemented: true, implemented_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings-recommendations'] })
      toast.success('Savings recommendation marked as implemented')
    },
  })

  const runAiScanMutation = useMutation({
    mutationFn: async () => {
      if (!householdId) throw new Error('No household found')
      if (liveExpenses.length === 0) throw new Error('Add some expenses first to run AI analysis')

      const newInsights: any[] = []
      const newFlags: any[] = []

      // 1. Top spending category insight
      if (topCatName && topCatTotal > 0) {
        newInsights.push({
          household_id: householdId,
          title: `Top Spend: ${topCatName}`,
          description: `${topCatName} accounts for ${formatCurrency(topCatTotal, 'USD')} of your tracked spending. Cutting it by 20% saves ${formatCurrency(topCatTotal * 0.2, 'USD')}/mo.`,
          insight_type: 'category_trend',
          severity: topCatTotal > 500 ? 'warning' : 'info',
          amount_impact: Number((topCatTotal * 0.2).toFixed(2)),
          is_read: false,
        })
      }

      // 2. 30-day burn rate forecast insight
      if (projected30Day > 0) {
        newInsights.push({
          household_id: householdId,
          title: '30-Day Spending Pace',
          description: `At your current pace (${formatCurrency(thisMonthTotal / dayOfMonth, 'USD')}/day), your 30-day projected spend is ${formatCurrency(projected30Day, 'USD')}.`,
          insight_type: 'spending_pattern',
          severity: projected30Day > 1500 ? 'warning' : 'info',
          amount_impact: Number(projected30Day.toFixed(2)),
          is_read: false,
        })
      }

      // 3. Unwanted / spike expense detection
      anomalies.slice(0, 5).forEach((e: any) => {
        newFlags.push({
          household_id: householdId,
          expense_id: e.id,
          reason: `Unusually high ${e.categories?.name || 'expense'}: "${e.description || 'Unnamed'}" (${formatCurrency(e.amount, e.currency_code)}) is >1.8x your category average.`,
          confidence_score: 0.88,
          suggested_action: 'reduce',
          alternative_amount: Number((Number(e.amount) * 0.6).toFixed(2)),
          is_resolved: false,
        })
      })

      if (newInsights.length > 0) {
        const { error: iErr } = await (supabase.from('ai_insights') as any).insert(newInsights)
        if (iErr) throw iErr
      }
      if (newFlags.length > 0) {
        const { error: fErr } = await (supabase.from('unwanted_expense_flags') as any).insert(newFlags)
        if (fErr) throw fErr
      }

      return { insightsCount: newInsights.length, flagsCount: newFlags.length }
    },
    onSuccess: ({ insightsCount, flagsCount }) => {
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] })
      queryClient.invalidateQueries({ queryKey: ['unwanted-expense-flags'] })
      toast.success(`AI Scan complete: ${insightsCount} insights, ${flagsCount} unwanted expense flags`)
    },
    onError: (err: any) => toast.error(err.message || 'AI Scan failed'),
  })

  const askCoach = (question: string) => {
    const q = question.trim()
    if (!q) return
    const lower = q.toLowerCase()
    let reply = `You've spent ${formatCurrency(thisMonthTotal, 'USD')} so far this month across ${thisMonthExpenses.length} transactions, with a 30-day forecast of ${formatCurrency(projected30Day, 'USD')}.`

    if (lower.includes('top') || lower.includes('most') || lower.includes('highest') || lower.includes('where')) {
      reply = `Your highest spending category is ${topCatName} at ${formatCurrency(topCatTotal, 'USD')}. Trimming it by ${cutPercent}% would save ${formatCurrency(simulatedMonthlySave, 'USD')}/month (${formatCurrency(simulatedAnnualSave, 'USD')}/year).`
    } else if (lower.includes('save') || lower.includes('cut') || lower.includes('reduce')) {
      reply = `Focusing on ${topCatName} (${formatCurrency(topCatTotal, 'USD')}) gives the biggest impact: a ${cutPercent}% reduction saves ${formatCurrency(simulatedMonthlySave, 'USD')}/mo. You also have ${anomalies.length} unusual spending spike(s) worth reviewing.`
    } else if (lower.includes('anomal') || lower.includes('spike') || lower.includes('unusual')) {
      reply =
        anomalies.length > 0
          ? `I detected ${anomalies.length} unusual expense(s), led by "${anomalies[0].description || anomalies[0].categories?.name}" at ${formatCurrency(anomalies[0].amount, anomalies[0].currency_code)}.`
          : 'Great news — no unusual spending spikes detected compared to your category averages.'
    }

    setCoachMessages((prev) => [...prev, { role: 'user', text: q }, { role: 'ai', text: reply }])
    setCoachInput('')
  }

  if (householdLoading || insightsLoading || unwantedLoading || savingsLoading) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <div className="h-8 w-56 animate-pulse rounded-xl bg-light-surface-container-high" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-light-surface-container-high" />
        </div>
        <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
      </div>
    )
  }

  if (!householdId) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl bg-light-surface-container-lowest px-6 py-20 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
          <Bell className="h-8 w-8" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-headline-sm text-light-on-surface">No household yet</h3>
        <p className="mt-gutter-xs mb-gutter-lg font-body text-body-md text-light-on-surface-variant">
          Create a household first to view AI insights
        </p>
        <a
          href="/household"
          className="inline-flex items-center justify-center rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container"
        >
          Create Household
        </a>
      </div>
    )
  }

  const tabs = [
    { id: 'overview' as const, label: `Insights & Coach (${displayInsights.length})` },
    { id: 'unwanted' as const, label: `Unwanted Expenses (${displayFlags.length})` },
    { id: 'savings' as const, label: `Save Money (${displayRecs.length})` },
  ]

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">AI Financial Intelligence</h1>
          <p className="mt-gutter-xs max-w-2xl font-body text-body-md text-light-on-surface-variant">
            Live spending forecast, anomaly detection &amp; interactive savings simulator.
          </p>
        </div>
        <button
          type="button"
          onClick={() => runAiScanMutation.mutate()}
          disabled={runAiScanMutation.isPending}
          className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          {runAiScanMutation.isPending ? 'Scanning...' : 'Run AI scan'}
        </button>
      </div>

      {/* 3-Column AI Telemetry Strip */}
      <section
        aria-label="AI spending forecast and simulator"
        className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-3"
      >
        {/* Forecast Card */}
        <article className="flex h-full flex-col justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-primary">30-Day spending forecast</h2>
            <TrendingUp className="h-[18px] w-[18px] text-light-primary" aria-hidden="true" />
          </header>
          <div>
            <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">
              {formatCurrency(projected30Day, 'USD')}
            </p>
            <p className="mt-gutter-xs font-body text-body-sm tabular-nums text-light-on-surface-variant">
              Based on {formatCurrency(burnRate, 'USD')}/day burn rate this month
            </p>
          </div>
        </article>

        {/* Anomaly Detector Card */}
        <article
          className={`flex h-full flex-col justify-between gap-gutter-md rounded-2xl p-gutter-lg ${
            anomalies.length > 0 ? 'bg-warning-container/60' : 'bg-light-surface-container-lowest'
          }`}
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              className={`font-label text-label-md ${
                anomalies.length > 0 ? 'text-on-warning-container' : 'text-light-on-surface-variant'
              }`}
            >
              AI anomaly detector
            </h2>
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label text-label-md ${
                anomalies.length > 0
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-light-surface-container-low text-light-on-surface-variant'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${anomalies.length > 0 ? 'bg-warning' : 'bg-light-secondary'}`}
                aria-hidden="true"
              />
              {anomalies.length > 0 ? 'Spike' : 'Clear'}
            </span>
          </header>
          <div>
            <p
              className={`font-headline text-display-md-mobile tabular-nums sm:text-display-md ${
                anomalies.length > 0 ? 'text-on-warning-container' : 'text-light-on-surface'
              }`}
            >
              {anomalies.length}
            </p>
            <p
              className={`mt-gutter-xs font-body text-body-sm ${
                anomalies.length > 0 ? 'text-on-warning-container' : 'text-light-on-surface-variant'
              }`}
            >
              {anomalies.length > 0
                ? `Unusual spike: "${anomalies[0].description || anomalies[0].categories?.name}" (${formatCurrency(anomalies[0].amount, anomalies[0].currency_code)})`
                : 'No unusual spending spikes detected'}
            </p>
          </div>
        </article>

        {/* What-If Savings Simulator */}
        <article className="flex h-full flex-col justify-between gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-primary">What-if savings simulator</h2>
            <span className="font-mono text-mono-md tabular-nums text-light-on-surface-variant">
              {formatCurrency(simulatedMonthlySave, 'USD')}/mo
            </span>
          </header>
          <div className="flex flex-col gap-gutter-sm">
            <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">
              {formatCurrency(simulatedAnnualSave, 'USD')}/yr
            </p>
            <input
              type="range"
              min={10}
              max={50}
              step={5}
              value={cutPercent}
              onChange={(e) => setCutPercent(Number(e.target.value))}
              aria-label="Percentage cut for top spending category"
              className="w-full cursor-pointer accent-light-primary"
            />
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Cut <span className="font-semibold text-light-on-surface">{topCatName}</span> by {cutPercent}%
            </p>
          </div>
        </article>
      </section>

      {/* Segmented Pill Tabs */}
      <div role="tablist" aria-label="Insight categories" className="flex flex-wrap items-center gap-gutter-sm">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-full px-gutter-lg py-2 font-label text-label-md transition-colors duration-150 ${
              activeTab === tab.id
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Insights & AI Coach Split */}
      {activeTab === 'overview' && (
        <section
          aria-label="Smart insights and AI financial coach"
          className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-12"
        >
          {/* Smart Spending Insights */}
          <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg lg:col-span-6">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">Smart spending insights</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  AI-analyzed spending patterns and alerts
                </p>
              </div>
              {unreadInsights > 0 && (
                <span className="shrink-0 rounded-full bg-light-secondary-container/70 px-2.5 py-0.5 font-label text-label-md text-light-on-secondary-container">
                  {unreadInsights} unread
                </span>
              )}
            </div>
            <div className="flex flex-col gap-gutter-md">
              {displayInsights.length === 0 ? (
                <p className="rounded-xl bg-light-surface-container-low px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                  No insights yet. Add expenses to see AI analysis.
                </p>
              ) : (
                displayInsights.map((insight) => (
                  <div
                    key={insight.id}
                    className="flex items-start justify-between gap-gutter-md rounded-xl bg-light-surface-container-low p-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <h3 className="font-title text-title-md text-light-on-surface">{insight.title}</h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{insight.description}</p>
                      {!insight.is_read && !insight.id.startsWith('live-') && (
                        <button
                          type="button"
                          onClick={() => markInsightRead.mutate(insight.id)}
                          disabled={markInsightRead.isPending}
                          className="inline-flex w-fit items-center gap-1 font-label text-label-md text-light-primary transition-colors duration-150 hover:text-light-primary-container disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark as read
                        </button>
                      )}
                    </div>
                    <span
                      className={`shrink-0 font-headline text-title-md tabular-nums ${
                        insight.insight_type === 'category_trend' ? 'text-light-primary' : 'text-light-on-surface'
                      }`}
                    >
                      {formatCurrency(insight.amount_impact, 'USD')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Ask AI Financial Coach */}
          <div className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg lg:col-span-6">
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-secondary-container/70 text-light-on-secondary-container">
                  <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">Ask AI Financial Coach</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Instant answers from your real household expenses
                  </p>
                </div>
              </div>

              <div className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-xl bg-light-surface-container-low p-gutter-md">
                {coachMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl px-3.5 py-2 font-body text-body-md ${
                      m.role === 'user'
                        ? 'ml-auto max-w-[85%] bg-light-primary text-light-on-primary'
                        : 'mr-auto max-w-[90%] border border-light-outline-variant/40 bg-light-surface-container-lowest text-light-on-surface'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {coachPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => askCoach(prompt)}
                    className="rounded-full bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  askCoach(coachInput)
                }}
                className="flex items-center gap-gutter-sm"
              >
                <input
                  type="text"
                  value={coachInput}
                  onChange={(e) => setCoachInput(e.target.value)}
                  placeholder="Ask anything about your spending..."
                  aria-label="Ask AI Financial Coach"
                  className="flex-1 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="submit"
                  disabled={!coachInput.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Send className="h-[18px] w-[18px]" aria-hidden="true" />
                  Ask
                </button>
              </form>
            </div>
          </div>
        </section>
      )}

      {/* Unwanted Expenses */}
      {activeTab === 'unwanted' && (
        <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Unwanted expenses</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                AI-detected unnecessary or outlier spending
              </p>
            </div>
            {unresolvedFlags > 0 && (
              <span className="shrink-0 rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-md text-on-warning-container">
                {unresolvedFlags} to review
              </span>
            )}
          </div>
          <div className="flex flex-col gap-gutter-sm">
            {displayFlags.length === 0 ? (
              <p className="rounded-xl bg-light-surface-container-low px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                No unwanted expenses detected.
              </p>
            ) : (
              displayFlags.map((flag) => (
                <div
                  key={flag.id}
                  className="flex flex-col gap-gutter-sm rounded-xl bg-warning-container/40 p-gutter-md sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <p className="font-title text-title-md text-light-on-surface">{flag.reason}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Confidence: {Math.round(flag.confidence_score * 100)}% · Suggested:{' '}
                      {flag.suggested_action || 'review'}
                    </p>
                    {flag.alternative_amount != null && (
                      <p className="font-body text-body-sm tabular-nums text-light-on-surface-variant">
                        Suggested cap: {formatCurrency(flag.alternative_amount, 'USD')}
                      </p>
                    )}
                  </div>
                  {flag.is_resolved ? (
                    <span className="inline-flex w-fit shrink-0 items-center gap-1 rounded-full bg-light-secondary-container/60 px-2.5 py-1 font-label text-label-md text-light-on-secondary-container">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Resolved
                    </span>
                  ) : (
                    !flag.id.startsWith('live-') && (
                      <button
                        type="button"
                        onClick={() => resolveUnwantedFlag.mutate(flag.id)}
                        disabled={resolveUnwantedFlag.isPending}
                        className="inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-light-primary px-3.5 py-1.5 font-label text-label-md text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Resolve
                      </button>
                    )
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Save Money */}
      {activeTab === 'savings' && (
        <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Save money</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                AI recommendations to reduce expenses
              </p>
            </div>
            {totalPotentialSavings > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-light-secondary-container/60 px-2.5 py-0.5 font-label text-label-md text-light-on-secondary-container">
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCurrency(totalPotentialSavings, 'USD')}/mo potential
              </span>
            )}
          </div>
          <div className="flex flex-col gap-gutter-sm">
            {displayRecs.length === 0 ? (
              <p className="rounded-xl bg-light-surface-container-low px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                No savings recommendations yet.
              </p>
            ) : (
              displayRecs.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col gap-gutter-sm rounded-xl bg-light-secondary-container/30 p-gutter-md sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <p className="font-title text-title-md text-light-on-surface">{rec.title}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{rec.description}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-gutter-sm">
                    <span className="rounded-full bg-light-secondary-container/70 px-2.5 py-1 font-label text-label-md text-light-on-secondary-container">
                      Save {formatCurrency(rec.potential_savings, 'USD')}/mo
                    </span>
                    {rec.is_implemented ? (
                      <span className="inline-flex items-center gap-1 font-label text-label-md text-light-secondary">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Implemented
                      </span>
                    ) : (
                      !rec.id.startsWith('live-') && (
                        <button
                          type="button"
                          onClick={() => implementSavings.mutate(rec.id)}
                          disabled={implementSavings.isPending}
                          className="inline-flex items-center justify-center gap-1 rounded-full bg-light-primary px-3.5 py-1.5 font-label text-label-md text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark implemented
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
