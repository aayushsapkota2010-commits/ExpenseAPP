export const DEMO_BANKS = [
  { id: 'hdfc_demo', name: 'HDFC Demo Bank' },
  { id: 'sbi_demo', name: 'SBI Demo Bank' },
  { id: 'icici_demo', name: 'ICICI Demo Bank' },
  { id: 'axis_demo', name: 'Axis Demo Bank' },
  { id: 'kotak_demo', name: 'Kotak Demo Bank' },
] as const;

export type DemoBankName = (typeof DEMO_BANKS)[number]['name'];
export type AccountType = 'savings' | 'current';
export type TxnType = 'CREDIT' | 'DEBIT';
export type ImportStatus = 'imported' | 'pending_review' | 'excluded' | 'failed';

export interface BankAccount {
  id: string;
  user_id: string;
  household_id: string | null;
  provider_name: string;
  bank_name: string;
  account_type: AccountType;
  display_name: string;
  account_number_masked: string;
  currency_code: string;
  opening_balance: number;
  current_balance: number;
  status: 'connected_demo' | 'disconnected';
  is_demo: boolean;
  last_synced_at: string | null;
  created_at: string;
}

export interface BankTransaction {
  id: string;
  user_id: string;
  bank_account_id: string;
  external_txn_id: string;
  description: string;
  merchant_name: string | null;
  amount: number;
  txn_type: TxnType;
  category_name: string | null;
  txn_date: string;
  status: 'posted' | 'pending' | 'failed';
  source: 'DEMO_BANK';
  created_at: string;
}

export interface BankTransactionImport {
  id: string;
  user_id: string;
  bank_transaction_id: string;
  expense_id: string | null;
  import_status: ImportStatus;
  error_message: string | null;
}

export interface CreateDemoAccountInput {
  userId: string;
  householdId?: string | null;
  bankName: string;
  accountType: AccountType;
  displayName: string;
  openingBalance: number;
  currencyCode?: string;
}

export interface CreateDemoTxnInput {
  userId: string;
  bankAccountId: string;
  description: string;
  merchantName?: string;
  amount: number;
  txnType: TxnType;
  categoryName: string;
  txnDate: string;
  externalTxnId?: string;
}

export interface FinancialSummary {
  totalMonthlyIncome: number;
  totalMonthlyExpenses: number;
  netMonthlySavings: number;
  currentBalance: number;
  dailyAverage: number;
  weeklySpending: number;
  highestCategory: { name: string; amount: number } | null;
  categoryTotals: { name: string; amount: number }[];
  monthlyTrend: { month: string; income: number; expenses: number; savings: number }[];
  unusualTransactions: Array<{ id: string; description: string; amount: number; date: string; reason: string }>;
  projectedMonthEndExpense: number;
  recurringCandidates: Array<{ name: string; amount: number; count: number }>;
  previousMonthExpenses: number;
  monthOverMonthChangePct: number | null;
}
