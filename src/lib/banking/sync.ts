import { supabase } from '../supabase/client';
import { isExpenseTxn, mapCategoryForTransaction } from './categorize';
import type { BankTransaction } from './types';

async function getHouseholdId(userId: string): Promise<string | null> {
  const { data } = await (supabase.from('household_members') as any).select('household_id').eq('user_id', userId).order('joined_at', { ascending: true }).limit(1).maybeSingle();
  return data?.household_id ? String(data.household_id) : null;
}

async function getHouseholdCurrency(householdId: string): Promise<string> {
  const { data } = await (supabase.from('households') as any).select('currency_code').eq('id', householdId).maybeSingle();
  return String(data?.currency_code || 'INR').toUpperCase();
}

async function ensureCategory(householdId: string, name: string): Promise<string | null> {
  const trimmed = name.trim() || 'Other';
  const { data: existing } = await supabase.from('categories').select('id,name').eq('household_id', householdId);
  const list = (existing as any[]) || [];
  const found = list.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (found) return found.id;

  const { data: created, error } = await (supabase.from('categories') as any)
    .insert({ household_id: householdId, name: trimmed, sort_order: list.length })
    .select('id')
    .single();
  if (!error && created?.id) return created.id as string;

  // race/duplicate fallback: re-read then fall back to Other/first
  const { data: again } = await supabase.from('categories').select('id,name').eq('household_id', householdId);
  const list2 = (again as any[]) || [];
  const found2 = list2.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (found2) return found2.id;
  const other = list2.find((c) => c.name.toLowerCase() === 'other');
  return other?.id ?? list2[0]?.id ?? null;
}

function cleanCategoryName(name: string | null | undefined) {
  const v = (name || '').trim();
  return v.length ? v : 'Other';
}

export async function syncBankTransactionToExpense(userId: string, txn: BankTransaction): Promise<{ status: 'imported'|'excluded'|'failed'|'pending_review'; expenseId?: string; error?: string }> {
  const categoryName = cleanCategoryName(
    txn.category_name || mapCategoryForTransaction({ description: txn.description, merchantName: txn.merchant_name, txnType: txn.txn_type })
  );

  // idempotency/update: if an expense already linked to this bank tx, update it to match latest txn
  const { data: existingExp } = await supabase.from('expenses').select('id').eq('bank_transaction_id', txn.id).maybeSingle();
  if ((existingExp as any)?.id) {
    if (!isExpenseTxn(txn.txn_type, categoryName)) {
      // became non-expense (e.g. credit) -> remove synced expense and mark excluded
      await (supabase.from('expenses') as any).delete().eq('id', (existingExp as any).id).eq('user_id', userId).eq('source', 'demo_bank');
      await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, expense_id: null, import_status: 'excluded', imported_at: new Date().toISOString(), error_message: null }, { onConflict: 'bank_transaction_id' });
      return { status: 'excluded' };
    }
    const householdId = await getHouseholdId(userId);
    const categoryId = householdId ? await ensureCategory(householdId, categoryName) : null;
    await (supabase.from('expenses') as any).update({
      category_id: categoryId ?? undefined,
      amount: Number(txn.amount),
      amount_base: Number(txn.amount),
      description: txn.description || txn.merchant_name || 'Bank transaction',
      expense_date: txn.txn_date,
      source: 'demo_bank',
    }).eq('id', (existingExp as any).id).eq('user_id', userId);
    await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, expense_id: (existingExp as any).id, import_status: 'imported', imported_at: new Date().toISOString(), error_message: null }, { onConflict: 'bank_transaction_id' });
    return { status: 'imported', expenseId: (existingExp as any).id };
  }

  if (!isExpenseTxn(txn.txn_type, categoryName)) {
    await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, import_status: 'excluded', imported_at: new Date().toISOString(), error_message: null }, { onConflict: 'bank_transaction_id' });
    return { status: 'excluded' };
  }

  const householdId = await getHouseholdId(userId);
  if (!householdId) {
    await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, import_status: 'pending_review', error_message: 'No household found. Create a household to sync expenses.' }, { onConflict: 'bank_transaction_id' });
    return { status: 'pending_review', error: 'No household found' };
  }

  const categoryId = await ensureCategory(householdId, categoryName);
  const currencyCode = await getHouseholdCurrency(householdId);

  const payload = {
    household_id: householdId,
    user_id: userId,
    category_id: categoryId,
    amount: Number(txn.amount),
    currency_code: currencyCode,
    amount_base: Number(txn.amount),
    exchange_rate: 1,
    description: txn.description || txn.merchant_name || 'Bank transaction',
    expense_date: txn.txn_date,
    is_recurring: false,
    source: 'demo_bank',
    bank_transaction_id: txn.id,
  };

  const { data: inserted, error } = await (supabase.from('expenses') as any).insert(payload).select('id').single();
  if (error) {
    // unique violation means already synced (race/idempotent)
    if (String(error.message).toLowerCase().includes('duplicate') || String(error.code) === '23505') {
      const { data: ex2 } = await supabase.from('expenses').select('id').eq('bank_transaction_id', txn.id).maybeSingle();
      await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, expense_id: (ex2 as any)?.id ?? null, import_status: 'imported', imported_at: new Date().toISOString(), error_message: null }, { onConflict: 'bank_transaction_id' });
      return { status: 'imported', expenseId: (ex2 as any)?.id };
    }
    await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, import_status: 'failed', error_message: error.message }, { onConflict: 'bank_transaction_id' });
    return { status: 'failed', error: error.message };
  }

  await (supabase.from('bank_transaction_imports') as any).upsert({ user_id: userId, bank_transaction_id: txn.id, expense_id: inserted.id, import_status: 'imported', imported_at: new Date().toISOString(), error_message: null }, { onConflict: 'bank_transaction_id' });
  return { status: 'imported', expenseId: inserted.id };
}

export async function syncAllPendingImports(userId: string) {
  const { data: imports } = await supabase.from('bank_transaction_imports').select('*, bank_transactions(*)').eq('user_id', userId).in('import_status', ['pending_review','failed']);
  const rows = (imports as any[]) || [];
  let imported = 0;
  for (const row of rows) {
    const txn = row.bank_transactions as BankTransaction | null;
    if (!txn) continue;
    const res = await syncBankTransactionToExpense(userId, txn);
    if (res.status === 'imported') imported++;
  }
  return { processed: rows.length, imported };
}
