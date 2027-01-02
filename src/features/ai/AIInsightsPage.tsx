import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { Bell, Bot, Check, CheckCircle2, Eraser, Lightbulb, Send, Sparkles, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { formatCurrency, getDisplayCurrency } from '../../shared/utils/currency'
import { askAiCoach, requestAiScan, type AiScanResult } from '../../lib/ai/assistant'
import { isNativeApp } from '../../lib/native/platform'

const NativeAIInsightsView = lazy(() => import('../native/views/NativeAIInsightsView'))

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

type ExpenseRow = {
  id: string
  amount: number
  amount_base?: number | null
  currency_code?: string | null
  description?: string | null
  expense_date: string
  category_id?: string | null
  categories?: { name?: string | null } | null
}

type BudgetRow = {
  id: string
  amount: number
  period_start: string
  period_end: string
  category_id: string | null
  categories?: { name?: string | null } | null
}

const coachPrompts = ['Where am I spending most?', 'How can I save this month?', 'Any unusual spending?', 'Compare to last month']

function detectCurrency(expenses: ExpenseRow[]) {
  const counts: Record<string, number> = {}
  for (const e of expenses) {
    const c = (e.currency_code || '').toUpperCase()
    if (!c) continue
    counts[c] = (counts[c] || 0) + 1
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'INR'
}

function pctChange(current: number, prev: number) {
  return prev > 0 ? ((current - prev) / prev) * 100 : 0
}

function finiteNumber(value: unknown) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}

function expenseAmount(expense: ExpenseRow) {
  return finiteNumber(expense.amount_base ?? expense.amount)
}

function percentChangeLabel(current: number, previous: number) {
  if (previous <= 0) {
    return current > 0
      ? { value: 0, label: 'â€”', direction: 'higher' as const, comparable: false }
      : { value: 0, label: '0%', direction: 'flat' as const, comparable: true }
  }
  const change = pctChange(current, previous)
  return {
    value: Math.abs(change),
    label: `${Math.abs(change).toFixed(0)}%`,
    direction: change > 0.5 ? ('higher' as const) : change < -0.5 ? ('lower' as const) : ('flat' as const),
    comparable: true,
  }
}

export default function AIInsightsPage() {
  const queryClient = useQueryClient()
  const { householdId, household, isLoading: householdLoading } = useHousehold()
  const [cutPercent, setCutPercent] = useState(15)
  const [activeTab, setActiveTab] = useState<'overview' | 'unwanted' | 'savings'>('overview')
  const [coachInput, setCoachInput] = useState('')
  const [coachMessages, setCoachMessages] = useState<Array<{ role: 'user' | 'ai'; text: string; meta?: string }>>([
    {
      role: 'ai',
      text: 'Hi! I am your AI Financial Coach. I analyze your real expenses to show where your money goes and how to save more. Ask me anything.',
      meta: 'Tip: try a quick action below',
    },
  ])
  const [isCoachTyping, setIsCoachTyping] = useState(false)
  const [aiSource, setAiSource] = useState<'local' | 'openai'>('local')
  const coachEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => { coachEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [coachMessages, isCoachTyping])

  const { data: liveExpenses = [] } = useQuery<ExpenseRow[]>({
    queryKey: ['ai', 'expenses', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('expenses')
        .select('id, amount, amount_base, currency_code, description, expense_date, category_id, categories(name)')
        .eq('household_id', householdId!)
        .order('expense_date', { ascending: false })
      return (data as ExpenseRow[]) || []
    },
  })

  const { data: budgets = [] } = useQuery<BudgetRow[]>({
    queryKey: ['ai', 'budgets', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('budgets')
        .select('id, amount, period_start, period_end, category_id, categories(name)')
        .eq('household_id', householdId!)
      return (data as BudgetRow[]) || []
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

  const { data: _unwantedFlags = [], isLoading: unwantedLoading } = useQuery<UnwantedExpenseFlag[]>({
    queryKey: ['unwanted-expense-flags', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data: f } = await supabase
        .from('unwanted_expense_flags')
        .select('*')
        .eq('household_id', householdId!)
        .order('created_at', { ascending: false })
      return (f as UnwantedExpenseFlag[]) || []
    },
  })

  const { data: _savingsRecs = [], isLoading: savingsLoading } = useQuery<SavingsRecommendation[]>({
    queryKey: ['savings-recommendations', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data: s } = await supabase
        .from('savings_recommendations')
        .select('*')
        .eq('household_id', householdId!)
        .order('potential_savings', { ascending: false })
      return (s as SavingsRecommendation[]) || []
    },
  })

  const detectedCurrency = useMemo(() => detectCurrency(liveExpenses), [liveExpenses])
  const currency = household?.currency_code || detectedCurrency
  const now = new Date()
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const prevMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`
  const dayOfMonth = Math.max(1, now.getDate())
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()

  const thisMonthExpenses = useMemo(() => liveExpenses.filter((e) => (e.expense_date || '').startsWith(currentMonthKey)), [liveExpenses, currentMonthKey])
  const prevMonthExpenses = useMemo(() => liveExpenses.filter((e) => (e.expense_date || '').startsWith(prevMonthKey)), [liveExpenses, prevMonthKey])
  const thisMonthTotal = thisMonthExpenses.reduce((s, e) => s + expenseAmount(e), 0)
  const lastMonthDayCount = new Date(now.getFullYear(), now.getMonth(), 0).getDate()
  const comparisonDays = Math.min(dayOfMonth, lastMonthDayCount)
  const lastMonthCutoff = `${prevMonthKey}-${String(comparisonDays).padStart(2, '0')}`
  const prevMonthToDate = prevMonthExpenses
    .filter((e) => e.expense_date <= lastMonthCutoff)
    .reduce((s, e) => s + expenseAmount(e), 0)
  const lastMonthPaceProjection = comparisonDays > 0 ? (prevMonthToDate / comparisonDays) * daysInMonth : 0
  const burnRate = thisMonthTotal / dayOfMonth
  const projected30Day = burnRate * daysInMonth
  const monthChange = percentChangeLabel(thisMonthTotal, prevMonthToDate)
  const monthLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' })

  const catTotalsAll = useMemo(() => {
    const map: Record<string, { sum: number; count: number }> = {}
    liveExpenses.forEach((e) => {
      const name = e.categories?.name || 'Uncategorized'
      if (!map[name]) map[name] = { sum: 0, count: 0 }
      map[name].sum += expenseAmount(e)
      map[name].count += 1
    })
    return map
  }, [liveExpenses])

  const catTotalsMonth = useMemo(() => {
    const map: Record<string, { sum: number; count: number }> = {}
    thisMonthExpenses.forEach((e) => {
      const name = e.categories?.name || 'Uncategorized'
      if (!map[name]) map[name] = { sum: 0, count: 0 }
      map[name].sum += expenseAmount(e)
      map[name].count += 1
    })
    return map
  }, [thisMonthExpenses])

  const topCategories = useMemo(() => Object.entries(catTotalsMonth).map(([name, v]) => ({ name, ...v, pct: thisMonthTotal > 0 ? (v.sum / thisMonthTotal) * 100 : 0 })).sort((a, b) => b.sum - a.sum), [catTotalsMonth, thisMonthTotal])
  const topCat = topCategories[0]
  const topCatName = topCat?.name || 'Spending'
  const topCatTotal = topCat?.sum || 0
  const simulatedMonthlySave = (topCatTotal * cutPercent) / 100
  const simulatedAnnualSave = simulatedMonthlySave * 12

  const overallAvg = liveExpenses.length > 0 ? liveExpenses.reduce((s, e) => s + expenseAmount(e), 0) / liveExpenses.length : 0
  const discretionaryKw = ['shopping', 'food', 'dining', 'coffee', 'entertainment', 'subscription', 'snack', 'gift', 'uber', 'taxi', 'travel', 'game']
  const anomalies = useMemo(() => {
    return liveExpenses.filter((e) => {
      const name = e.categories?.name || 'Uncategorized'
      const stat = catTotalsAll[name]
      const desc = `${e.description || ''} ${name}`.toLowerCase()
      const amount = expenseAmount(e)
      if (stat && stat.count >= 2) return amount > (stat.sum / stat.count) * 1.8 && amount > 10
      return amount > overallAvg * 1.6 || (discretionaryKw.some((k) => desc.includes(k)) && amount > overallAvg)
    }).slice(0, 8)
  }, [liveExpenses, catTotalsAll, overallAvg])

  const biggestThisMonth = useMemo(() => [...thisMonthExpenses].sort((a, b) => finiteNumber(b.amount) - finiteNumber(a.amount)).slice(0, 3), [thisMonthExpenses])

  const budgetRisks = useMemo(() => {
    const today = now.toISOString().split('T')[0]
    return budgets.map((b) => {
      const spent = liveExpenses.filter((e) => e.category_id === b.category_id && e.expense_date >= b.period_start && e.expense_date <= b.period_end).reduce((s, e) => s + expenseAmount(e), 0)
      const limit = Number(b.amount) || 0
      const pct = limit > 0 ? (spent / limit) * 100 : 0
      const active = b.period_start <= today && b.period_end >= today
      return { name: b.categories?.name || 'Overall', spent, limit, pct, active }
    }).filter((b) => b.limit > 0).sort((a, b) => b.pct - a.pct)
  }, [budgets, liveExpenses, now])

  const overBudget = budgetRisks.filter((b) => b.pct >= 100)
  const nearBudget = budgetRisks.filter((b) => b.pct >= 80 && b.pct < 100)
  const topIncrease = useMemo(() => {
    const prevMap: Record<string, number> = {}
    prevMonthExpenses
      .filter((e) => e.expense_date <= lastMonthCutoff)
      .forEach((e) => { const n = e.categories?.name || 'Uncategorized'; prevMap[n] = (prevMap[n] || 0) + expenseAmount(e) })
    const rows = topCategories.map((c) => ({ name: c.name, current: c.sum, prev: prevMap[c.name] || 0, delta: c.sum - (prevMap[c.name] || 0) }))
      .filter((r) => r.prev > 0 && r.delta > 0)
      .sort((a, b) => b.delta - a.delta)
    return rows[0] || null
  }, [topCategories, prevMonthExpenses, lastMonthCutoff])



  const computedInsights: AIInsight[] = liveExpenses.length > 0 ? [
    ...(topCat ? [{
      id: 'live-top-cat', household_id: householdId || '', title: `Top spending: ${topCat.name}`,
      description: `${topCat.name} is ${topCat.pct.toFixed(0)}% of this month's spending (${formatCurrency(topCat.sum, currency)} across ${topCat.count} transaction${topCat.count === 1 ? '' : 's'}). Cutting it by ${cutPercent}% saves about ${formatCurrency(simulatedMonthlySave, currency)}/month.`,
      insight_type: 'category_trend', severity: (topCat.pct > 40 ? 'warning' : 'info') as 'warning' | 'info', amount_impact: Number(topCat.sum.toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
    {
      id: 'live-forecast', household_id: householdId || '', title: 'Monthly forecast',
      description: `You've spent ${formatCurrency(thisMonthTotal, currency)} in ${dayOfMonth} day${dayOfMonth === 1 ? '' : 's'} (${formatCurrency(burnRate, currency)}/day). At this pace you'll spend about ${formatCurrency(projected30Day, currency)} by month end.`,
      insight_type: 'spending_pattern', severity: (projected30Day > lastMonthPaceProjection && lastMonthPaceProjection > 0 ? 'warning' : 'info') as 'warning' | 'info', amount_impact: Number(projected30Day.toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    },
    ...(prevMonthToDate > 0 ? [{
      id: 'live-compare', household_id: householdId || '', title: monthChange.direction === 'flat' ? 'Spending is steady vs last month' : monthChange.direction === 'lower' ? 'Spending is down vs last month' : 'Spending is up vs last month',
      description: `This month through day ${dayOfMonth}: ${formatCurrency(thisMonthTotal, currency)}. Last month through the same day: ${formatCurrency(prevMonthToDate, currency)} (${monthChange.label} ${monthChange.direction === 'flat' ? 'the same' : monthChange.direction}).`,
      insight_type: 'comparison', severity: (monthChange.direction === 'higher' && monthChange.value > 20 ? 'warning' : 'info') as 'warning' | 'info', amount_impact: Number(Math.abs(thisMonthTotal - prevMonthToDate).toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
    ...(topIncrease ? [{
      id: 'live-increase', household_id: householdId || '', title: `${topIncrease.name} spending increased`,
      description: `${topIncrease.name} rose from ${formatCurrency(topIncrease.prev, currency)} through day ${comparisonDays} last month to ${formatCurrency(topIncrease.current, currency)} this month (+${formatCurrency(topIncrease.delta, currency)}). Consider setting a limit.`,
      insight_type: 'category_trend', severity: 'warning' as const, amount_impact: Number(topIncrease.delta.toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
    ...(overBudget.length > 0 ? [{
      id: 'live-budget-over', household_id: householdId || '', title: `Budget exceeded: ${overBudget[0].name}`,
      description: `${overBudget[0].name} is ${formatCurrency(overBudget[0].spent - overBudget[0].limit, currency)} over its ${formatCurrency(overBudget[0].limit, currency)} budget (${(overBudget[0].pct - 100).toFixed(0)}% over). ${overBudget.length > 1 ? `+${overBudget.length - 1} more over budget.` : 'Pause non-essential spending here.'}`,
      insight_type: 'budget', severity: 'critical' as const, amount_impact: Number((overBudget[0].spent - overBudget[0].limit).toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : nearBudget.length > 0 ? [{
      id: 'live-budget-near', household_id: householdId || '', title: `Near budget limit: ${nearBudget[0].name}`,
      description: `${nearBudget[0].name} has used ${nearBudget[0].pct.toFixed(0)}% of its budget (${formatCurrency(nearBudget[0].spent, currency)} of ${formatCurrency(nearBudget[0].limit, currency)}). Slow down to stay on track.`,
      insight_type: 'budget', severity: 'warning' as const, amount_impact: Number((nearBudget[0].limit - nearBudget[0].spent).toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
  ] : []

  const computedFlags: UnwantedExpenseFlag[] = anomalies.map((e) => {
    const name = e.categories?.name || 'Uncategorized'
    const stat = catTotalsAll[name]
    const avg = stat && stat.count >= 2 ? stat.sum / stat.count : overallAvg
    const ratio = avg > 0 ? expenseAmount(e) / avg : 1
    const suggested = ratio >= 1.5 ? 'reduce' : 'review'
    return {
      id: `live-flag-${e.id}`, household_id: householdId || '', expense_id: e.id,
      reason: `"${e.description || name}" (${formatCurrency(expenseAmount(e))}) is ${ratio.toFixed(1)}x your usual ${name.toLowerCase()} spend.`,
        confidence_score: Math.min(0.95, 0.6 + Math.min(0.35, Math.max(0, ratio - 1) * 0.1)),
        suggested_action: suggested,
        alternative_amount: Number((expenseAmount(e) * 0.7).toFixed(2)),
      is_resolved: false, created_at: e.expense_date,
    }
  })

  const computedRecs: SavingsRecommendation[] = [
    ...(topCat && topCat.sum > 0 ? [{
      id: 'live-rec-top', household_id: householdId || '', title: `Trim ${topCat.name} by ${cutPercent}%`,
      description: `Your biggest category this month is ${topCat.name} (${formatCurrency(topCat.sum, currency)}). A ${cutPercent}% cut saves ${formatCurrency(simulatedMonthlySave, currency)}/month (${formatCurrency(simulatedAnnualSave, currency)}/year).`,
      recommendation_type: 'budget_adjustment', potential_savings: Number(simulatedMonthlySave.toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
    ...(anomalies.length > 0 ? [{
      id: 'live-rec-anom', household_id: householdId || '', title: 'Review unusual purchases',
      description: `You have ${anomalies.length} unusually high purchase${anomalies.length === 1 ? '' : 's'}. Cutting them by 30% could save about ${formatCurrency(anomalies.reduce((s, e) => s + expenseAmount(e), 0) * 0.3, currency)}.`,
      recommendation_type: 'behavioral', potential_savings: Number((anomalies.reduce((s, e) => s + expenseAmount(e), 0) * 0.3).toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
    ...(topIncrease ? [{
      id: 'live-rec-trend', household_id: householdId || '', title: `Cap ${topIncrease.name} spending`,
      description: `${topIncrease.name} went up by ${formatCurrency(topIncrease.delta, currency)} vs last month. Set a monthly cap around ${formatCurrency(topIncrease.prev, currency)} to avoid creep.`,
      recommendation_type: 'budget_adjustment', potential_savings: Number(topIncrease.delta.toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
    ...(!topCat && liveExpenses.length === 0 ? [] : biggestThisMonth.length > 0 ? [{
      id: 'live-rec-big', household_id: householdId || '', title: 'Plan your biggest expenses',
      description: `Your largest expense this month was "${biggestThisMonth[0].description || topCatName}" at ${formatCurrency(finiteNumber(biggestThisMonth[0].amount))}. Planning big purchases in advance usually prevents overspend.`,
      recommendation_type: 'planning', potential_savings: Number((finiteNumber(biggestThisMonth[0].amount) * 0.1).toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
  ].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i)

  const displayInsights = computedInsights
  const displayFlags = computedFlags
  const displayRecs = computedRecs
  const totalPotentialSavings = displayRecs.reduce((sum, r) => sum + Number(r.potential_savings || 0), 0)
  const unresolvedFlags = displayFlags.filter((flag: any) => !flag.is_resolved).length
  const savedInsightCount = insights.length

  const markInsightRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('ai_insights').update({ is_read: true }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['ai-insights'] }) },
  })

  const resolveUnwantedFlag = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('unwanted_expense_flags').update({ is_resolved: true, resolved_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['unwanted-expense-flags'] }); toast.success('Marked as reviewed') },
  })

  const implementSavings = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('savings_recommendations').update({ is_implemented: true, implemented_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['savings-recommendations'] }); toast.success('Marked as done') },
  })

  const runAiScanMutation = useMutation({
    mutationFn: async () => {
      if (!householdId) throw new Error('No household found')
      if (liveExpenses.length === 0) throw new Error('Add some expenses first to run AI analysis')

      let source: 'local' | 'openai' = 'local'
      let newInsights: Array<Record<string, unknown>> = computedInsights
        .filter((i) => i.id.startsWith('live-'))
        .map((i) => ({
          household_id: householdId, title: i.title, description: i.description, insight_type: i.insight_type, severity: i.severity, amount_impact: i.amount_impact, is_read: false,
        }))
      let newFlags: Array<Record<string, unknown>> = computedFlags.slice(0, 6).map((f) => ({
        household_id: householdId, expense_id: f.expense_id, reason: f.reason, confidence_score: f.confidence_score, suggested_action: f.suggested_action, alternative_amount: f.alternative_amount, is_resolved: false,
      }))
      let newRecs: Array<Record<string, unknown>> = computedRecs.map((r) => ({
        household_id: householdId, title: r.title, description: r.description, recommendation_type: r.recommendation_type, potential_savings: r.potential_savings, is_implemented: false,
      }))

      try {
        const ai: AiScanResult = await requestAiScan(householdId)
        source = 'openai'
        newInsights = ai.insights.map((i) => ({
          household_id: householdId, title: i.title, description: i.description, insight_type: i.insight_type, severity: i.severity, amount_impact: i.amount_impact, is_read: false,
        }))
        newFlags = ai.flags.map((f) => ({
          household_id: householdId, expense_id: f.expense_id, reason: f.reason, confidence_score: f.confidence_score, suggested_action: f.suggested_action, alternative_amount: f.alternative_amount, is_resolved: false,
        }))
        newRecs = ai.recs.map((r) => ({
          household_id: householdId, title: r.title, description: r.description, recommendation_type: r.recommendation_type, potential_savings: r.potential_savings, is_implemented: false,
        }))
      } catch (error: any) {
        toast.info(`OpenAI unavailable (${error?.message || 'not configured'}). Used on-device analysis.`)
      }

      if (newInsights.length > 0) { const { error } = await (supabase.from('ai_insights') as any).insert(newInsights); if (error) throw error }
      if (newFlags.length > 0) { const { error } = await (supabase.from('unwanted_expense_flags') as any).insert(newFlags); if (error) throw error }
      if (newRecs.length > 0) { const { error } = await (supabase.from('savings_recommendations') as any).insert(newRecs); if (error) throw error }
      setAiSource(source)
      return { insightsCount: newInsights.length, flagsCount: newFlags.length, recsCount: newRecs.length, source }
    },
    onSuccess: ({ insightsCount, flagsCount, recsCount, source }) => {
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] })
      queryClient.invalidateQueries({ queryKey: ['unwanted-expense-flags'] })
      queryClient.invalidateQueries({ queryKey: ['savings-recommendations'] })
      toast.success(`${source === 'openai' ? 'OpenAI' : 'On-device'} scan complete: ${insightsCount} insights, ${flagsCount} flags, ${recsCount} tips`)
    },
    onError: (err: any) => toast.error(err.message || 'AI scan failed'),
  })

  const askCoach = async (question: string) => {
    const q = question.trim()
    if (!q || isCoachTyping) return

    setCoachMessages((prev) => [...prev, { role: 'user', text: q }])
    setCoachInput('')
    setIsCoachTyping(true)

    if (householdId) {
      try {
        const answer = await askAiCoach(householdId, q)
        if (answer) {
          setCoachMessages((prev) => [...prev, { role: 'ai', text: answer, meta: 'OpenAI' }])
          setAiSource('openai')
          setIsCoachTyping(false)
          return
        }
      } catch {
        setAiSource('local')
      }
    }

    const lower = q.toLowerCase()
    const top3 = topCategories.slice(0, 3)
    const budgetHot = [...overBudget, ...nearBudget][0]
    let reply = `You've spent ${formatCurrency(thisMonthTotal, currency)} this month through day ${dayOfMonth} across ${thisMonthExpenses.length} transactions. Projected month-end: ${formatCurrency(projected30Day, currency)}.`
    let meta = `Based on ${thisMonthExpenses.length} txns this month`

    if (lower.includes('top') || lower.includes('most') || lower.includes('highest') || lower.includes('where') || lower.includes('category')) {
      reply = topCat
        ? `Top categories this month: ${top3.map((c) => `${c.name} ${formatCurrency(c.sum, currency)} (${c.pct.toFixed(0)}%)`).join(' â€¢ ')}. Biggest lever: ${topCat.name} â€” cutting ${cutPercent}% saves ${formatCurrency(simulatedMonthlySave, currency)}/mo.`
        : 'No expenses yet this month, so I cannot rank categories yet. Add an expense to get started.'
      meta = topCat ? `Top category: ${topCat.name}` : 'No data yet'
    } else if (lower.includes('save') || lower.includes('cut') || lower.includes('reduce') || lower.includes('tip') || lower.includes('advice')) {
      const actions = [
        topCat ? `Cut ${topCat.name} by ${cutPercent}% â†’ save ${formatCurrency(simulatedMonthlySave, currency)}/mo` : null,
        anomalies[0] ? `Review "${anomalies[0].description || anomalies[0].categories?.name || 'large purchase'}" (${formatCurrency(Number(anomalies[0].amount))})` : null,
        topIncrease ? `Cap ${topIncrease.name} near last month (${formatCurrency(topIncrease.prev, currency)})` : null,
      ].filter(Boolean)
      reply = actions.length ? `Best ways to save now:\n${actions.map((a, i) => `${i + 1}. ${a}`).join('\n')}` : 'Add a few expenses and I will point out the best place to save.'
      meta = `Potential: ${formatCurrency(totalPotentialSavings, currency)}/mo`
    } else if (lower.includes('anomal') || lower.includes('spike') || lower.includes('unusual') || lower.includes('weird') || lower.includes('review')) {
      reply = anomalies.length > 0
        ? `I found ${anomalies.length} unusual expense(s):\n${anomalies.slice(0, 3).map((e, i) => `${i + 1}. ${e.description || e.categories?.name || 'Expense'} â€” ${formatCurrency(expenseAmount(e))}`).join('\n')}\nTip: review these first for quick savings.`
        : 'No unusual spending spikes detected based on your history. Your spending looks consistent.'
      meta = `${anomalies.length} flagged`
    } else if (lower.includes('compare') || lower.includes('last month') || lower.includes('trend') || lower.includes('vs')) {
      reply = monthChange.comparable
        ? `This month through day ${dayOfMonth}: ${formatCurrency(thisMonthTotal, currency)}. Last month through day ${comparisonDays}: ${formatCurrency(prevMonthToDate, currency)}. That's ${monthChange.label} ${monthChange.direction === 'flat' ? 'the same' : monthChange.direction}.${topIncrease ? ` Biggest increase: ${topIncrease.name} (+${formatCurrency(topIncrease.delta, currency)}).` : ''}`
        : `You've spent ${formatCurrency(thisMonthTotal, currency)} this month. There was no spending on this day last month, so a percentage change is not meaningful.`
      meta = prevMonthToDate > 0 ? `${monthChange.direction === 'flat' ? 'Steady' : monthChange.direction === 'lower' ? 'Down' : 'Up'} ${monthChange.label}` : 'No last-month baseline'
    } else if (lower.includes('budget') || lower.includes('limit')) {
      reply = budgetRisks.length > 0
        ? `Budget watch:\n${budgetRisks.slice(0, 3).map((b) => `â€¢ ${b.name}: ${b.pct > 100 ? `${(b.pct - 100).toFixed(0)}% over` : `${b.pct.toFixed(0)}% used`} (${formatCurrency(b.spent, currency)} / ${formatCurrency(b.limit, currency)})`).join('\n')}${overBudget.length > 0 ? `\nAction: pause non-essential ${overBudget[0].name} spending.` : ''}`
        : 'No budgets found yet. Set a budget to get limit alerts and smarter advice.'
      meta = budgetHot ? `${budgetHot.name} ${budgetHot.pct > 100 ? `${(budgetHot.pct - 100).toFixed(0)}% over` : `at ${budgetHot.pct.toFixed(0)}%`}` : 'No budgets'
    } else if (lower.includes('big') || lower.includes('largest') || lower.includes('expensive')) {
      reply = biggestThisMonth.length > 0
        ? `Largest expenses this month:\n${biggestThisMonth.map((e, i) => `${i + 1}. ${e.description || e.categories?.name || 'Expense'} â€” ${formatCurrency(expenseAmount(e))}`).join('\n')}`
        : 'No expenses recorded this month yet.'
      meta = 'Top 3 purchases'
    } else if (lower.includes('forecast') || lower.includes('project') || lower.includes('end of month')) {
      reply = `At ${formatCurrency(burnRate, currency)}/day, your projected month-end spend is ${formatCurrency(projected30Day, currency)}. You have about ${Math.max(0, daysInMonth - dayOfMonth)} day(s) left in ${monthLabel}.`
      meta = 'Forecast'
    } else if (lower.includes('summary') || lower.includes('overview') || lower.includes('how am i')) {
      reply = `Summary for ${monthLabel}: spent ${formatCurrency(thisMonthTotal, currency)} (${thisMonthExpenses.length} txns), forecast ${formatCurrency(projected30Day, currency)}. ${topCat ? `Top category: ${topCat.name} (${formatCurrency(topCat.sum, currency)}).` : ''} ${anomalies.length ? `${anomalies.length} unusual purchase(s) to review.` : 'No unusual spikes.'}`
      meta = 'Monthly summary'
    } else if (lower.includes('help') || lower.includes('what can you do')) {
      reply = 'I can help with: top categories, savings plan, unusual purchases, budget status, month comparison, forecast, and your biggest expenses. Try one of the quick actions below.'
      meta = 'Coach capabilities'
    }

    setTimeout(() => {
      setCoachMessages((prev) => [...prev, { role: 'ai', text: reply, meta }])
      setIsCoachTyping(false)
    }, 250)
  }

  const clearCoach = () => {
    setCoachMessages([{ role: 'ai', text: 'Chat cleared. Ask me about your spending, budget, or savings opportunities.', meta: 'Fresh start' }])
    setCoachInput('')
  }


  if (householdLoading || insightsLoading || unwantedLoading || savingsLoading) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <div className="h-8 w-56 animate-pulse rounded-xl bg-light-surface-container-high" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-light-surface-container-high" />
        </div>
        <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (<div key={i} className="h-36 animate-pulse rounded-2xl bg-light-surface-container-lowest" />))}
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
        <p className="mt-gutter-xs mb-gutter-lg font-body text-body-md text-light-on-surface-variant">Create a household first to view AI insights</p>
        <Link to="/household" className="inline-flex items-center justify-center rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container">Create Household</Link>
      </div>
    )
  }

  const tabs = [
    { id: 'overview' as const, label: `Insights & Coach (${displayInsights.length})` },
    { id: 'unwanted' as const, label: `Review Spending (${displayFlags.length})` },
    { id: 'savings' as const, label: `Save Money (${displayRecs.length})` },
  ]

  const severityPill = (severity: string) => severity === 'critical' ? 'bg-warning-container text-on-warning-container' : severity === 'warning' ? 'bg-light-surface-container-high text-light-on-surface' : 'bg-light-secondary-container/60 text-light-on-secondary-container'

  const topAnomaly = anomalies[0]
  const anomalyLabel = topAnomaly
    ? `${topAnomaly.categories?.name || topAnomaly.description || 'Unusual spend'} ${formatCurrency(expenseAmount(topAnomaly), currency)}`
    : 'No unusual spikes'

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-44" /></div>}>
        <NativeAIInsightsView
          currency={currency}
          projected30Day={projected30Day}
          burnRate={burnRate}
          anomaliesCount={anomalies.length}
          anomalyLabel={anomalyLabel}
          cutPercent={cutPercent}
          onCutPercentChange={setCutPercent}
          topCatName={topCatName}
          simulatedMonthlySave={simulatedMonthlySave}
          simulatedAnnualSave={simulatedAnnualSave}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          displayInsights={displayInsights}
          displayFlags={displayFlags}
          displayRecs={displayRecs}
          coachMessages={coachMessages}
          coachInput={coachInput}
          onCoachInputChange={setCoachInput}
          onAskCoach={(q) => { void askCoach(q) }}
          onRunScan={() => runAiScanMutation.mutate()}
          isScanning={runAiScanMutation.isPending}
          isCoachTyping={isCoachTyping}
          coachEndRef={coachEndRef}
        />
      </Suspense>
    )
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-light-on-surface">AI Financial Intelligence</h1>
            <span className="rounded-full bg-light-secondary-container/60 px-2.5 py-0.5 font-label text-label-md text-light-on-secondary-container">
              {aiSource === 'openai' ? 'OpenAI-powered' : 'On-device analysis'}
            </span>
          </div>
          <p className="mt-gutter-xs max-w-3xl font-body text-body-md text-light-on-surface-variant">
            Spending patterns, unwanted expense flags, and savings recommendations in {getDisplayCurrency()}.
          </p>
        </div>
        <button type="button" onClick={() => runAiScanMutation.mutate()} disabled={runAiScanMutation.isPending} className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
          <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          {runAiScanMutation.isPending ? 'Scanning...' : 'Save AI scan'}
        </button>
      </div>

      <section aria-label="Spending summary" className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2 xl:grid-cols-4">
        <article className="flex flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-center justify-between"><p className="font-label text-label-md text-light-primary">Spent this month</p><Wallet className="h-[18px] w-[18px] text-light-primary" aria-hidden="true" /></div>
          <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">{formatCurrency(thisMonthTotal, currency)}</p>
          <p className="font-body text-body-sm text-light-on-surface-variant">{thisMonthExpenses.length} transaction{thisMonthExpenses.length === 1 ? '' : 's'} â€¢ {formatCurrency(burnRate, currency)}/day</p>
        </article>
        <article className="flex flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-center justify-between"><p className="font-label text-label-md text-light-primary">Month-end forecast</p><TrendingUp className="h-[18px] w-[18px] text-light-primary" aria-hidden="true" /></div>
          <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">{formatCurrency(projected30Day, currency)}</p>
          <p className="font-body text-body-sm text-light-on-surface-variant">Based on your current daily pace</p>
        </article>
        <article className="flex flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-center justify-between"><p className="font-label text-label-md text-light-primary">Vs last month</p>{monthChange.direction === 'lower' ? <TrendingDown className="h-[18px] w-[18px] text-light-secondary" aria-hidden="true" /> : <TrendingUp className="h-[18px] w-[18px] text-light-on-surface-variant" aria-hidden="true" />}</div>
          <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">{prevMonthToDate > 0 ? `${monthChange.direction === 'flat' ? '0%' : monthChange.label}` : 'â€”'}</p>
          <p className="font-body text-body-sm text-light-on-surface-variant">{prevMonthToDate > 0 ? `${monthChange.direction === 'flat' ? 'Same' : monthChange.direction === 'lower' ? 'Lower' : 'Higher'} than the same day last month` : 'No same-day baseline yet'}</p>
        </article>
        <article className="flex flex-col justify-between gap-gutter-sm rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-center justify-between"><p className="font-label text-label-md text-light-primary">Savings opportunity</p><Target className="h-[18px] w-[18px] text-light-primary" aria-hidden="true" /></div>
          <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">{formatCurrency(totalPotentialSavings, currency)}</p>
          <p className="font-body text-body-sm text-light-on-surface-variant">Estimated monthly savings from tips below</p>
        </article>
      </section>

      <section className="grid grid-cols-1 items-stretch gap-gutter-lg xl:grid-cols-3">
        <article className="rounded-2xl bg-light-surface-container-lowest p-gutter-lg xl:col-span-2">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Where your money goes</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Top categories this month (based on real expenses)</p>
            </div>
            <span className="rounded-full bg-light-surface-container-low px-2.5 py-1 font-label text-label-md text-light-on-surface-variant">{topCategories.length} categories</span>
          </div>
          <div className="mt-gutter-md flex flex-col gap-gutter-sm">
            {topCategories.length === 0 ? (
              <p className="rounded-xl bg-light-surface-container-low px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">No expenses this month yet. Add an expense to see your spending breakdown.</p>
            ) : topCategories.slice(0, 5).map((cat) => (
              <div key={cat.name} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm">
                  <span className="truncate text-light-on-surface">{cat.name}</span>
                  <span className="shrink-0 tabular-nums text-light-on-surface-variant">{formatCurrency(cat.sum, currency)} <span className="text-light-on-surface-variant/70">({cat.pct.toFixed(0)}%)</span></span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-light-surface-container-high" aria-hidden="true">
                  <div className="h-full rounded-full bg-light-primary" style={{ width: `${Math.max(4, Math.min(100, cat.pct))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="flex flex-col justify-between gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-label text-label-md text-light-primary">Savings simulator</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">See the impact of small cuts</p>
            </div>
            <span className="font-mono text-mono-md tabular-nums text-light-on-surface-variant">{cutPercent}%</span>
          </div>
          <div>
            <p className="font-headline text-display-md-mobile tabular-nums text-light-on-surface sm:text-display-md">{formatCurrency(simulatedMonthlySave, currency)}<span className="ml-1 font-body text-body-md text-light-on-surface-variant">/mo</span></p>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">That's {formatCurrency(simulatedAnnualSave, currency)} per year if you cut <span className="font-medium text-light-on-surface">{topCatName}</span>.</p>
          </div>
          <div className="flex flex-col gap-2">
            <input type="range" min={5} max={40} step={5} value={cutPercent} onChange={(e) => setCutPercent(Number(e.target.value))} aria-label="Savings cut percentage" className="w-full cursor-pointer accent-light-primary" />
            <div className="flex justify-between font-label text-[11px] text-light-on-surface-variant"><span>5%</span><span>40%</span></div>
          </div>
        </article>
      </section>
      {budgetRisks.length > 0 && (overBudget.length > 0 || nearBudget.length > 0) && (
        <section aria-label="Budget alerts" className="rounded-2xl bg-warning-container/40 p-gutter-lg">
          <div className="flex items-start gap-gutter-sm">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warning-container text-on-warning-container"><Bell className="h-4 w-4" aria-hidden="true" /></div>
            <div className="min-w-0 flex-1">
              <h2 className="font-title text-title-md text-light-on-surface">Budget watch</h2>
              <div className="mt-gutter-sm flex flex-col gap-2">
                {[...overBudget, ...nearBudget].slice(0, 3).map((b) => (
                  <div key={b.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-light-surface-container-lowest/80 px-3 py-2">
                    <p className="font-body text-body-sm text-light-on-surface"><span className="font-medium">{b.name}</span> <span className="text-light-on-surface-variant">â€” {formatCurrency(b.spent, currency)} of {formatCurrency(b.limit, currency)}</span></p>
                    <span className={`rounded-full px-2 py-0.5 font-label text-label-md ${b.pct >= 100 ? 'bg-warning-container text-on-warning-container' : 'bg-light-surface-container-high text-light-on-surface'}`}>{b.pct <= 100 ? `${b.pct.toFixed(0)}% used` : `${(b.pct - 100).toFixed(0)}% over budget`}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      <div role="tablist" aria-label="Insight categories" className="flex flex-wrap items-center gap-gutter-sm">
        {tabs.map((tab) => (
          <button key={tab.id} role="tab" type="button" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`rounded-full px-gutter-lg py-2 font-label text-label-md transition-colors duration-150 ${activeTab === tab.id ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low'}`}>{tab.label}</button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <section aria-label="Insights and coach" className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-12">
          <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg lg:col-span-6">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">Personalized insights</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">What your spending data says right now</p>
              </div>
              {savedInsightCount > 0 && <span className="shrink-0 rounded-full bg-light-surface-container-low px-2.5 py-0.5 font-label text-label-md text-light-on-surface-variant">{savedInsightCount} saved</span>}
            </div>
            <div className="flex flex-col gap-gutter-sm">
              {displayInsights.length === 0 ? (
                <div className="rounded-xl bg-light-surface-container-low px-4 py-10 text-center">
                  <Lightbulb className="mx-auto mb-2 h-6 w-6 text-light-on-surface-variant" aria-hidden="true" />
                  <p className="font-body text-body-sm text-light-on-surface-variant">No insights yet. Add a few expenses and Iâ€™ll show where your money goes.</p>
                </div>
              ) : displayInsights.map((insight) => (
                <div key={insight.id} className="flex items-start justify-between gap-gutter-md rounded-xl bg-light-surface-container-low p-gutter-md">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-title text-title-md text-light-on-surface">{insight.title}</h3>
                      <span className={`rounded-full px-2 py-0.5 font-label text-[11px] ${severityPill(insight.severity)}`}>{insight.severity}</span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{insight.description}</p>
                    {!insight.is_read && !insight.id.startsWith('live-') && (
                      <button type="button" onClick={() => markInsightRead.mutate(insight.id)} disabled={markInsightRead.isPending} className="inline-flex w-fit items-center gap-1 font-label text-label-md text-light-primary transition-colors duration-150 hover:text-light-primary-container disabled:opacity-60">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />Mark as read
                      </button>
                    )}
                  </div>
                  <span className="shrink-0 font-headline text-title-md tabular-nums text-light-on-surface">{formatCurrency(Number(insight.amount_impact || 0), currency)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg lg:col-span-6">
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-secondary-container/70 text-light-on-secondary-container"><Bot className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">Ask AI Financial Coach</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Answers based on your real spending data</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-light-secondary-container/40 px-2.5 py-1 font-label text-[11px] text-light-on-secondary-container"><span className="h-1.5 w-1.5 rounded-full bg-light-secondary" aria-hidden="true" />Live data</span>
              </div>
              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl bg-light-surface-container-low p-gutter-md">
                {coachMessages.map((m, idx) => (
                  <div key={idx} className={`max-w-[92%] rounded-2xl px-3.5 py-2 ${m.role === 'user' ? 'ml-auto bg-light-primary text-light-on-primary' : 'mr-auto border border-light-outline-variant/40 bg-light-surface-container-lowest text-light-on-surface'}`}>
                    {m.role === 'ai' && <p className="mb-1 font-label text-[11px] uppercase tracking-wide text-light-on-surface-variant/80">Coach</p>}
                    <p className="whitespace-pre-line font-body text-body-md">{m.text}</p>
                    {m.meta && <p className={`mt-1 font-label text-[11px] ${m.role === 'user' ? 'text-light-on-primary/80' : 'text-light-on-surface-variant'}`}>{m.meta}</p>}
                  </div>
                ))}
                {isCoachTyping && (
                  <div className="mr-auto inline-flex items-center gap-2 rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest px-3.5 py-2 font-body text-body-sm text-light-on-surface-variant">
                    <span className="inline-flex gap-1"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-light-primary" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-light-primary [animation-delay:120ms]" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-light-primary [animation-delay:240ms]" /></span>
                    Analyzing your spending...
                  </div>
                )}
                <div ref={coachEndRef} />
              </div>
            </div>
            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {[
                  { label: 'Top categories', q: 'Where am I spending most?' },
                  { label: 'Savings plan', q: 'How can I save this month?' },
                  { label: 'Unusual spends', q: 'Any unusual spending?' },
                  { label: 'Budget status', q: 'How are my budgets doing?' },
                  { label: 'Forecast', q: 'What is my month-end forecast?' },
                ].map((a) => (
                  <button key={a.label} type="button" onClick={() => askCoach(a.q)} className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high">
                    <Sparkles className="h-3 w-3 text-light-primary" aria-hidden="true" />{a.label}
                  </button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); askCoach(coachInput) }} className="flex items-center gap-gutter-sm">
                <input type="text" value={coachInput} onChange={(e) => setCoachInput(e.target.value)} placeholder="Ask about spending, budgets, or savings..." aria-label="Ask AI Financial Coach" className="flex-1 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary" />
                <button type="submit" disabled={!coachInput.trim() || isCoachTyping} className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60"><Send className="h-[18px] w-[18px]" aria-hidden="true" />Ask</button>
              </form>
              <div className="flex items-center justify-between gap-gutter-sm">
                <p className="font-body text-[12px] text-light-on-surface-variant">Uses your real expense & budget data â€¢ no bank credentials</p>
                <button type="button" onClick={clearCoach} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label text-label-md text-light-on-surface-variant transition-colors hover:bg-light-surface-container-low hover:text-light-on-surface">
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />Clear chat
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
      {activeTab === 'unwanted' && (
        <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Spending to review</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Unusual or high-impact purchases worth a second look</p>
            </div>
            {unresolvedFlags > 0 && <span className="shrink-0 rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-md text-on-warning-container">{unresolvedFlags} to review</span>}
          </div>
          <div className="flex flex-col gap-gutter-sm">
            {displayFlags.length === 0 ? (
              <p className="rounded-xl bg-light-surface-container-low px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">Nothing unusual detected. Nice and steady spending.</p>
            ) : displayFlags.map((flag) => (
              <div key={flag.id} className="flex flex-col gap-gutter-sm rounded-xl bg-warning-container/30 p-gutter-md sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-gutter-xs">
                  <p className="font-title text-title-md text-light-on-surface">{flag.reason}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">Confidence: {Math.round(flag.confidence_score * 100)}% â€¢ Suggestion: {flag.suggested_action || 'review'}</p>
                  {flag.alternative_amount != null && <p className="font-body text-body-sm tabular-nums text-light-on-surface-variant">Try keeping it around: {formatCurrency(Number(flag.alternative_amount), currency)}</p>}
                </div>
                {flag.is_resolved ? (
                  <span className="inline-flex w-fit shrink-0 items-center gap-1 rounded-full bg-light-secondary-container/60 px-2.5 py-1 font-label text-label-md text-light-on-secondary-container"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Reviewed</span>
                ) : !flag.id.startsWith('live-') && (
                  <button type="button" onClick={() => resolveUnwantedFlag.mutate(flag.id)} disabled={resolveUnwantedFlag.isPending} className="inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-light-primary px-3.5 py-1.5 font-label text-label-md text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60"><Check className="h-3.5 w-3.5" aria-hidden="true" />Mark reviewed</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'savings' && (
        <div className="flex flex-col gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Ways to save</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Practical actions based on your real spending</p>
            </div>
            {totalPotentialSavings > 0 && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-light-secondary-container/60 px-2.5 py-0.5 font-label text-label-md text-light-on-secondary-container"><Wallet className="h-3.5 w-3.5" aria-hidden="true" />{formatCurrency(totalPotentialSavings, currency)}/mo potential</span>}
          </div>
          <div className="flex flex-col gap-gutter-sm">
            {displayRecs.length === 0 ? (
              <p className="rounded-xl bg-light-surface-container-low px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">No savings tips yet. Add expenses to get personalized suggestions.</p>
            ) : displayRecs.map((rec) => (
              <div key={rec.id} className="flex flex-col gap-gutter-sm rounded-xl bg-light-secondary-container/20 p-gutter-md sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-gutter-xs">
                  <p className="font-title text-title-md text-light-on-surface">{rec.title}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{rec.description}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-gutter-sm">
                  <span className="rounded-full bg-light-secondary-container/70 px-2.5 py-1 font-label text-label-md text-light-on-secondary-container">Save {formatCurrency(Number(rec.potential_savings), currency)}/mo</span>
                  {rec.is_implemented ? (
                    <span className="inline-flex items-center gap-1 font-label text-label-md text-light-secondary"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Done</span>
                  ) : !rec.id.startsWith('live-') && (
                    <button type="button" onClick={() => implementSavings.mutate(rec.id)} disabled={implementSavings.isPending} className="inline-flex items-center justify-center gap-1 rounded-full bg-light-primary px-3.5 py-1.5 font-label text-label-md text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60"><Check className="h-3.5 w-3.5" aria-hidden="true" />Mark done</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}








