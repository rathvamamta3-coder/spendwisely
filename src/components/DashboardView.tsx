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
import { AlertTriangle, ArrowRight, Plus, Upload } from 'lucide-react';
import { api, formatDateShort, formatINR, formatMonthLabel } from '../lib/api';
import type { DashboardSummary, Transaction } from '../types';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const CATEGORY_COLORS = [
  '#0f766e',
  '#0284c7',
  '#d97706',
  '#475569',
  '#dc2626',
  '#059669',
  '#7c3aed',
  '#64748b',
];

interface DashboardViewProps {
  monthYear: string;
  onMonthChange: (m: string) => void;
  refreshTick: number;
  onOpenAddModal: (type: 'Income' | 'Expense') => void;
  onNavigate: (page: string) => void;
  onUnreadCountChange: (count: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  monthYear,
  onMonthChange,
  refreshTick,
  onOpenAddModal,
  onNavigate,
  onUnreadCountChange,
}) => {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getDashboard(monthYear)
      .then((res) => {
        if (!active) return;
        setData(res);
        onUnreadCountChange(res.unread_notifications);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [monthYear, refreshTick, onUnreadCountChange]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse p-5"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-5 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const hasTransactions = data.total_income > 0 || data.total_expenses > 0;

  const doughnutData = {
    labels: data.category_breakdown.map((c) => c.category),
    datasets: [
      {
        data: data.category_breakdown.map((c) => c.total),
        backgroundColor: data.category_breakdown.map(
          (_, idx) => CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
        ),
        borderWidth: 0,
      },
    ],
  };

  const barData = {
    labels: data.monthly_trend.map((m) => formatMonthLabel(m.month)),
    datasets: [
      {
        label: 'Income',
        data: data.monthly_trend.map((m) => m.income),
        backgroundColor: '#0f766e',
        borderRadius: 4,
      },
      {
        label: 'Expenses',
        data: data.monthly_trend.map((m) => m.expenses),
        backgroundColor: '#94a3b8',
        borderRadius: 4,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Month Filter & Quick Actions Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Financial Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {formatMonthLabel(data.month_year)} summary and all-time balances
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label htmlFor="dashboard-month" className="sr-only">
            Select Month
          </label>
          <input
            id="dashboard-month"
            type="month"
            value={monthYear}
            onChange={(e) => onMonthChange(e.target.value)}
            className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => onNavigate('import')}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>Import Statement</span>
          </button>
        </div>
      </div>

      {/* Budget Alert Banner (>= 80% or >= 100%) */}
      {(data.budget_status === 'warning' || data.budget_status === 'exceeded') && data.budget && (
        <div
          role="status"
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
            data.budget_status === 'exceeded'
              ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">
                {data.budget_status === 'exceeded'
                  ? `Monthly budget exceeded (${data.budget_percent}% used)`
                  : `Monthly budget approaching limit (${data.budget_percent}% used)`}
              </p>
              <p className="text-xs mt-0.5 opacity-90 tabular-nums">
                Spent {formatINR(data.month_expenses)} out of {formatINR(data.budget.limit_amount)} for{' '}
                {formatMonthLabel(data.month_year)}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('budget')}
            className="text-xs font-medium underline underline-offset-4 self-start sm:self-center whitespace-nowrap"
          >
            Adjust Budget
          </button>
        </div>
      )}

      {/* 4-Column KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Income</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums font-display">
            {formatINR(data.total_income)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatMonthLabel(data.month_year)}: {formatINR(data.month_income)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Expenses</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
            {formatINR(data.total_expenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatMonthLabel(data.month_year)}: {formatINR(data.month_expenses)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Available Balance</p>
          <p
            className={`mt-2 text-2xl font-semibold tabular-nums font-display ${
              data.available_balance >= 0
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatINR(data.available_balance)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Total Income minus Total Expenses
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly Budget</p>
            {data.budget && (
              <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
                {data.budget_percent}% used
              </span>
            )}
          </div>
          {data.budget ? (
            <>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
                {formatINR(data.budget.limit_amount)}
              </p>
              <div className="mt-2.5 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    data.budget_status === 'exceeded'
                      ? 'bg-red-600'
                      : data.budget_status === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-teal-600'
                  }`}
                  style={{ width: `${Math.min(data.budget_percent, 100)}%` }}
                />
              </div>
            </>
          ) : (
            <div className="mt-2">
              <p className="text-sm text-slate-500 dark:text-slate-400">No budget set</p>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="mt-2 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Set monthly limit
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State if fresh user has 0 transactions */}
      {!hasTransactions ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 font-display">
            Your ledger is empty
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Start by recording your first cash or UPI transaction, or import a bank statement CSV
            safely in memory.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => onOpenAddModal('Expense')}
              className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Log First Entry</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('import')}
              className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Import Bank CSV
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Visual Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                    Spending by Category
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatMonthLabel(data.month_year)} expense distribution
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  Full Report
                </button>
              </div>

              {data.category_breakdown.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-slate-500">
                  No expenses recorded for {formatMonthLabel(data.month_year)}.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="h-52 flex items-center justify-center">
                    <Doughnut
                      data={doughnutData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '64%',
                        plugins: {
                          legend: { display: false },
                          tooltip: {
                            callbacks: {
                              label: (ctx) => `${ctx.label}: ${formatINR(Number(ctx.raw))}`,
                            },
                          },
                        },
                      }}
                    />
                  </div>
                  <div className="space-y-2.5">
                    {data.category_breakdown.slice(0, 6).map((item, idx) => (
                      <div key={item.category} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{
                              backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                            }}
                          />
                          <span className="text-slate-700 dark:text-slate-300 truncate">
                            {item.category}
                          </span>
                        </div>
                        <span className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatINR(item.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                    Income vs Expenses
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Monthly cash flow comparison
                  </p>
                </div>
              </div>

              <div className="h-56">
                <Bar
                  data={barData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'bottom',
                        labels: { boxWidth: 12, usePointStyle: false },
                      },
                      tooltip: {
                        callbacks: {
                          label: (ctx) => `${ctx.dataset.label}: ${formatINR(Number(ctx.raw))}`,
                        },
                      },
                    },
                    scales: {
                      y: {
                        beginAtZero: true,
                        ticks: {
                          callback: (v) => `₹${Number(v).toLocaleString('en-IN')}`,
                        },
                        grid: { color: 'rgba(148, 163, 184, 0.15)' },
                      },
                      x: {
                        grid: { display: false },
                      },
                    },
                  }}
                />
              </div>
            </div>
          </div>

          {/* Recent Transactions Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                Recent Transactions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">Date</th>
                    <th className="py-2.5 px-5">Description & Metadata</th>
                    <th className="py-2.5 px-5">Type</th>
                    <th className="py-2.5 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {data.recent_transactions.map((tx: Transaction) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-5 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateShort(tx.date)}
                      </td>
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {tx.description}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{tx.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tx.payment_method}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {tx.source}
                            {tx.masked_number ? ` (${tx.masked_number})` : ''}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-5 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            tx.type === 'Income'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-medium tabular-nums whitespace-nowrap ${
                          tx.type === 'Income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tx.type === 'Income' ? '+' : '-'}
                        {formatINR(tx.amount)}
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
