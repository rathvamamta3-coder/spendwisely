import crypto from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { computeTxHash, db } from './db.ts';
import type {
  ParsedPreviewRow,
  PaymentMethod,
  TransactionCategory,
  TransactionType,
} from '../src/types.ts';

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

export function normalizeDate(raw: string): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const dmyMatch = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    const [, d, m, yRaw] = dmyMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const monthNum = Number(m);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // DD Mon YYYY or DD-Mon-YYYY (e.g. 01 Dec 2026)
  const monMatch = value.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[\s-](\d{2,4})/);
  if (monMatch) {
    const [, d, mon, yRaw] = monMatch;
    const m = MONTH_MAP[mon.toLowerCase()];
    if (m) {
      const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
      return `${y}-${m}-${d.padStart(2, '0')}`;
    }
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function parseNumericAmount(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw ?? '')
    .replace(/[₹$,\s]/g, '')
    .replace(/^(Cr|Dr)\.?/i, '')
    .trim();
  if (!cleaned || cleaned === '-') return 0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.abs(num) : 0;
}

export function detectPaymentMethod(description: string): PaymentMethod {
  const upper = description.toUpperCase();
  if (upper.includes('GPAY') || upper.includes('GOOGLE PAY') || upper.includes('@OKICICI') || upper.includes('@OKHDFCBANK') || upper.includes('@OKAXIS') || upper.includes('@OKSBI')) {
    return 'Google Pay';
  }
  if (upper.includes('PHONEPE') || upper.includes('@YBL') || upper.includes('@IBL') || upper.includes('@AXL')) {
    return 'PhonePe';
  }
  if (upper.includes('PAYTM') || upper.includes('@PAYTM')) {
    return 'Paytm';
  }
  if (upper.includes('PAYPAL')) {
    return 'PayPal';
  }
  if (upper.includes('UPI')) {
    return 'UPI';
  }
  if (upper.includes('ATM') || upper.includes('CASH')) {
    return 'Cash';
  }
  if (upper.includes('CREDIT CARD') || upper.includes('CC PAY') || upper.includes('AMEX') || upper.includes('MASTERCARD')) {
    return 'Credit Card';
  }
  if (upper.includes('DEBIT') || upper.includes('POS') || upper.includes('VISA') || upper.includes('RUPAY')) {
    return 'Debit Card';
  }
  if (upper.includes('NEFT') || upper.includes('IMPS') || upper.includes('RTGS') || upper.includes('NETBANKING')) {
    return 'Net Banking';
  }
  return 'Other';
}

