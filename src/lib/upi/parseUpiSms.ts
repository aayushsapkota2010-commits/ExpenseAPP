import type { UpiSourceApp, UpiTransactionImport } from './types';

const APP_HINTS: Array<{ app: UpiSourceApp; patterns: RegExp[] }> = [
  { app: 'google_pay', patterns: [/gpay/i, /google\s*pay/i] },
  { app: 'paytm', patterns: [/paytm/i] },
  { app: 'phonepe', patterns: [/phonepe/i, /phone\s*pe/i] },
  { app: 'bhim', patterns: [/\bbhim\b/i] },
];

export function detectUpiApp(text: string): UpiSourceApp {
  for (const h of APP_HINTS) if (h.patterns.some((p) => p.test(text))) return h.app;
  if (/\bupi\b/i.test(text)) return 'other';
  return 'other';
}

function parseAmount(text: string): number | null {
  const m = text.match(/(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) || text.match(/\b([0-9,]+\.[0-9]{2})\b/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseDate(text: string): string | null {
  const iso = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const mon = text.match(/\b(\d{1,2})\s*[- ]\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*[- ]\s*(20\d{2})\b/i);
  if (mon) {
    const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    const mi = months.indexOf(mon[2].toLowerCase().slice(0,3)) + 1;
    return `${mon[3]}-${String(mi).padStart(2, '0')}-${mon[1].padStart(2, '0')}`;
  }
  return null;
}

function parseTxnType(text: string): 'DEBIT' | 'CREDIT' | null {
  if (/\b(debited|paid|sent|spent|purchase|payment\s*of)\b/i.test(text)) return 'DEBIT';
  if (/\b(credited|received|got|refund)\b/i.test(text)) return 'CREDIT';
  return null;
}

function parseUpiId(text: string): string | undefined {
  const m = text.match(/\b(?:upi\s*(?:ref|txn|transaction)?\s*(?:no|id|ref)?[:\s-]*)?([A-Z0-9]{10,24})\b/i);
  if (!m) return undefined;
  const v = m[1].trim();
  if (/^\d{10}$/.test(v)) return undefined; // likely phone
  return v.toUpperCase();
}

function parseCounterparty(text: string): string | undefined {
  const m = text.match(/\b(?:to|from)\s+([A-Za-z0-9 ._@-]{2,40}?)(?:\s+on|\s+via|\s+upi|\s+ref|\.|,|$)/i);
  return m?.[1]?.trim();
}

export function parseUpiSmsMessage(raw: string): UpiTransactionImport | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  if (!/\bupi\b/i.test(text) && !/gpay|google pay|paytm|phonepe|bhim/i.test(text)) return null;
  const amount = parseAmount(text);
  const txnType = parseTxnType(text);
  if (amount == null || !txnType) return null;
  const txnDate = parseDate(text) || new Date().toISOString().slice(0, 10);
  return {
    sourceApp: detectUpiApp(text),
    upiTxnId: parseUpiId(text),
    amount,
    txnType,
    txnDate,
    payeeOrPayer: parseCounterparty(text),
    note: undefined,
    rawText: text,
  };
}

export function parseUpiSmsDump(input: string): UpiTransactionImport[] {
  // Split by newlines; also support pasted multi-message blocks separated by blank lines.
  const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: UpiTransactionImport[] = [];
  for (const line of lines) {
    const parsed = parseUpiSmsMessage(line);
    if (parsed) out.push(parsed);
  }
  return out;
}
