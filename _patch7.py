import io
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
needle = "  const clearCoach = () => {\n    setCoachMessages([{ role: 'ai', text: 'Chat cleared. Ask me about your spending, budget, or savings opportunities.', meta: 'Fresh start' }])\n    setCoachInput('')\n  }"
ins = needle + """

  const displayInsights = computedInsights
  const displayFlags = computedFlags
  const displayRecs = computedRecs
  const totalPotentialSavings = displayRecs.reduce((sum, r) => sum + Number(r.potential_savings || 0), 0)
  const unresolvedFlags = displayFlags.length
  const savedInsightCount = insights.length"""
if needle not in s:
    print('NOTFOUND')
else:
    io.open(p,'w',encoding='utf-8',newline='').write(s.replace(needle, ins, 1))
    print('ok')