export function autoCategorizeRow(
  description: string,
  type: TransactionType
): { category: TransactionCategory; isLikelySalary: boolean } {
  const upper = description.toUpperCase();

  if (type === 'Income') {
    if (
      upper.includes('SALARY') ||
      upper.includes('PAYROLL') ||
      upper.includes('STIPEND') ||
      (upper.includes('NEFT') && (upper.includes('SAL') || upper.includes('PVT') || upper.includes('TECH') || upper.includes('SYSTEMS')))
    ) {
      return { category: 'Salary', isLikelySalary: true };
    }
    if (upper.includes('FREELANCE') || upper.includes('UPWORK') || upper.includes('FIVERR') || upper.includes('INVOICE') || upper.includes('CONSULT')) {
      return { category: 'Freelancing', isLikelySalary: false };
    }
    if (upper.includes('BUSINESS') || upper.includes('MERCHANT') || upper.includes('SETTLEMENT')) {
      return { category: 'Business', isLikelySalary: false };
    }
    if (upper.includes('DIVIDEND') || upper.includes('INTEREST') || upper.includes('ZERODHA') || upper.includes('GROWW') || upper.includes('MUTUAL')) {
      return { category: 'Investments', isLikelySalary: false };
    }
    return { category: 'Other', isLikelySalary: false };
  }

  if (
    upper.includes('SWIGGY') ||
    upper.includes('ZOMATO') ||
    upper.includes('BLINKIT') ||
    upper.includes('ZEPTO') ||
    upper.includes('BIGBASKET') ||
    upper.includes('STARBUCKS') ||
    upper.includes('CAFE') ||
    upper.includes('RESTAURANT') ||
    upper.includes('FOOD') ||
    upper.includes('GROCERY')
  ) {
    return { category: 'Food', isLikelySalary: false };
  }
  if (
    upper.includes('UBER') ||
    upper.includes('OLA') ||
    upper.includes('RAPIDO') ||
    upper.includes('METRO') ||
    upper.includes('IRCTC') ||
    upper.includes('INDIGO') ||
    upper.includes('FUEL') ||
    upper.includes('PETROL') ||
    upper.includes('SHELL') ||
    upper.includes('FLIGHT')
  ) {
    return { category: 'Travel', isLikelySalary: false };
  }
  if (
    upper.includes('AMAZON') ||
    upper.includes('FLIPKART') ||
    upper.includes('MYNTRA') ||
    upper.includes('AJIO') ||
    upper.includes('RELIANCE') ||
    upper.includes('DMART') ||
    upper.includes('NYKAA')
  ) {
    return { category: 'Shopping', isLikelySalary: false };
  }
  if (
    upper.includes('BESCOM') ||
    upper.includes('ELECTRICITY') ||
    upper.includes('AIRTEL') ||
    upper.includes('JIO') ||
    upper.includes('BROADBAND') ||
    upper.includes('WIFI') ||
    upper.includes('RENT') ||
    upper.includes('WATER') ||
    upper.includes('GAS') ||
    upper.includes('RECHARGE')
  ) {
    return { category: 'Bills', isLikelySalary: false };
  }
  if (
    upper.includes('APOLLO') ||
    upper.includes('PHARMEASY') ||
    upper.includes('1MG') ||
    upper.includes('HOSPITAL') ||
    upper.includes('CLINIC') ||
    upper.includes('PHARMACY') ||
    upper.includes('MEDICAL')
  ) {
    return { category: 'Healthcare', isLikelySalary: false };
  }
  if (
    upper.includes('NETFLIX') ||
    upper.includes('SPOTIFY') ||
    upper.includes('BOOKMYSHOW') ||
    upper.includes('PRIME') ||
    upper.includes('HOTSTAR') ||
    upper.includes('CINEMA')
  ) {
    return { category: 'Entertainment', isLikelySalary: false };
  }
  if (
    upper.includes('COURSERA') ||
    upper.includes('UDEMY') ||
    upper.includes('BOOK') ||
    upper.includes('TUITION') ||
    upper.includes('SCHOOL') ||
    upper.includes('COLLEGE') ||
    upper.includes('EXAM')
  ) {
    return { category: 'Education', isLikelySalary: false };
  }

  return { category: 'Other', isLikelySalary: false };
}

function findColumnKey(headers: string[], candidates: string[]): string | null {
  const lowerMap = new Map<string, string>();
  for (const h of headers) {
    lowerMap.set(h.trim().toLowerCase(), h);
  }
  for (const candidate of candidates) {
    for (const [lower, original] of lowerMap.entries()) {
      if (lower === candidate || lower.includes(candidate)) {
        return original;
      }
    }
  }
  return null;
}

export function buildPreviewRows(
  userId: number,
  rawRows: Array<{ date: string; description: string; debit: number; credit: number }>
): ParsedPreviewRow[] {
  const existingHashes = new Set<string>(
    (
      db
        .prepare('SELECT tx_hash FROM transactions WHERE user_id = ? AND tx_hash IS NOT NULL')
        .all(userId) as Array<{ tx_hash: string }>
    ).map((r) => r.tx_hash)
  );

  const seenInBatch = new Set<string>();
  const preview: ParsedPreviewRow[] = [];

  for (const row of rawRows) {
    const cleanDesc = row.description.trim().replace(/\s+/g, ' ');
    if (!row.date || !cleanDesc) continue;

    let type: TransactionType;
    let amount = 0;
    if (row.credit > 0) {
      type = 'Income';
      amount = row.credit;
    } else if (row.debit > 0) {
      type = 'Expense';
      amount = row.debit;
    } else {
      continue;
    }

    const txHash = computeTxHash(row.date, amount, cleanDesc);
    const isDuplicate = existingHashes.has(txHash) || seenInBatch.has(txHash);
    seenInBatch.add(txHash);

    const { category, isLikelySalary } = autoCategorizeRow(cleanDesc, type);
    const paymentMethod = detectPaymentMethod(cleanDesc);

    preview.push({
      temp_id: crypto.randomUUID(),
      date: row.date,
      description: cleanDesc,
      amount: Number(amount.toFixed(2)),
      type,
      category,
      payment_method: paymentMethod,
      tx_hash: txHash,
      isDuplicate,
      isLikelySalary,
    });
  }

  return preview;
}

