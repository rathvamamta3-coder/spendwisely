import React, { useEffect, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { Download } from 'lucide-react';
import { api, formatINR, formatMonthLabel } from '../lib/api';
import { TRANSLATIONS } from '../lib/i18n';
import { exportReportPdf } from '../lib/pdf';
import type { Language, User } from '../types';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface ReportsViewProps {
  user: User;
  language: Language;
  monthYear: string;
  onMonthChange: (m: string) => void;
  refreshTick: number;
}

const CHART_PALETTE = [
  '#134e4a',
  '#0f766e',
  '#0284c7',
  '#d97706',
  '#475569',
  '#dc2626',
  '#7c3aed',
  '#64748b',
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  user,
  language,
  monthYear,
  onMonthChange,
  refreshTick,
}) => {
  const t = TRANSLATIONS[language];
  const isHi = language === 'hi';
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    series: Array<{ label: string; income: number; expenses: number }>;
    by_category: Array<{ category: string; count: number; total: number }>;
    by_payment_method: Array<{ payment_method: string; count: number; total: number }>;
    by_income_source: Array<{ source: string; count: number; total: number }>;
    overall: { total_income: number; total_expenses: number };
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getReports(granularity, monthYear)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : isHi
                ? 'रिपोर्ट तैयार करने में समस्या आई।'
                : 'Unable to generate reports.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [granularity, monthYear, refreshTick, isHi]);

  const handleDownloadPdf = async () => {
    if (!report) return;
    setExportingPdf(true);
    setError(null);
    try {
      const [incRes, expRes] = await Promise.all([api.getIncomes({}), api.getExpenses({})]);
      exportReportPdf({
        account: user,
        granularity,
        monthYear,
        overall: report.overall,
        series: report.series,
        by_category: report.by_category,
        by_payment_method: report.by_payment_method,
        by_income_source: report.by_income_source,
        incomes: incRes.incomes,
        expenses: expRes.expenses,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isHi
            ? 'PDF रिपोर्ट बनाने में समस्या आई।'
            : 'Unable to export PDF report.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const netSavings = report ? report.overall.total_income - report.overall.total_expenses : 0;
  const savingsRate =
    report && report.overall.total_income > 0
      ? Math.round((netSavings / report.overall.total_income) * 100)
      : 0;

  const granularityLabel = (g: 'daily' | 'weekly' | 'monthly' | 'yearly') => {
    if (!isHi) return g.charAt(0).toUpperCase() + g.slice(1);
    if (g === 'daily') return 'दैनिक';
    if (g === 'weekly') return 'साप्ताहिक';
    if (g === 'monthly') return 'मासिक';
    return 'वार्षिक';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            {t.reportsTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t.reportsSubtitle}</p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {granularity === 'daily' && (
            <input
              type="month"
              value={monthYear}
              onChange={(e) => onMonthChange(e.target.value)}
              aria-label={isHi ? 'दैनिक रिपोर्ट के लिए महीना' : 'Month for daily report'}
              className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!report || exportingPdf}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>
              {exportingPdf
                ? isHi
                  ? 'PDF तैयार हो रहा है...'
                  : 'Generating PDF...'
                : isHi
                  ? 'रिपोर्ट PDF डाउनलोड करें'
                  : 'Export Report PDF'}
            </span>
          </button>
        </div>
      </div>

      {/* Granularity Segmented Bar */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
        {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGranularity(g)}
            className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              granularity === g
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            {granularityLabel(g)}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading || !report ? (
        <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      ) : (
        <>
          {/* Savings Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'कुल संचयी आय (INCOMES)' : 'Cumulative Income'}
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums font-display">
                {formatINR(report.overall.total_income)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'कुल संचयी खर्च (EXPENSES)' : 'Cumulative Expenses'}
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
                {formatINR(report.overall.total_expenses)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'शुद्ध बचत और दर' : 'Net Savings & Rate'}
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
                {formatINR(netSavings)} · {savingsRate}%
              </p>
            </div>
          </div>

          {/* Primary Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display mb-1">
                {isHi
                  ? `आय बनाम खर्च (${granularityLabel(granularity)})`
                  : `Income vs Expense (${granularityLabel(granularity)})`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                {granularity === 'daily'
                  ? isHi
                    ? `${formatMonthLabel(monthYear)} की दैनिक गतिविधि`
                    : `Daily activity in ${formatMonthLabel(monthYear)}`
                  : isHi
                    ? 'समय के अनुसार आय और खर्च की तुलना'
                    : 'Chronological cash flow comparison'}
              </p>
              <div className="h-64">
                <Bar
                  data={{
                    labels: report.series.map((s) =>
                      granularity === 'monthly' ? formatMonthLabel(s.label) : s.label
                    ),
                    datasets: [
                      {
                        label: isHi ? 'आय' : 'Income',
                        data: report.series.map((s) => s.income),
                        backgroundColor: '#134e4a',
                        borderRadius: 4,
                      },
                      {
                        label: isHi ? 'खर्च' : 'Expenses',
                        data: report.series.map((s) => s.expenses),
                        backgroundColor: '#94a3b8',
                        borderRadius: 4,
                      },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { position: 'bottom' },
                    },
                    scales: {
                      y: {
                        beginAtZero: true,
                        ticks: { callback: (v) => `₹${Number(v).toLocaleString('en-IN')}` },
                        grid: { color: 'rgba(148, 163, 184, 0.15)' },
                      },
                      x: { grid: { display: false } },
                    },
                  }}
                />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display mb-1">
                {isHi ? 'पेमेंट मेथड के अनुसार खर्च' : 'Spending by Payment Method'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Google Pay, PhonePe, Paytm, Cash & Cards
              </p>
              {report.by_payment_method.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-slate-500">
                  {isHi ? 'कोई खर्च डेटा उपलब्ध नहीं है।' : 'No expense data available.'}
                </div>
              ) : (
                <div className="h-56">
                  <Doughnut
                    data={{
                      labels: report.by_payment_method.map((p) => p.payment_method),
                      datasets: [
                        {
                          data: report.by_payment_method.map((p) => p.total),
                          backgroundColor: report.by_payment_method.map(
                            (_, idx) => CHART_PALETTE[idx % CHART_PALETTE.length]
                          ),
                          borderWidth: 0,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      cutout: '60%',
                      plugins: {
                        legend: { position: 'bottom', labels: { boxWidth: 10 } },
                      },
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Detailed Breakdown Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
                {isHi ? 'श्रेणी के अनुसार खर्च' : 'Category-Wise Expenses'}
              </div>
              {report.by_category.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">
                  {isHi ? 'कोई खर्च रिकॉर्ड नहीं।' : 'No expense records yet.'}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.by_category.map((row) => (
                      <tr key={row.category}>
                        <td className="py-2.5 px-5 text-slate-700 dark:text-slate-300">
                          {row.category}{' '}
                          <span className="text-xs text-slate-400">({row.count})</span>
                        </td>
                        <td className="py-2.5 px-5 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                          {formatINR(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
                {isHi ? 'पेमेंट मेथड विवरण' : 'Payment-Method Breakdown'}
              </div>
              {report.by_payment_method.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">
                  {isHi ? 'कोई पेमेंट रिकॉर्ड नहीं।' : 'No payment records yet.'}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.by_payment_method.map((row) => (
                      <tr key={row.payment_method}>
                        <td className="py-2.5 px-5 text-slate-700 dark:text-slate-300">
                          {row.payment_method}{' '}
                          <span className="text-xs text-slate-400">({row.count})</span>
                        </td>
                        <td className="py-2.5 px-5 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                          {formatINR(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
                {isHi ? 'स्रोत के अनुसार आय' : 'Income by Source'}
              </div>
              {report.by_income_source.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">
                  {isHi ? 'कोई आय रिकॉर्ड नहीं।' : 'No income records yet.'}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.by_income_source.map((row) => (
                      <tr key={row.source}>
                        <td className="py-2.5 px-5 text-slate-700 dark:text-slate-300">
                          {row.source}{' '}
                          <span className="text-xs text-slate-400">({row.count})</span>
                        </td>
                        <td className="py-2.5 px-5 text-right font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatINR(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
