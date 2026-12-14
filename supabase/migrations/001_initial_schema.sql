-- Enable pg_cron extension for recurring expenses
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Households
CREATE TABLE IF NOT EXISTS households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Household members
CREATE TABLE IF NOT EXISTS household_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (household_id, user_id)
);

-- Categories
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT,
  color TEXT,
  is_default BOOLEAN DEFAULT false,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Tags
CREATE TABLE IF NOT EXISTS tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  amount_base NUMERIC(12, 2) NOT NULL,
  exchange_rate NUMERIC(10, 6) NOT NULL DEFAULT 1.0,
  description TEXT,
  expense_date DATE NOT NULL,
  receipt_url TEXT,
  is_recurring BOOLEAN DEFAULT false,
  recurring_rule_id UUID,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Expense tags junction
CREATE TABLE IF NOT EXISTS expense_tags (
  expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
  tag_id UUID REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (expense_id, tag_id)
);

-- Budgets
CREATE TABLE IF NOT EXISTS budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  alert_threshold NUMERIC(3, 2) DEFAULT 0.8,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (household_id, category_id, period_start)
);

-- Recurring rules
CREATE TABLE IF NOT EXISTS recurring_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  description TEXT,
  frequency TEXT NOT NULL,
  custom_cron TEXT,
  start_date DATE NOT NULL,
  end_date DATE,
  next_run_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  tags UUID[],
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Exchange rates
CREATE TABLE IF NOT EXISTS exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_currency CHAR(3) NOT NULL,
  target_currency CHAR(3) NOT NULL,
  rate NUMERIC(10, 6) NOT NULL,
  fetched_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (base_currency, target_currency, fetched_at)
);

-- Audit logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS (idempotent)
ALTER TABLE households ENABLE ROW LEVEL SECURITY;
ALTER TABLE household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Households policies
DROP POLICY IF EXISTS "Users can view their households" ON households;
CREATE POLICY "Users can view their households" ON households
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = households.id AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert households" ON households;
CREATE POLICY "Users can insert households" ON households
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Owners can update households" ON households;
CREATE POLICY "Owners can update households" ON households
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = households.id AND user_id = auth.uid() AND role = 'owner')
  );

-- Household members policies
DROP POLICY IF EXISTS "Users can view household members" ON household_members;
CREATE POLICY "Users can view household members" ON household_members
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert own membership" ON household_members;
CREATE POLICY "Users can insert own membership" ON household_members
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can manage own membership" ON household_members;
CREATE POLICY "Users can manage own membership" ON household_members
  FOR ALL USING (user_id = auth.uid());

-- Categories policies
DROP POLICY IF EXISTS "Users can view categories in their households" ON categories;
CREATE POLICY "Users can view categories in their households" ON categories
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = categories.household_id AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can manage categories in their households" ON categories;
CREATE POLICY "Users can manage categories in their households" ON categories
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = categories.household_id AND user_id = auth.uid())
  );

-- Tags policies
DROP POLICY IF EXISTS "Users can view tags in their households" ON tags;
CREATE POLICY "Users can view tags in their households" ON tags
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = tags.household_id AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can manage tags in their households" ON tags;
CREATE POLICY "Users can manage tags in their households" ON tags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = tags.household_id AND user_id = auth.uid())
  );

-- Expenses policies
DROP POLICY IF EXISTS "Users can view household expenses" ON expenses;
CREATE POLICY "Users can view household expenses" ON expenses
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = expenses.household_id AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert own expenses" ON expenses;
CREATE POLICY "Users can insert own expenses" ON expenses
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own expenses" ON expenses;
CREATE POLICY "Users can update own expenses" ON expenses
  FOR UPDATE USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can manage all household expenses" ON expenses;
CREATE POLICY "Admins can manage all household expenses" ON expenses
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = expenses.household_id AND user_id = auth.uid() AND role IN ('owner', 'admin'))
  );

-- Expense tags policies
DROP POLICY IF EXISTS "Users can manage expense tags for their expenses" ON expense_tags;
CREATE POLICY "Users can manage expense tags for their expenses" ON expense_tags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM expenses e JOIN household_members hm ON e.household_id = hm.household_id WHERE e.id = expense_tags.expense_id AND hm.user_id = auth.uid())
  );

-- Budgets policies
DROP POLICY IF EXISTS "Users can view budgets in their households" ON budgets;
CREATE POLICY "Users can view budgets in their households" ON budgets
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = budgets.household_id AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can manage budgets in their households" ON budgets;
CREATE POLICY "Users can manage budgets in their households" ON budgets
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = budgets.household_id AND user_id = auth.uid())
  );

