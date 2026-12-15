import io,sys
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
start=s.find("  const askCoach = (question: string) => {")
end=s.find("  if (householdLoading || insightsLoading || unwantedLoading || savingsLoading) {")
if start<0 or end<0:
    print('NOTFOUND', start, end); sys.exit(1)
new = r"""
  const askCoach = (question: string) => {
    const q = question.trim()
    if (!q || isCoachTyping) return
    const lower = q.toLowerCase()
    const top3 = topCategories.slice(0, 3)
    const budgetHot = [...overBudget, ...nearBudget][0]
    let reply = `You've spent ${formatCurrency(thisMonthTotal, currency)} this month across ${thisMonthExpenses.length} transactions. Projected month-end: ${formatCurrency(projected30Day, currency)}.`
    let meta = `Based on ${thisMonthExpenses.length} txns this month`

    if (lower.includes('top') || lower.includes('most') || lower.includes('highest') || lower.includes('where') || lower.includes('category')) {
      reply = topCat
        ? `Top categories this month: ${top3.map((c) => `${c.name} ${formatCurrency(c.sum, currency)} (${c.pct.toFixed(0)}%)`).join(' • ')}. Biggest lever: ${topCat.name} — cutting ${cutPercent}% saves ${formatCurrency(simulatedMonthlySave, currency)}/mo.`
        : 'No expenses yet this month, so I cannot rank categories yet. Add an expense to get started.'
      meta = topCat ? `Top category: ${topCat.name}` : 'No data yet'
    } else if (lower.includes('save') || lower.includes('cut') || lower.includes('reduce') || lower.includes('tip') || lower.includes('advice')) {
      const actions = [
        topCat ? `Cut ${topCat.name} by ${cutPercent}% → save ${formatCurrency(simulatedMonthlySave, currency)}/mo` : null,
        anomalies[0] ? `Review "${anomalies[0].description || anomalies[0].categories?.name || 'large purchase'}" (${formatCurrency(Number(anomalies[0].amount), anomalies[0].currency_code || currency)})` : null,
        topIncrease ? `Cap ${topIncrease.name} near last month (${formatCurrency(topIncrease.prev, currency)})` : null,
      ].filter(Boolean)
      reply = actions.length ? `Best ways to save now:\n${actions.map((a, i) => `${i + 1}. ${a}`).join('\n')}` : 'Add a few expenses and I will point out the best place to save.'
      meta = `Potential: ${formatCurrency(totalPotentialSavings, currency)}/mo`
    } else if (lower.includes('anomal') || lower.includes('spike') || lower.includes('unusual') || lower.includes('weird') || lower.includes('review')) {
      reply = anomalies.length > 0
        ? `I found ${anomalies.length} unusual expense(s):\n${anomalies.slice(0, 3).map((e, i) => `${i + 1}. ${e.description || e.categories?.name || 'Expense'} — ${formatCurrency(Number(e.amount), e.currency_code || currency)}`).join('\n')}\nTip: review these first for quick savings.`
        : 'No unusual spending spikes detected based on your history. Your spending looks consistent.'
      meta = `${anomalies.length} flagged`
    } else if (lower.includes('compare') || lower.includes('last month') || lower.includes('trend') || lower.includes('vs')) {
      reply = prevMonthTotal > 0
        ? `This month: ${formatCurrency(thisMonthTotal, currency)} so far. Last month: ${formatCurrency(prevMonthTotal, currency)}. That's ${Math.abs(monthChange).toFixed(0)}% ${monthChange <= 0 ? 'lower' : 'higher'} so far.${topIncrease ? ` Biggest increase: ${topIncrease.name} (+${formatCurrency(topIncrease.delta, currency)}).` : ''}`
        : `You've spent ${formatCurrency(thisMonthTotal, currency)} this month. I need last month's data for a full comparison.`
      meta = prevMonthTotal > 0 ? `${monthChange <= 0 ? 'Down' : 'Up'} ${Math.abs(monthChange).toFixed(0)}%` : 'No last-month baseline'
    } else if (lower.includes('budget') || lower.includes('limit')) {
      reply = budgetRisks.length > 0
        ? `Budget watch:\n${budgetRisks.slice(0, 3).map((b) => `• ${b.name}: ${b.pct.toFixed(0)}% used (${formatCurrency(b.spent, currency)} / ${formatCurrency(b.limit, currency)})`).join('\n')}${overBudget.length > 0 ? `\nAction: pause non-essential ${overBudget[0].name} spending.` : ''}`
        : 'No budgets found yet. Set a budget to get limit alerts and smarter advice.'
      meta = budgetHot ? `${budgetHot.name} at ${budgetHot.pct.toFixed(0)}%` : 'No budgets'
    } else if (lower.includes('big') || lower.includes('largest') || lower.includes('expensive')) {
      reply = biggestThisMonth.length > 0
        ? `Largest expenses this month:\n${biggestThisMonth.map((e, i) => `${i + 1}. ${e.description || e.categories?.name || 'Expense'} — ${formatCurrency(Number(e.amount), e.currency_code || currency)}`).join('\n')}`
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

    setCoachMessages((prev) => [...prev, { role: 'user', text: q }])
    setCoachInput('')
    setIsCoachTyping(true)
    setTimeout(() => {
      setCoachMessages((prev) => [...prev, { role: 'ai', text: reply, meta }])
      setIsCoachTyping(false)
    }, 350)
  }

  const clearCoach = () => {
    setCoachMessages([{ role: 'ai', text: 'Chat cleared. Ask me about your spending, budget, or savings opportunities.', meta: 'Fresh start' }])
    setCoachInput('')
  }
"""
io.open(p,'w',encoding='utf-8',newline='').write(s[:start] + new + "\n" + s[end:])
print('ok')