export function parseCsvBufferInMemory(userId: number, buffer: Buffer): ParsedPreviewRow[] {
  const rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = rawText.split(/\r?\n/);

  // Many Indian bank CSVs (SBI, HDFC, ICICI) include 2-6 metadata lines (account/address/IFSC) before the real header row.
  // Locate the first line containing Date + Description/Narration/Particulars so top-of-page PII is discarded immediately.
  let headerLineIdx = 0;
  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const lower = lines[i].toLowerCase();
    if (
      (lower.includes('date') || lower.includes('txn')) &&
      (lower.includes('narration') ||
        lower.includes('description') ||
        lower.includes('particulars') ||
        lower.includes('remark'))
    ) {
      headerLineIdx = i;
      break;
    }
  }

  const slicedCsv = lines.slice(headerLineIdx).join('\n');
  const records = parse(slicedCsv, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as Array<Record<string, string>>;

  if (!records.length) {
    throw new Error('No transaction rows found in the uploaded CSV.');
  }

  const headers = Object.keys(records[0]);
  const dateKey = findColumnKey(headers, ['txn date', 'transaction date', 'value date', 'date']);
  const descKey = findColumnKey(headers, [
    'narration',
    'description',
    'particulars',
    'remarks',
    'details',
  ]);
  const debitKey = findColumnKey(headers, ['debit', 'withdrawal', 'dr', 'money out', 'outflow']);
  const creditKey = findColumnKey(headers, ['credit', 'deposit', 'cr', 'money in', 'inflow']);
  const amountKey = findColumnKey(headers, ['amount']);
  const typeKey = findColumnKey(headers, ['type', 'dr/cr']);

  if (!dateKey || !descKey) {
    throw new Error(
      'Could not identify Date and Description/Narration columns. Please verify the CSV format.'
    );
  }

  const normalizedRows: Array<{ date: string; description: string; debit: number; credit: number }> =
    [];

  for (const rec of records) {
    const date = normalizeDate(rec[dateKey]);
    const description = String(rec[descKey] ?? '').trim();
    if (!date || !description) continue;

    let debit = 0;
    let credit = 0;

    if (debitKey || creditKey) {
      debit = debitKey ? parseNumericAmount(rec[debitKey]) : 0;
      credit = creditKey ? parseNumericAmount(rec[creditKey]) : 0;
    } else if (amountKey) {
      const rawAmt = String(rec[amountKey] ?? '').trim();
      const val = parseNumericAmount(rawAmt);
      const typeHint = typeKey ? String(rec[typeKey] ?? '').toUpperCase() : '';
      if (typeHint.includes('CR') || typeHint.includes('INCOME') || rawAmt.startsWith('+')) {
        credit = val;
      } else {
        debit = val;
      }
    }

    if (debit > 0 || credit > 0) {
      normalizedRows.push({ date, description, debit, credit });
    }
  }

  return buildPreviewRows(userId, normalizedRows);
}

export function generateSampleStatementCsv(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return [
    'Date,Narration,Debit,Credit',
    `${ym}-02,NEFT SALARY CREDIT - ACME INDIA PVT LTD,,72500.00`,
    `${ym}-04,UPI/GPAY/41928371/SWIGGY FOOD ORDER,540.00,`,
    `${ym}-06,UPI/PHONEPE/99281722/UBER INDIA TRIP,325.00,`,
    `${ym}-07,POS DEBIT CARD AMAZON PAY INDIA,2499.00,`,
    `${ym}-09,UPI/GPAY/88271625/BESCOM ELECTRICITY BILL,1860.00,`,
    `${ym}-11,UPI/PAYTM/55218271/ZOMATO DINING,780.00,`,
    `${ym}-12,NEFT FREELANCE DESIGN INVOICE,,14000.00`,
    `${ym}-14,ATM CASH WITHDRAWAL KORAMANGALA,2000.00,`,
  ].join('\n');
}

export function fetchSandboxAATransactions(userId: number, bankName: string): ParsedPreviewRow[] {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rawRows = [
    {
      date: `${ym}-01`,
      description: `NEFT SALARY CREDIT - ${bankName.toUpperCase()} PAYROLL`,
      debit: 0,
      credit: 68000,
    },
    {
      date: `${ym}-04`,
      description: 'UPI/GPAY/BLINKIT GROCERY DELIVERY',
      debit: 1245,
      credit: 0,
    },
    {
      date: `${ym}-07`,
      description: 'UPI/PHONEPE/AIRTEL FIBER BROADBAND',
      debit: 1179,
      credit: 0,
    },
    {
      date: `${ym}-10`,
      description: 'UPI/GPAY/ZOMATO ORDER #4821',
      debit: 640,
      credit: 0,
    },
    {
      date: `${ym}-12`,
      description: 'DEBIT CARD POS/IRCTC RAIL BOOKING',
      debit: 1850,
      credit: 0,
    },
    {
      date: `${ym}-15`,
      description: 'UPI/PAYTM/APOLLO PHARMACY',
      debit: 890,
      credit: 0,
    },
  ];
  return buildPreviewRows(userId, rawRows);
}
