import io, re
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()

# remove duplicate display block at end area
dup = """  const displayInsights = computedInsights
  const displayFlags = computedFlags
  const displayRecs = computedRecs
  const totalPotentialSavings = displayRecs.reduce((sum, r) => sum + Number(r.potential_savings || 0), 0)
  const unresolvedFlags = displayFlags.length
  const savedInsightCount = insights.length
"""
# keep none for now; we'll insert properly
s = s.replace(dup, '')

# insert derived + mutations + askCoach in correct spot (before askCoach)
marker = "  const askCoach = (question: string) => {"
if marker not in s:
    print('NO MARKER'); raise SystemExit(1)

ins = r"""
  const computedInsights: AIInsight[] = liveExpenses.length > 0 ? [
    ...(topCat ? [{
      id: 'live-top-cat', household_id: householdId || '', title: `Top spending: ${topCat.name}`,
      description: `${topCat.name} is ${topCat.pct.toFixed(0)}% of this month's spending (${formatCurrency(topCat.sum, currency)} across ${topCat.count} transaction${topCat.count === 1 ? '' : 's'}). Cutting it by ${cutPercent}% saves about ${formatCurrency(simulatedMonthlySave, currency)}/month.`,
      insight_type: 'category_trend', severity: (topCat.pct > 40 ? 'warning' : 'info') as 'warning' | 'info', amount_impact: Number(topCat.sum.toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
    {
      id: 'live-forecast', household_id: householdId || '', title: 'Monthly forecast',
      description: `You've spent ${formatCurrency(thisMonthTotal, currency)} in ${dayOfMonth} day${dayOfMonth === 1 ? '' : 's'} (${formatCurrency(burnRate, currency)}/day). At this pace you'll spend about ${formatCurrency(projected30Day, currency)} by month end.`,
      insight_type: 'spending_pattern', severity: (projected30Day > prevMonthTotal && prevMonthTotal > 0 ? 'warning' : 'info') as 'warning' | 'info', amount_impact: Number(projected30Day.toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    },
    ...(prevMonthTotal > 0 ? [{
      id: 'live-compare', household_id: householdId || '', title: monthChange <= 0 ? 'Spending is down vs last month' : 'Spending is up vs last month',
      description: `This month so far: ${formatCurrency(thisMonthTotal, currency)}. Last month total: ${formatCurrency(prevMonthTotal, currency)} (${Math.abs(monthChange).toFixed(0)}% ${monthChange <= 0 ? 'lower' : 'higher'} pace so far).`,
      insight_type: 'comparison', severity: (monthChange > 20 ? 'warning' : 'info') as 'warning' | 'info', amount_impact: Number(Math.abs(thisMonthTotal - prevMonthTotal).toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
    ...(topIncrease ? [{
      id: 'live-increase', household_id: householdId || '', title: `${topIncrease.name} spending increased`,
      description: `${topIncrease.name} rose from ${formatCurrency(topIncrease.prev, currency)} last month to ${formatCurrency(topIncrease.current, currency)} this month (+${formatCurrency(topIncrease.delta, currency)}). Consider setting a limit.`,
      insight_type: 'category_trend', severity: 'warning' as const, amount_impact: Number(topIncrease.delta.toFixed(2)), category_id: null, is_read: false, created_at: new Date().toISOString(),
    }] : []),
    ...(overBudget.length > 0 ? [{
      id: 'live-budget-over', household_id: householdId || '', title: `Budget exceeded: ${overBudget[0].name}`,
      description: `${overBudget[0].name} is at ${overBudget[0].pct.toFixed(0)}% of its budget (${formatCurrency(overBudget[0].spent, currency)} of ${formatCurrency(overBudget[0].limit, currency)}). ${overBudget.length > 1 ? `+${overBudget.length - 1} more over budget.` : 'Pause non-essential spending here.'}`,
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
    const ratio = avg > 0 ? Number(e.amount) / avg : 1
    const suggested = ratio >= 1.5 ? 'reduce' : 'review'
    return {
      id: `live-flag-${e.id}`, household_id: householdId || '', expense_id: e.id,
      reason: `"${e.description || name}" (${formatCurrency(Number(e.amount), e.currency_code || currency)}) is ${ratio.toFixed(1)}x your usual ${name.toLowerCase()} spend.`,
      confidence_score: Math.min(0.95, 0.6 + Math.max(0, ratio - 1) * 0.1),
      suggested_action: suggested,
      alternative_amount: Number((Number(e.amount) * 0.7).toFixed(2)),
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
      description: `You have ${anomalies.length} unusually high purchase${anomalies.length === 1 ? '' : 's'}. Cutting them by 30% could save about ${formatCurrency(anomalies.reduce((s, e) => s + Number(e.amount), 0) * 0.3, currency)}.`,
      recommendation_type: 'behavioral', potential_savings: Number((anomalies.reduce((s, e) => s + Number(e.amount), 0) * 0.3).toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
    ...(topIncrease ? [{
      id: 'live-rec-trend', household_id: householdId || '', title: `Cap ${topIncrease.name} spending`,
      description: `${topIncrease.name} went up by ${formatCurrency(topIncrease.delta, currency)} vs last month. Set a monthly cap around ${formatCurrency(topIncrease.prev, currency)} to avoid creep.`,
      recommendation_type: 'budget_adjustment', potential_savings: Number(topIncrease.delta.toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
    ...(!topCat && liveExpenses.length === 0 ? [] : biggestThisMonth.length > 0 ? [{
      id: 'live-rec-big', household_id: householdId || '', title: 'Plan your biggest expenses',
      description: `Your largest expense this month was "${biggestThisMonth[0].description || topCatName}" at ${formatCurrency(Number(biggestThisMonth[0].amount), biggestThisMonth[0].currency_code || currency)}. Planning big purchases in advance usually prevents overspend.`,
      recommendation_type: 'planning', potential_savings: Number((Number(biggestThisMonth[0].amount) * 0.1).toFixed(2)), category_id: null, is_implemented: false, created_at: new Date().toISOString(),
    }] : []),
  ].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i)

  const displayInsights = computedInsights
  const displayFlags = computedFlags
  const displayRecs = computedRecs
  const totalPotentialSavings = displayRecs.reduce((sum, r) => sum + Number(r.potential_savings || 0), 0)
  const unresolvedFlags = displayFlags.length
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

      const newInsights = computedInsights.filter((i) => i.id.startsWith('live-')).map((i) => ({
        household_id: householdId, title: i.title, description: i.description, insight_type: i.insight_type, severity: i.severity, amount_impact: i.amount_impact, is_read: false,
      }))
      const newFlags = computedFlags.slice(0, 6).map((f) => ({
        household_id: householdId, expense_id: f.expense_id, reason: f.reason, confidence_score: f.confidence_score, suggested_action: f.suggested_action, alternative_amount: f.alternative_amount, is_resolved: false,
      }))
      const newRecs = computedRecs.map((r) => ({
        household_id: householdId, title: r.title, description: r.description, recommendation_type: r.recommendation_type, potential_savings: r.potential_savings, is_implemented: false,
      }))

      if (newInsights.length > 0) { const { error } = await (supabase.from('ai_insights') as any).insert(newInsights); if (error) throw error }
      if (newFlags.length > 0) { const { error } = await (supabase.from('unwanted_expense_flags') as any).insert(newFlags); if (error) throw error }
      if (newRecs.length > 0) { const { error } = await (supabase.from('savings_recommendations') as any).insert(newRecs); if (error) throw error }
      return { insightsCount: newInsights.length, flagsCount: newFlags.length, recsCount: newRecs.length }
    },
    onSuccess: ({ insightsCount, flagsCount, recsCount }) => {
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] })
      queryClient.invalidateQueries({ queryKey: ['unwanted-expense-flags'] })
      queryClient.invalidateQueries({ queryKey: ['savings-recommendations'] })
      toast.success(`Scan complete: ${insightsCount} insights, ${flagsCount} flags, ${recsCount} tips`)
    },
    onError: (err: any) => toast.error(err.message || 'AI scan failed'),
  })

"""
s = s.replace(marker, ins + marker, 1)
io.open(p,'w',encoding='utf-8',newline='').write(s)
print('ok')
