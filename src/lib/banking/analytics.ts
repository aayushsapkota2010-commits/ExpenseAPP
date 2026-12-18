import type { BankTransaction, FinancialSummary } from './types';

type TxnLike = Pick<BankTransaction, 'id' | 'description' | 'amount' | 'txn_type' | 'category_name' | 'txn_date' | 'merchant_name'> & { status?: string };

function round2(n: number) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function monthKey(d: string) { return String(d || '').slice(0, 7); }

export function computeFinancialSummary(transactions: TxnLike[], currentBalance: number, now = new Date()): FinancialSummary {
  const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;

  const inMonth = transactions.filter((t) => monthKey(t.txn_date) === curKey && t.status !== 'failed');
  const prevMonth = transactions.filter((t) => monthKey(t.txn_date) === prevKey);

  const totalMonthlyIncome = round2(inMonth.filter(t => t.txn_type === 'CREDIT').reduce((s, t) => s + Number(t.amount), 0));
  const totalMonthlyExpenses = round2(inMonth.filter(t => t.txn_type === 'DEBIT').reduce((s, t) => s + Number(t.amount), 0));
  const previousMonthExpenses = round2(prevMonth.filter(t => t.txn_type === 'DEBIT').reduce((s, t) => s + Number(t.amount), 0));

  const catMap = new Map<string, number>();
  for (const t of inMonth.filter(t => t.txn_type === 'DEBIT')) {
    const name = t.category_name || 'Other';
    catMap.set(name, round2((catMap.get(name) || 0) + Number(t.amount)));
  }
  const categoryTotals = Array.from(catMap.entries()).map(([name, amount]) => ({ name, amount })).sort((a,b)=>b.amount-a.amount);
  const highestCategory = categoryTotals[0] || null;

  const dayOfMonth = Math.max(1, now.getDate());
  const dailyAverage = round2(totalMonthlyExpenses / dayOfMonth);
  const weekAgo = new Date(now); weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().slice(0,10);
  const weeklySpending = round2(transactions.filter(t => t.txn_type==='DEBIT' && t.txn_date >= weekAgoStr).reduce((s,t)=>s+Number(t.amount),0));

  // monthly trend last 6 months
  const monthlyTrend: FinancialSummary['monthlyTrend'] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short' });
    const mtx = transactions.filter(t => monthKey(t.txn_date) === key);
    const income = round2(mtx.filter(t=>t.txn_type==='CREDIT').reduce((s,t)=>s+Number(t.amount),0));
    const expenses = round2(mtx.filter(t=>t.txn_type==='DEBIT').reduce((s,t)=>s+Number(t.amount),0));
    monthlyTrend.push({ month: label, income, expenses, savings: round2(income - expenses) });
  }

  // unusual transactions: >2.5x category avg or > 2x overall avg debit
  const debits = inMonth.filter(t=>t.txn_type==='DEBIT');
  const overallAvg = debits.length ? debits.reduce((s,t)=>s+Number(t.amount),0)/debits.length : 0;
  const unusualTransactions = debits.filter(t => {
    const catAvg = (() => { const c = debits.filter(x => (x.category_name||'Other') === (t.category_name||'Other')); return c.length ? c.reduce((s,x)=>s+Number(x.amount),0)/c.length : overallAvg; })();
    return Number(t.amount) > Math.max(5000, catAvg * 2.5, overallAvg * 2);
  }).slice(0,5).map(t => ({ id: t.id, description: t.description, amount: Number(t.amount), date: t.txn_date, reason: `Amount is unusually high vs your typical ${(t.category_name||'Other').toLowerCase()} spend.` }));

  // recurring candidates: same merchant/description+amount appearing >=2 times
  const recMap = new Map<string, { name: string; amount: number; count: number }>();
  for (const t of transactions.filter(t=>t.txn_type==='DEBIT')) {
    const name = String(t.merchant_name || t.description || 'Transaction').trim().toLowerCase();
    const key = `${name}|${Number(t.amount).toFixed(0)}`;
    const prevEntry = recMap.get(key);
    if (prevEntry) prevEntry.count += 1;
    else recMap.set(key, { name: t.merchant_name || t.description, amount: Number(t.amount), count: 1 });
  }
  const recurringCandidates = Array.from(recMap.values()).filter(v=>v.count>=2).sort((a,b)=>b.count-a.count||b.amount-a.amount).slice(0,5);

  const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  const projectedMonthEndExpense = round2(dailyAverage * daysInMonth);
  const monthOverMonthChangePct = previousMonthExpenses > 0 ? round2(((totalMonthlyExpenses - previousMonthExpenses) / previousMonthExpenses) * 100) : null;

  return {
    totalMonthlyIncome, totalMonthlyExpenses, netMonthlySavings: round2(totalMonthlyIncome - totalMonthlyExpenses),
    currentBalance: round2(currentBalance), dailyAverage, weeklySpending, highestCategory, categoryTotals,
    monthlyTrend, unusualTransactions, projectedMonthEndExpense, recurringCandidates, previousMonthExpenses, monthOverMonthChangePct,
  };
}

export function formatINR(amount: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
}
