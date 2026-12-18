import React, { useEffect, useState } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import { Download } from 'lucide-react';
import { api, formatINR, formatMonthLabel } from '../lib/api';

interface ReportsViewProps {
  monthYear: string;
  onMonthChange: (m: string) => void;
  refreshTick: number;
}

const CHART_PALETTE = [
  '#0f766e',
  '#0284c7',
  '#d97706',
  '#475569',
  '#dc2626',
  '#059669',
  '#7c3aed',
  '#64748b',
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  monthYear,
  onMonthChange,
  refreshTick,
}) => {
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    series: Array<{ label: string; income: number; expenses: number }>;
    by_category: Array<{ category: string; count: number; total: number }>;
    by_payment_method: Array<{ payment_method: string; count: number; total: number }>;
    by_income_source: Array<{ category: string; count: number; total: number }>;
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
        if (active) setError(err instanceof Error ? err.message : 'Unable to generate reports.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [granularity, monthYear, refreshTick]);

  const handleDownloadSummary = () => {
    if (!report) return;
    const lines = [
      'Section,Label,Count,Amount (INR)',
      ...report.series.map((s) => `CashFlow (${granularity}),${s.label},-,${(s.income - s.expenses).toFixed(2)}`),
      ...report.by_category.map((c) => `Expense Category,${c.category},${c.count},${c.total.toFixed(2)}`),
      ...report.by_payment_method.map((p) => `Payment Method,${p.payment_method},${p.count},${p.total.toFixed(2)}`),
      ...report.by_income_source.map((i) => `Income Source,${i.category},${i.count},${i.total.toFixed(2)}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `spendwise-report-${granularity}-${monthYear}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const netSavings = report ? report.overall.total_income - report.overall.total_expenses : 0;
  const savingsRate =
    report && report.overall.total_income > 0
      ? Math.round((netSavings / report.overall.total_income) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Financial Reports & Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Daily, weekly, monthly, and yearly breakdowns across categories and payment methods.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {granularity === 'daily' && (
            <input
              type="month"
              value={monthYear}
              onChange={(e) => onMonthChange(e.target.value)}
              aria-label="Month for daily report"
              className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          )}
          <button
            type="button"
            onClick={handleDownloadSummary}
            disabled={!report}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export Report CSV</span>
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
            className={`px-4 py-1.5 text-sm font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
              granularity === g
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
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
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Cumulative Income</p>
              <p className="mt-1.5 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums font-display">
                {formatINR(report.overall.total_income)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Cumulative Expenses</p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
                {formatINR(report.overall.total_expenses)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Net Savings & Rate</p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
                {formatINR(netSavings)} · {savingsRate}%
              </p>
            </div>
          </div>

          {/* Primary Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display mb-1">
                Income vs Expense ({granularity.charAt(0).toUpperCase() + granularity.slice(1)})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                {granularity === 'daily'
                  ? `Daily activity in ${formatMonthLabel(monthYear)}`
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
                        label: 'Income',
                        data: report.series.map((s) => s.income),
                        backgroundColor: '#0f766e',
                        borderRadius: 4,
                      },
                      {
                        label: 'Expenses',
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
                Spending by Payment Method
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Google Pay, PhonePe, Paytm, Cash & Cards
              </p>
              {report.by_payment_method.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-slate-500">
                  No expense data available.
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
                Category-Wise Expenses
              </div>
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
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
                Payment-Method Breakdown
              </div>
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
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
                Income by Source
              </div>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.by_income_source.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 px-5 text-slate-700 dark:text-slate-300">
                        {row.category}{' '}
                        <span className="text-xs text-slate-400">({row.count})</span>
                      </td>
                      <td className="py-2.5 px-5 text-right font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatINR(row.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