-- Recurring rules policies
DROP POLICY IF EXISTS "Users can view recurring rules in their households" ON recurring_rules;
CREATE POLICY "Users can view recurring rules in their households" ON recurring_rules
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = recurring_rules.household_id AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can manage recurring rules in their households" ON recurring_rules;
CREATE POLICY "Users can manage recurring rules in their households" ON recurring_rules
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = recurring_rules.household_id AND user_id = auth.uid())
  );

-- Audit logs policies
DROP POLICY IF EXISTS "Users can view audit logs in their households" ON audit_logs;
CREATE POLICY "Users can view audit logs in their households" ON audit_logs
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = audit_logs.household_id AND user_id = auth.uid())
  );

-- Indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_expenses_household_date ON expenses(household_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);
CREATE INDEX IF NOT EXISTS idx_expenses_user ON expenses(user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_recurring ON expenses(recurring_rule_id);
CREATE INDEX IF NOT EXISTS idx_budgets_household_period ON budgets(household_id, period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_recurring_rules_next_run ON recurring_rules(next_run_date) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_audit_logs_household_created ON audit_logs(household_id, created_at DESC);

-- AI Insights - AI-generated spending insights
CREATE TABLE IF NOT EXISTS ai_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  insight_type TEXT NOT NULL, -- 'spending_pattern', 'budget_alert', 'unwanted_expense', 'savings_opportunity', 'category_trend'
  severity TEXT NOT NULL DEFAULT 'info', -- 'info', 'warning', 'critical'
  amount_impact NUMERIC(12, 2) DEFAULT 0,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  data JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Unwanted Expense Flags - AI-detected unnecessary expenses
CREATE TABLE IF NOT EXISTS unwanted_expense_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  confidence_score NUMERIC(3, 2) NOT NULL DEFAULT 0.0,
  suggested_action TEXT, -- 'cancel', 'reduce', 'replace', 'ignore'
  alternative_amount NUMERIC(12, 2), -- suggested cheaper alternative
  is_resolved BOOLEAN DEFAULT false,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Savings Recommendations - AI recommendations to save money
CREATE TABLE IF NOT EXISTS savings_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  recommendation_type TEXT NOT NULL, -- 'subscription_cancel', 'cheaper_alternative', 'bulk_buy', 'negotiate', 'budget_adjust'
  potential_savings NUMERIC(12, 2) NOT NULL DEFAULT 0,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  is_implemented BOOLEAN DEFAULT false,
  implemented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- AI Insights policies
ALTER TABLE ai_insights ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view AI insights in their households" ON ai_insights;
CREATE POLICY "Users can view AI insights in their households" ON ai_insights
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = ai_insights.household_id AND user_id = auth.uid())
  );
DROP POLICY IF EXISTS "Users can manage AI insights in their households" ON ai_insights;
CREATE POLICY "Users can manage AI insights in their households" ON ai_insights
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = ai_insights.household_id AND user_id = auth.uid())
  );

-- Unwanted Expense Flags policies
ALTER TABLE unwanted_expense_flags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view unwanted expense flags in their households" ON unwanted_expense_flags;
CREATE POLICY "Users can view unwanted expense flags in their households" ON unwanted_expense_flags
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = unwanted_expense_flags.household_id AND user_id = auth.uid())
  );
DROP POLICY IF EXISTS "Users can manage unwanted expense flags in their households" ON unwanted_expense_flags;
CREATE POLICY "Users can manage unwanted expense flags in their households" ON unwanted_expense_flags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = unwanted_expense_flags.household_id AND user_id = auth.uid())
  );

-- Savings Recommendations policies
ALTER TABLE savings_recommendations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view savings recommendations in their households" ON savings_recommendations;
CREATE POLICY "Users can view savings recommendations in their households" ON savings_recommendations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = savings_recommendations.household_id AND user_id = auth.uid())
  );
DROP POLICY IF EXISTS "Users can manage savings recommendations in their households" ON savings_recommendations;
CREATE POLICY "Users can manage savings recommendations in their households" ON savings_recommendations
  FOR ALL USING (
    EXISTS (SELECT 1 FROM household_members WHERE household_id = savings_recommendations.household_id AND user_id = auth.uid())
  );

-- AI Indexes
CREATE INDEX IF NOT EXISTS idx_ai_insights_household_created ON ai_insights(household_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_insights_unread ON ai_insights(household_id, is_read) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_unwanted_expense_flags_household ON unwanted_expense_flags(household_id, is_resolved);
CREATE INDEX IF NOT EXISTS idx_savings_recommendations_household ON savings_recommendations(household_id, is_implemented);