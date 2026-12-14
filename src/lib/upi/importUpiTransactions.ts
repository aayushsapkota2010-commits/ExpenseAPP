import { demoBankProvider } from '../banking/demoBankProvider';
import { syncBankTransactionToExpense } from '../banking/sync';
import { supabase } from '../supabase/client';
import type { BankAccount } from '../banking/types';
import { mapCategoryForTransaction } from '../banking/categorize';
import type { UpiImportResult, UpiTransactionImport } from './types';

const APP_LABEL: Record<string, string> = {
  google_pay: 'Google Pay',
  paytm: 'Paytm',
  phonepe: 'PhonePe',
  bhim: 'BHIM',
  other: 'UPI App',
};

function externalId(t: UpiTransactionImport) {
  if (t.upiTxnId) return `upi_${t.upiTxnId}`;
  const base = [t.txnDate, t.txnType, t.amount, t.payeeOrPayer || '', t.note || '', t.sourceApp].join('|');
  let hash = 0;
  for (let i = 0; i < base.length; i++) hash = (hash * 31 + base.charCodeAt(i)) | 0;
  return `upi_${Math.abs(hash)}_${t.amount}`;
}

export async function ensureUpiImportAccount(userId: string, householdId: string | null | undefined): Promise<BankAccount> {
  const accounts = await demoBankProvider.listAccounts(userId);
  const existing = accounts.find((a) => a.bank_name === 'UPI Imports' && a.display_name === 'UPI App Imports');
  if (existing) {
    // Ensure tracker never blocks debit imports due to demo balance guard.
    if (Number(existing.current_balance) < 1000000) {
      await (supabase.from('bank_accounts') as any).update({ current_balance: 10000000, opening_balance: 0 }).eq('id', existing.id).eq('user_id', userId);
      return { ...existing, current_balance: 10000000, opening_balance: 0 };
    }
    return existing;
  }
  // Tracking container for imported UPI history (not a real bank balance). Hidden in UI.
  return demoBankProvider.createDemoAccount({
    userId,
    householdId: householdId ?? null,
    bankName: 'UPI Imports',
    accountType: 'current',
    displayName: 'UPI App Imports',
    openingBalance: 10000000,
    currencyCode: 'INR',
  });
}

export async function importUpiTransactions(params: {
  userId: string;
  householdId?: string | null;
  accountId: string;
  items: UpiTransactionImport[];
}): Promise<UpiImportResult> {
  const result: UpiImportResult = { inserted: 0, duplicates: 0, failed: 0, errors: [] };
  for (const item of params.items) {
    const descriptionBase = item.note?.trim() || (item.txnType === 'DEBIT' ? `UPI payment${item.payeeOrPayer ? ` to ${item.payeeOrPayer}` : ''}` : `UPI credit${item.payeeOrPayer ? ` from ${item.payeeOrPayer}` : ''}`);
    const description = `[${APP_LABEL[item.sourceApp] || 'UPI'}] ${descriptionBase}`;
    const categoryName = mapCategoryForTransaction({ description: descriptionBase, merchantName: item.payeeOrPayer, txnType: item.txnType });
    try {
      const txn = await demoBankProvider.createTransaction({
        userId: params.userId,
        bankAccountId: params.accountId,
        description,
        merchantName: item.payeeOrPayer,
        amount: item.amount,
        txnType: item.txnType,
        categoryName,
        txnDate: item.txnDate,
        externalTxnId: externalId(item),
      });
      await syncBankTransactionToExpense(params.userId, txn);
      result.inserted++;
    } catch (e: any) {
      const msg = String(e?.message || e);
      if (msg.toLowerCase().includes('duplicate') || msg.includes('23505')) {
        result.duplicates++;
      } else {
        result.failed++;
        result.errors.push(msg);
      }
    }
  }
  return result;
}
