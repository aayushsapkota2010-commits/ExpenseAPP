-- 005_demo_banking.sql
-- Demo-only banking integration. No real bank connectivity/credentials.

CREATE TABLE IF NOT EXISTS bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  household_id UUID REFERENCES households(id) ON DELETE SET NULL,
  provider_name TEXT NOT NULL DEFAULT 'DEMO',
  bank_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('savings', 'current')),
  display_name TEXT NOT NULL,
  account_number_masked TEXT NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'connected_demo' CHECK (status IN ('connected_demo', 'disconnected')),
  is_demo BOOLEAN NOT NULL DEFAULT true,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, account_number_masked)
);

CREATE TABLE IF NOT EXISTS bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  external_txn_id TEXT NOT NULL,
  description TEXT NOT NULL,
  merchant_name TEXT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  txn_type TEXT NOT NULL CHECK (txn_type IN ('CREDIT', 'DEBIT')),
  category_name TEXT,
  txn_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'pending', 'failed')),
  source TEXT NOT NULL DEFAULT 'DEMO_BANK',
  raw_payload JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (bank_account_id, external_txn_id)
);

CREATE TABLE IF NOT EXISTS bank_transaction_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bank_transaction_id UUID NOT NULL REFERENCES bank_transactions(id) ON DELETE CASCADE,
  expense_id UUID REFERENCES expenses(id) ON DELETE SET NULL,
  import_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (import_status IN ('imported', 'pending_review', 'excluded', 'failed')),
  error_message TEXT,
  imported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (bank_transaction_id)
);

CREATE TABLE IF NOT EXISTS transaction_category_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  merchant_pattern TEXT NOT NULL,
  category_name TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'exact')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, merchant_pattern, match_type)
);

CREATE TABLE IF NOT EXISTS financial_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  household_id UUID REFERENCES households(id) ON DELETE SET NULL,
  month_key CHAR(7) NOT NULL,
  insights_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, month_key)
);

