import io
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
old = """  useEffect(() => { coachEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [coachMessages, isCoachTyping])

  const currency = useMemo(() => detectCurrency(liveExpenses), [liveExpenses])"""
new = r"""  useEffect(() => { coachEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [coachMessages, isCoachTyping])

  const { data: liveExpenses = [] } = useQuery<ExpenseRow[]>({
    queryKey: ['ai', 'expenses', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data } = await supabase
        .from('expenses')
        .select('id, amount, currency_code, description, expense_date, category_id, categories(name)')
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

  const { data: unwantedFlags = [], isLoading: unwantedLoading } = useQuery<UnwantedExpenseFlag[]>({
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

  const { data: savingsRecs = [], isLoading: savingsLoading } = useQuery<SavingsRecommendation[]>({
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

  const currency = useMemo(() => detectCurrency(liveExpenses), [liveExpenses])"""
if old not in s:
    print('NOTFOUND')
else:
    io.open(p,'w',encoding='utf-8',newline='').write(s.replace(old,new,1)); print('ok')
