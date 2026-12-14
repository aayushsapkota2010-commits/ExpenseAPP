import type { BankAccount, BankTransaction, BankTransactionImport, CreateDemoAccountInput, CreateDemoTxnInput } from './types';

export interface BankDataProvider {
  readonly name: 'demo'; // future: 'account_aggregator'
  listAccounts(userId: string): Promise<BankAccount[]>;
  createDemoAccount(input: CreateDemoAccountInput): Promise<BankAccount>;
  deleteAccount(userId: string, accountId: string): Promise<void>;
  listTransactions(userId: string, accountId?: string): Promise<BankTransaction[]>;
  listImports(userId: string): Promise<BankTransactionImport[]>;
  createTransaction(input: CreateDemoTxnInput): Promise<BankTransaction>;
  updateTransaction(userId: string, txnId: string, patch: Partial<CreateDemoTxnInput>): Promise<BankTransaction>;
  deleteTransaction(userId: string, txnId: string): Promise<void>;
  resetAccountDemoData(userId: string, accountId: string): Promise<void>;
  generateDemoTransactions(userId: string, accountId: string, days: 30 | 90 | 180): Promise<number>;
}
