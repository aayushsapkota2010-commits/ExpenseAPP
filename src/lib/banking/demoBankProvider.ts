import { supabase } from '../supabase/client';
import type { BankDataProvider } from './provider';
import type { BankAccount, BankTransaction, BankTransactionImport, CreateDemoAccountInput, CreateDemoTxnInput } from './types';
import { mapCategoryForTransaction } from './categorize';

function demoAccountNumber() {
  const n = Math.floor(10000 + Math.random() * 90000);
  return `DEMO-000${n}`;
}

function makeExternalId() {
  return `demo_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeAccount(row: any): BankAccount {
  const account = row || {};
  const id = String(account.id || '');
  const bankName = String(account.bank_name || 'Bank account');
  return {
    id,
    user_id: String(account.user_id || ''),
    household_id: account.household_id ? String(account.household_id) : null,
    provider_name: String(account.provider_name || 'DEMO'),
    bank_name: bankName,
    account_type: account.account_type === 'current' ? 'current' : 'savings',
    display_name: String(account.display_name || bankName),
    account_number_masked: String(account.account_number_masked || ''),
    currency_code: String(account.currency_code || 'INR'),
    opening_balance: Number(account.opening_balance) || 0,
    current_balance: Number(account.current_balance) || 0,
    status: account.status === 'disconnected' ? 'disconnected' : 'connected_demo',
    is_demo: account.is_demo !== false,
    last_synced_at: account.last_synced_at ? String(account.last_synced_at) : null,
    created_at: String(account.created_at || ''),
  };
}

function normalizeTransaction(row: any): BankTransaction {
  const txn = row || {};
  const id = String(txn.id || '');
  const status = txn.status === 'pending' || txn.status === 'failed' ? txn.status : 'posted';
  return {
    id,
    user_id: String(txn.user_id || ''),
    bank_account_id: String(txn.bank_account_id || ''),
    external_txn_id: String(txn.external_txn_id || id || ''),
    description: String(txn.description || 'Transaction'),
    merchant_name: txn.merchant_name ? String(txn.merchant_name) : null,
    amount: Number(txn.amount) || 0,
    txn_type: txn.txn_type === 'CREDIT' ? 'CREDIT' : 'DEBIT',
    category_name: txn.category_name ? String(txn.category_name) : 'Other',
    txn_date: String(txn.txn_date || new Date().toISOString().slice(0, 10)),
    status,
    source: 'DEMO_BANK',
    created_at: String(txn.created_at || ''),
  } as BankTransaction;
}

function normalizeImport(row: any): BankTransactionImport {
  const item = row || {};
  return {
    id: String(item.id || ''),
    user_id: String(item.user_id || ''),
    bank_transaction_id: String(item.bank_transaction_id || ''),
    expense_id: item.expense_id ? String(item.expense_id) : null,
    import_status: (['imported', 'excluded', 'failed'].includes(item.import_status) ? item.import_status : 'pending_review') as BankTransactionImport['import_status'],
    error_message: item.error_message ? String(item.error_message) : null,
  };
}

export class DemoBankProvider implements BankDataProvider {
  readonly name = 'demo' as const;

  async listAccounts(userId: string): Promise<BankAccount[]> {
    const { data, error } = await supabase.from('bank_accounts').select('*').eq('user_id', userId).eq('is_demo', true).order('created_at', { ascending: false });
    if (error) throw error;
    return ((data as any[]) || []).filter((row) => row?.id).map(normalizeAccount);
  }

  async createDemoAccount(input: CreateDemoAccountInput): Promise<BankAccount> {
    const accountNumber = demoAccountNumber();
    const payload = {
      user_id: input.userId,
      household_id: input.householdId ?? null,
      provider_name: 'DEMO',
      bank_name: input.bankName,
      account_type: input.accountType,
      display_name: input.displayName.trim(),
      account_number_masked: accountNumber,
      currency_code: input.currencyCode ?? 'INR',
      opening_balance: input.openingBalance,
      current_balance: input.openingBalance,
      status: 'connected_demo' as const,
      is_demo: true,
      last_synced_at: new Date().toISOString(),
    };
    const { data, error } = await (supabase.from('bank_accounts') as any).insert(payload).select('*').single();
    if (error) throw error;
    return normalizeAccount(data);
  }

  async deleteAccount(userId: string, accountId: string): Promise<void> {
    // remove synced demo expenses for this account's txns, then cascade delete txns/account
    const { data: txns } = await supabase.from('bank_transactions').select('id').eq('user_id', userId).eq('bank_account_id', accountId);
    const ids = ((txns as any[]) || []).map(t => t.id);
    if (ids.length) {
      await (supabase.from('expenses') as any).delete().in('bank_transaction_id', ids).eq('user_id', userId).eq('source', 'demo_bank');
    }
    const { error } = await supabase.from('bank_accounts').delete().eq('id', accountId).eq('user_id', userId);
    if (error) throw error;
  }

  async listTransactions(userId: string, accountId?: string): Promise<BankTransaction[]> {
    let q = supabase.from('bank_transactions').select('*').eq('user_id', userId).order('txn_date', { ascending: false }).order('created_at', { ascending: false }).limit(500);
    if (accountId) q = q.eq('bank_account_id', accountId);
    const { data, error } = await q;
    if (error) throw error;
    return ((data as any[]) || []).filter((row) => row?.id).map(normalizeTransaction);
  }

  async listImports(userId: string): Promise<BankTransactionImport[]> {
    const { data, error } = await supabase.from('bank_transaction_imports').select('*').eq('user_id', userId);
    if (error) throw error;
    return ((data as any[]) || []).filter((row) => row?.id).map(normalizeImport);
  }

  async createTransaction(input: CreateDemoTxnInput): Promise<BankTransaction> {
    const externalTxnId = input.externalTxnId || makeExternalId();
    const { data, error } = await (supabase.rpc as any)('apply_demo_bank_transaction', {
      p_user_id: input.userId,
      p_bank_account_id: input.bankAccountId,
      p_external_txn_id: externalTxnId,
      p_description: input.description,
      p_amount: input.amount,
      p_txn_type: input.txnType,
      p_category_name: input.categoryName,
      p_txn_date: input.txnDate,
      p_merchant_name: input.merchantName ?? null,
    });
    if (error) throw error;
    return normalizeTransaction(data);
  }

  async updateTransaction(userId: string, txnId: string, patch: Partial<CreateDemoTxnInput>): Promise<BankTransaction> {
    // fetch current for missing fields
    const { data: cur, error: cErr } = await supabase.from('bank_transactions').select('*').eq('id', txnId).eq('user_id', userId).single();
    if (cErr) throw cErr;
    const t: any = cur;
    const { data, error } = await (supabase.rpc as any)('update_demo_bank_transaction', {
      p_user_id: userId,
      p_transaction_id: txnId,
      p_description: patch.description ?? t.description,
      p_amount: patch.amount ?? Number(t.amount),
      p_txn_type: patch.txnType ?? t.txn_type,
      p_category_name: patch.categoryName ?? t.category_name ?? 'Other',
      p_txn_date: patch.txnDate ?? t.txn_date,
      p_merchant_name: patch.merchantName ?? t.merchant_name,
    });
    if (error) throw error;
    return normalizeTransaction(data);
  }

  async deleteTransaction(userId: string, txnId: string): Promise<void> {
    // remove synced expense first (safe even if FK nulls it)
    await (supabase.from('expenses') as any).delete().eq('bank_transaction_id', txnId).eq('user_id', userId).eq('source', 'demo_bank');
    const { error } = await (supabase.rpc as any)('delete_demo_bank_transaction', { p_user_id: userId, p_transaction_id: txnId });
    if (error) throw error;
  }

  async resetAccountDemoData(userId: string, accountId: string): Promise<void> {
    const { error } = await (supabase.rpc as any)('reset_demo_bank_account', { p_user_id: userId, p_bank_account_id: accountId });
    if (error) throw error;
  }

  async generateDemoTransactions(userId: string, accountId: string, days: 30 | 90 | 180): Promise<number> {
    const templates: Array<Omit<CreateDemoTxnInput, 'userId' | 'bankAccountId' | 'txnDate' | 'externalTxnId'>> = [
      { description: 'Salary Credit', merchantName: 'Employer Pvt Ltd', amount: 45000, txnType: 'CREDIT', categoryName: 'Income' },
      { description: 'Freelance Income', merchantName: 'Client Payment', amount: 5000, txnType: 'CREDIT', categoryName: 'Income' },
      { description: 'Rent Payment', merchantName: 'Landlord', amount: 10000, txnType: 'DEBIT', categoryName: 'Bills & Utilities' },
      { description: 'Grocery Purchase', merchantName: 'SuperMart', amount: 1500, txnType: 'DEBIT', categoryName: 'Food & Dining' },
      { description: 'Food Delivery', merchantName: 'Swiggy', amount: 450, txnType: 'DEBIT', categoryName: 'Food & Dining' },
      { description: 'Shopping Order', merchantName: 'Amazon', amount: 2200, txnType: 'DEBIT', categoryName: 'Shopping' },
      { description: 'Electricity Bill', merchantName: 'Power Board', amount: 1500, txnType: 'DEBIT', categoryName: 'Bills & Utilities' },
      { description: 'Mobile Recharge', merchantName: 'Jio', amount: 299, txnType: 'DEBIT', categoryName: 'Bills & Utilities' },
      { description: 'Metro Card Recharge', merchantName: 'Metro', amount: 300, txnType: 'DEBIT', categoryName: 'Transportation' },
      { description: 'Entertainment Subscription', merchantName: 'Netflix', amount: 649, txnType: 'DEBIT', categoryName: 'Entertainment' },
      { description: 'ATM Withdrawal', merchantName: 'ATM', amount: 2000, txnType: 'DEBIT', categoryName: 'Other' },
      { description: 'Bank Transfer', merchantName: 'UPI Transfer', amount: 1200, txnType: 'DEBIT', categoryName: 'Other' },
    ];

    // Build deterministic-ish monthly pattern anchored to "today"
    const now = new Date();
    const toCreate: CreateDemoTxnInput[] = [];
    const months = Math.max(1, Math.ceil(days / 30));
    for (let m = 0; m < months; m++) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const y = monthDate.getFullYear();
      const mo = monthDate.getMonth();
      const mk = (day: number) => new Date(y, mo, Math.min(day, 28)).toISOString().slice(0, 10);
      // income monthly
      toCreate.push({ userId, bankAccountId: accountId, ...templates[0], txnDate: mk(1), externalTxnId: `demo_${accountId}_${y}${mo+1}_salary` });
      toCreate.push({ userId, bankAccountId: accountId, ...templates[1], txnDate: mk(15), externalTxnId: `demo_${accountId}_${y}${mo+1}_freelance` });
      // fixed monthly
      toCreate.push({ userId, bankAccountId: accountId, ...templates[2], txnDate: mk(2), externalTxnId: `demo_${accountId}_${y}${mo+1}_rent` });
      toCreate.push({ userId, bankAccountId: accountId, ...templates[6], txnDate: mk(10), externalTxnId: `demo_${accountId}_${y}${mo+1}_electric` });
      toCreate.push({ userId, bankAccountId: accountId, ...templates[7], txnDate: mk(12), externalTxnId: `demo_${accountId}_${y}${mo+1}_recharge` });
      toCreate.push({ userId, bankAccountId: accountId, ...templates[9], txnDate: mk(8), externalTxnId: `demo_${accountId}_${y}${mo+1}_netflix` });
      // weekly-ish variable
      for (let w = 0; w < 4; w++) {
        const day = 3 + w * 7;
        toCreate.push({ userId, bankAccountId: accountId, ...templates[3], amount: 1200 + w*150, txnDate: mk(day), externalTxnId: `demo_${accountId}_${y}${mo+1}_grocery_${w}` });
        toCreate.push({ userId, bankAccountId: accountId, ...templates[4], amount: 350 + w*60, txnDate: mk(day+1), externalTxnId: `demo_${accountId}_${y}${mo+1}_food_${w}` });
        toCreate.push({ userId, bankAccountId: accountId, ...templates[8], amount: 250 + w*40, txnDate: mk(day+2), externalTxnId: `demo_${accountId}_${y}${mo+1}_metro_${w}` });
      }
      // a couple of extras
      toCreate.push({ userId, bankAccountId: accountId, ...templates[5], txnDate: mk(18), externalTxnId: `demo_${accountId}_${y}${mo+1}_shop` });
      toCreate.push({ userId, bankAccountId: accountId, ...templates[10], txnDate: mk(20), externalTxnId: `demo_${accountId}_${y}${mo+1}_atm` });
      toCreate.push({ userId, bankAccountId: accountId, ...templates[11], txnDate: mk(22), externalTxnId: `demo_${accountId}_${y}${mo+1}_transfer` });
    }

    // keep only within requested range and avoid future-dated noise
    const minDate = new Date(now); minDate.setDate(minDate.getDate() - days);
    const minStr = minDate.toISOString().slice(0,10);
    const todayStr = now.toISOString().slice(0,10);
    const filtered = toCreate.filter(t => t.txnDate >= minStr && t.txnDate <= todayStr);

    // Insert in chronological order so balance never goes negative given income first
    filtered.sort((a,b)=>a.txnDate.localeCompare(b.txnDate) || (a.txnType==='CREDIT'? -1:1));

    let created = 0;
    for (const t of filtered) {
      try {
        await this.createTransaction(t);
        created++;
      } catch (e: any) {
        // ignore duplicates (idempotency) but surface other errors
        const msg = String(e?.message || '').toLowerCase();
        if (msg.includes('duplicate') || msg.includes('unique')) continue;
        // if insufficient balance due to ordering, skip that debit safely
        if (msg.includes('insufficient')) continue;
        throw e;
      }
    }
    return created;
  }
}

export const demoBankProvider = new DemoBankProvider();
