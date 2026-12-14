export interface CategoryRule {
  pattern: string;
  category: string;
}

const DEFAULT_RULES: CategoryRule[] = [
  { pattern: 'salary', category: 'Income' },
  { pattern: 'freelance', category: 'Income' },
  { pattern: 'interest credit', category: 'Income' },
  { pattern: 'refund', category: 'Income' },
  { pattern: 'grocery', category: 'Food & Dining' },
  { pattern: 'supermarket', category: 'Food & Dining' },
  { pattern: 'swiggy', category: 'Food & Dining' },
  { pattern: 'zomato', category: 'Food & Dining' },
  { pattern: 'restaurant', category: 'Food & Dining' },
  { pattern: 'food', category: 'Food & Dining' },
  { pattern: 'rent', category: 'Bills & Utilities' },
  { pattern: 'electric', category: 'Bills & Utilities' },
  { pattern: 'electricity', category: 'Bills & Utilities' },
  { pattern: 'mobile recharge', category: 'Bills & Utilities' },
  { pattern: 'recharge', category: 'Bills & Utilities' },
  { pattern: 'broadband', category: 'Bills & Utilities' },
  { pattern: 'water bill', category: 'Bills & Utilities' },
  { pattern: 'uber', category: 'Transportation' },
  { pattern: 'ola', category: 'Transportation' },
  { pattern: 'metro', category: 'Transportation' },
  { pattern: 'fuel', category: 'Transportation' },
  { pattern: 'petrol', category: 'Transportation' },
  { pattern: 'transport', category: 'Transportation' },
  { pattern: 'amazon', category: 'Shopping' },
  { pattern: 'flipkart', category: 'Shopping' },
  { pattern: 'shopping', category: 'Shopping' },
  { pattern: 'myntra', category: 'Shopping' },
  { pattern: 'netflix', category: 'Entertainment' },
  { pattern: 'spotify', category: 'Entertainment' },
  { pattern: 'movie', category: 'Entertainment' },
  { pattern: 'entertainment', category: 'Entertainment' },
  { pattern: 'subscription', category: 'Entertainment' },
  { pattern: 'atm withdrawal', category: 'Other' },
  { pattern: 'bank transfer', category: 'Other' },
  { pattern: 'transfer', category: 'Other' },
];

export function mapCategoryForTransaction(input: {
  description: string;
  merchantName?: string | null;
  txnType: 'CREDIT' | 'DEBIT';
  userMappings?: CategoryRule[];
}): string {
  const hay = `${input.merchantName || ''} ${input.description}`.toLowerCase();
  for (const rule of input.userMappings || []) {
    if (hay.includes(rule.pattern.toLowerCase())) return rule.category;
  }
  for (const rule of DEFAULT_RULES) {
    if (hay.includes(rule.pattern)) return rule.category;
  }
  return input.txnType === 'CREDIT' ? 'Income' : 'Other';
}

export function isExpenseTxn(txnType: 'CREDIT' | 'DEBIT', categoryName?: string | null) {
  if (txnType === 'CREDIT') return false;
  // debits are expenses unless explicitly categorized as income-like (rare)
  if ((categoryName || '').toLowerCase() === 'income') return false;
  return true;
}