-- Link expenses to originating demo bank transaction (idempotent sync)
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bank_transaction_id UUID REFERENCES bank_transactions(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_bank_transaction ON expenses(bank_transaction_id) WHERE bank_transaction_id IS NOT NULL;

ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_transaction_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_category_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own bank accounts" ON bank_accounts;
CREATE POLICY "Users manage own bank accounts" ON bank_accounts FOR ALL
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own bank transactions" ON bank_transactions;
CREATE POLICY "Users manage own bank transactions" ON bank_transactions FOR ALL
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own bank transaction imports" ON bank_transaction_imports;
CREATE POLICY "Users manage own bank transaction imports" ON bank_transaction_imports FOR ALL
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own category mappings" ON transaction_category_mappings;
CREATE POLICY "Users manage own category mappings" ON transaction_category_mappings FOR ALL
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own financial insights" ON financial_insights;
CREATE POLICY "Users manage own financial insights" ON financial_insights FOR ALL
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_bank_accounts_user ON bank_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_bank_txn_account_date ON bank_transactions(bank_account_id, txn_date DESC);
CREATE INDEX IF NOT EXISTS idx_bank_txn_user_date ON bank_transactions(user_id, txn_date DESC);
CREATE INDEX IF NOT EXISTS idx_bank_imports_status ON bank_transaction_imports(user_id, import_status);

-- Atomic balance application to prevent drift/races.
CREATE OR REPLACE FUNCTION public.apply_demo_bank_transaction(
  p_user_id UUID,
  p_bank_account_id UUID,
  p_external_txn_id TEXT,
  p_description TEXT,
  p_amount NUMERIC,
  p_txn_type TEXT,
  p_category_name TEXT,
  p_txn_date DATE,
  p_merchant_name TEXT DEFAULT NULL
) RETURNS public.bank_transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account public.bank_accounts;
  v_txn public.bank_transactions;
  v_delta NUMERIC(12,2);
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT * INTO v_account FROM public.bank_accounts
    WHERE id = p_bank_account_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF p_txn_type NOT IN ('CREDIT','DEBIT') THEN RAISE EXCEPTION 'Invalid transaction type'; END IF;

  v_delta := CASE WHEN p_txn_type = 'CREDIT' THEN p_amount ELSE -p_amount END;
  IF v_account.current_balance + v_delta < 0 THEN
    RAISE EXCEPTION 'Insufficient demo balance';
  END IF;

  INSERT INTO public.bank_transactions (
    user_id, bank_account_id, external_txn_id, description, merchant_name,
    amount, txn_type, category_name, txn_date, status, source
  ) VALUES (
    p_user_id, p_bank_account_id, p_external_txn_id, p_description, p_merchant_name,
    p_amount, p_txn_type, p_category_name, p_txn_date, 'posted', 'DEMO_BANK'
  ) RETURNING * INTO v_txn;

  UPDATE public.bank_accounts
    SET current_balance = current_balance + v_delta,
        last_synced_at = now(),
        updated_at = now()
    WHERE id = p_bank_account_id;

  INSERT INTO public.bank_transaction_imports (user_id, bank_transaction_id, import_status)
  VALUES (p_user_id, v_txn.id, 'pending_review')
  ON CONFLICT (bank_transaction_id) DO NOTHING;

  RETURN v_txn;
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_demo_bank_transaction(UUID, UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT, DATE, TEXT) TO authenticated;-- Edit/delete/reset/generate helpers (atomic)

CREATE OR REPLACE FUNCTION public.update_demo_bank_transaction(
  p_user_id UUID,
  p_transaction_id UUID,
  p_description TEXT,
  p_amount NUMERIC,
  p_txn_type TEXT,
  p_category_name TEXT,
  p_txn_date DATE,
  p_merchant_name TEXT DEFAULT NULL
) RETURNS public.bank_transactions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old public.bank_transactions;
  v_account public.bank_accounts;
  v_new_balance NUMERIC(12,2);
  v_old_delta NUMERIC(12,2);
  v_new_delta NUMERIC(12,2);
  v_updated public.bank_transactions;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO v_old FROM public.bank_transactions WHERE id = p_transaction_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  SELECT * INTO v_account FROM public.bank_accounts WHERE id = v_old.bank_account_id AND user_id = p_user_id FOR UPDATE;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF p_txn_type NOT IN ('CREDIT','DEBIT') THEN RAISE EXCEPTION 'Invalid transaction type'; END IF;
  v_old_delta := CASE WHEN v_old.txn_type = 'CREDIT' THEN v_old.amount ELSE -v_old.amount END;
  v_new_delta := CASE WHEN p_txn_type = 'CREDIT' THEN p_amount ELSE -p_amount END;
  v_new_balance := v_account.current_balance - v_old_delta + v_new_delta;
  IF v_new_balance < 0 THEN RAISE EXCEPTION 'Insufficient demo balance'; END IF;

  UPDATE public.bank_transactions SET
    description = p_description,
    amount = p_amount,
    txn_type = p_txn_type,
    category_name = p_category_name,
    txn_date = p_txn_date,
    merchant_name = p_merchant_name,
    updated_at = now()
  WHERE id = p_transaction_id
  RETURNING * INTO v_updated;

  UPDATE public.bank_accounts SET current_balance = v_new_balance, last_synced_at = now(), updated_at = now()
  WHERE id = v_account.id;

  -- mark import for re-sync review
  UPDATE public.bank_transaction_imports SET import_status = 'pending_review', error_message = NULL, updated_at = now()
  WHERE bank_transaction_id = p_transaction_id;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_demo_bank_transaction(
  p_user_id UUID,
  p_transaction_id UUID 
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old public.bank_transactions;
  v_account public.bank_accounts;
  v_delta NUMERIC(12,2);
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO v_old FROM public.bank_transactions WHERE id = p_transaction_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  SELECT * INTO v_account FROM public.bank_accounts WHERE id = v_old.bank_account_id AND user_id = p_user_id FOR UPDATE;
  v_delta := CASE WHEN v_old.txn_type = 'CREDIT' THEN v_old.amount ELSE -v_old.amount END;
  UPDATE public.bank_accounts SET current_balance = current_balance - v_delta, updated_at = now() WHERE id = v_account.id;
  -- linked expense will be set null by FK; also remove import row explicitly
  DELETE FROM public.bank_transaction_imports WHERE bank_transaction_id = p_transaction_id AND user_id = p_user_id;
  DELETE FROM public.bank_transactions WHERE id = p_transaction_id AND user_id = p_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_demo_bank_account(
  p_user_id UUID,
  p_bank_account_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_account public.bank_accounts;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO v_account FROM public.bank_accounts WHERE id = p_bank_account_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
  -- remove synced demo-bank expenses only
  DELETE FROM public.expenses WHERE bank_transaction_id IN (
    SELECT id FROM public.bank_transactions WHERE bank_account_id = p_bank_account_id AND user_id = p_user_id
  ) AND user_id = p_user_id AND source = 'demo_bank';
  DELETE FROM public.bank_transactions WHERE bank_account_id = p_bank_account_id AND user_id = p_user_id;
  UPDATE public.bank_accounts SET current_balance = opening_balance, last_synced_at = now(), updated_at = now() WHERE id = p_bank_account_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_demo_bank_transaction(UUID,UUID,TEXT,NUMERIC,TEXT,TEXT,DATE,TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_demo_bank_transaction(UUID,UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_demo_bank_account(UUID,UUID) TO authenticated;
