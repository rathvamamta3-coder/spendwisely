import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ExpenseRecord, IncomeRecord, User } from '../types';

const BRAND_NAVY: [number, number, number] = [41, 51, 69];
const SLATE_TEXT: [number, number, number] = [30, 41, 59];
const MUTED_TEXT: [number, number, number] = [100, 116, 139];
const CARD_BG: [number, number, number] = [248, 250, 252];
const CARD_BORDER: [number, number, number] = [226, 232, 240];

export type PdfAccountInfo = Pick<User, 'id' | 'name' | 'phone'>;

export function formatAccountId(id: number): string {
  return `SW-${String(id).padStart(4, '0')}`;
}

function formatPdfINR(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '-' : ''}Rs. ${formatted}`;
}

function addHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  account?: PdfAccountInfo
): number {
  const pageW = doc.internal.pageSize.getWidth();

  // Top brand header band matching SpendWise logo (#293345)
  doc.setFillColor(...BRAND_NAVY);
  doc.rect(0, 0, pageW, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('SpendWise', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(title, 14, 21);

  doc.setFontSize(8.5);
  const dateText = `Generated: ${new Date().toISOString().slice(0, 10)}`;
  doc.text(dateText, pageW - 14, 13, { align: 'right' });

  let cursorY = 34;

  // Account Holder Identity Box (Name, ID, Phone)
  if (account) {
    const boxW = pageW - 28;
    const boxH = 16;
    doc.setFillColor(...CARD_BG);
    doc.setDrawColor(...CARD_BORDER);
    doc.roundedRect(14, cursorY, boxW, boxH, 2, 2, 'FD');

    const col1X = 18;
    const col2X = 14 + boxW * 0.44;
    const col3X = 14 + boxW * 0.68;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_TEXT);
    doc.text('NAME', col1X, cursorY + 5.5);
    doc.text('ACCOUNT ID', col2X, cursorY + 5.5);
    doc.text('PHONE', col3X, cursorY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE_TEXT);
    const safeName = (account.name || '—').slice(0, 36);
    const safeId = formatAccountId(account.id);
    const safePhone = account.phone?.trim() || 'Not provided';
    doc.text(safeName, col1X, cursorY + 12);
    doc.text(safeId, col2X, cursorY + 12);
    doc.text(safePhone, col3X, cursorY + 12);

    cursorY += boxH + 7;
  }

  doc.setTextColor(...MUTED_TEXT);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(subtitle, 14, cursorY);

  return cursorY + 7;
}

function addPageFooters(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(
      `SpendWise Personal Expense Tracker  |  Page ${i} of ${pageCount}`,
      pageW / 2,
      pageH - 8,
      { align: 'center' }
    );
  }
}

export function exportExpensesPdf(
  expenses: ExpenseRecord[],
  account?: PdfAccountInfo,
  filterSummary?: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const total = expenses.reduce((acc, item) => acc + item.amount, 0);

  const nextY = addHeader(
    doc,
    'Expense Transaction History',
    filterSummary || `Total Entries: ${expenses.length}  |  Total Spent: ${formatPdfINR(total)}`,
    account
  );

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Entries: ${expenses.length}    Total Expenses: ${formatPdfINR(total)}`,
    14,
    nextY
  );

  autoTable(doc, {
    startY: nextY + 5,
    head: [['Date', 'Title', 'Category', 'Payment Method', 'Amount']],
    body: expenses.map((e) => [
      e.expense_date,
      e.title,
      e.category,
      e.payment_method,
      formatPdfINR(e.amount),
    ]),
    styles: { fontSize: 9, cellPadding: 3, textColor: SLATE_TEXT },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: CARD_BG },
    columnStyles: {
      0: { cellWidth: 26 },
      4: { halign: 'right', fontStyle: 'bold', cellWidth: 32 },
    },
    margin: { left: 14, right: 14 },
  });

  addPageFooters(doc);
  doc.save(`spendwise-expense-history-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportIncomesPdf(
  incomes: IncomeRecord[],
  account?: PdfAccountInfo,
  filterSummary?: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const total = incomes.reduce((acc, item) => acc + item.amount, 0);

  const nextY = addHeader(
    doc,
    'Income Transaction History',
    filterSummary || `Total Entries: ${incomes.length}  |  Total Income: ${formatPdfINR(total)}`,
    account
  );

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Entries: ${incomes.length}    Total Income: ${formatPdfINR(total)}`,
    14,
    nextY
  );

  autoTable(doc, {
    startY: nextY + 5,
    head: [['ID', 'Income Date', 'Source', 'Amount']],
    body: incomes.map((inc) => [
      String(inc.id),
      inc.income_date,
      inc.source,
      formatPdfINR(inc.amount),
    ]),
    styles: { fontSize: 9, cellPadding: 3, textColor: SLATE_TEXT },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: CARD_BG },
    columnStyles: {
      0: { cellWidth: 16 },
      1: { cellWidth: 32 },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 36 },
    },
    margin: { left: 14, right: 14 },
  });

  addPageFooters(doc);
  doc.save(`spendwise-income-history-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportReportPdf(params: {
  account?: PdfAccountInfo;
  granularity: string;
  monthYear: string;
  overall: { total_income: number; total_expenses: number };
  series: Array<{ label: string; income: number; expenses: number }>;
  by_category: Array<{ category: string; count: number; total: number }>;
  by_payment_method: Array<{ payment_method: string; count: number; total: number }>;
  by_income_source: Array<{ source: string; count: number; total: number }>;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const netSavings = params.overall.total_income - params.overall.total_expenses;
  const savingsRate =
    params.overall.total_income > 0
      ? Math.round((netSavings / params.overall.total_income) * 100)
      : 0;

  const nextY = addHeader(
    doc,
    `Financial Report & Transaction History (${params.granularity.toUpperCase()})`,
    `Reference Month: ${params.monthYear}  |  Net Savings: ${formatPdfINR(netSavings)} (${savingsRate}%)`,
    params.account
  );

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Total Income: ${formatPdfINR(params.overall.total_income)}    |    Total Expenses: ${formatPdfINR(params.overall.total_expenses)}    |    Balance: ${formatPdfINR(netSavings)}`,
    14,
    nextY
  );

  autoTable(doc, {
    startY: nextY + 5,
    head: [['Period', 'Income', 'Expenses', 'Net Cash Flow']],
    body: params.series.map((s) => [
      s.label,
      formatPdfINR(s.income),
      formatPdfINR(s.expenses),
      formatPdfINR(s.income - s.expenses),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: SLATE_TEXT },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: CARD_BG },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  if (params.by_category.length > 0) {
    autoTable(doc, {
      startY: ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 80) + 8,
      head: [['Expense Category', 'Count', 'Total']],
      body: params.by_category.map((c) => [c.category, String(c.count), formatPdfINR(c.total)]),
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: SLATE_TEXT },
      headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: CARD_BG },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', fontStyle: 'bold' } },
      margin: { left: 14, right: 14 },
    });
  }

  if (params.by_payment_method.length > 0) {
    autoTable(doc, {
      startY: ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100) + 8,
      head: [['Payment Method', 'Count', 'Total']],
      body: params.by_payment_method.map((p) => [
        p.payment_method,
        String(p.count),
        formatPdfINR(p.total),
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: SLATE_TEXT },
      headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: CARD_BG },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', fontStyle: 'bold' } },
      margin: { left: 14, right: 14 },
    });
  }

  // Combined Transaction History section
  type CombinedRow = { date: string; kind: string; title: string; detail: string; amount: string };
  const combined: CombinedRow[] = [
    ...params.incomes.map((i) => ({
      date: i.income_date,
      kind: 'Income',
      title: i.source,
      detail: 'Income Source',
      amount: `+${formatPdfINR(i.amount)}`,
    })),
    ...params.expenses.map((e) => ({
      date: e.expense_date,
      kind: 'Expense',
      title: e.title,
      detail: `${e.category} · ${e.payment_method}`,
      amount: `-${formatPdfINR(e.amount)}`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  if (combined.length > 0) {
    autoTable(doc, {
      startY: ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120) + 10,
      head: [['Date', 'Type', 'Title / Source', 'Category / Method', 'Amount']],
      body: combined.map((row) => [row.date, row.kind, row.title, row.detail, row.amount]),
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: SLATE_TEXT },
      headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: CARD_BG },
      columnStyles: {
        0: { cellWidth: 24 },
        1: { cellWidth: 20 },
        4: { halign: 'right', fontStyle: 'bold', cellWidth: 32 },
      },
      margin: { left: 14, right: 14 },
    });
  }

  addPageFooters(doc);
  doc.save(`spendwise-transaction-report-${params.granularity}-${params.monthYear}.pdf`);
}
