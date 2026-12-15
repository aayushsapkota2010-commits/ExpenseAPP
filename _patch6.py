import io
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
old = """  ].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i)

  const markInsightRead = useMutation({"""
new = """  ].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i)

  const displayInsights = computedInsights
  const displayFlags = computedFlags
  const displayRecs = computedRecs
  const totalPotentialSavings = displayRecs.reduce((sum, r) => sum + Number(r.potential_savings || 0), 0)
  const unresolvedFlags = displayFlags.length
  const savedInsightCount = insights.length

  const markInsightRead = useMutation({"""
if old not in s:
    print('NOTFOUND')
else:
    io.open(p,'w',encoding='utf-8',newline='').write(s.replace(old,new,1)); print('ok')
