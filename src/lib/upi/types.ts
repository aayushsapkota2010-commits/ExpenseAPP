export type UpiSourceApp = 'google_pay' | 'paytm' | 'phonepe' | 'bhim' | 'other';

export interface UpiTransactionImport {
  sourceApp: UpiSourceApp;
  upiTxnId?: string;
  amount: number;
  txnType: 'DEBIT' | 'CREDIT';
  txnDate: string; // YYYY-MM-DD
  payeeOrPayer?: string;
  note?: string;
  rawText?: string;
}

export interface UpiImportResult {
  inserted: number;
  duplicates: number;
  failed: number;
  errors: string[];
}
