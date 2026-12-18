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
import { AlertTriangle, ArrowRight, Plus } from 'lucide-react';
import { api, formatDateShort, formatINR, formatMonthLabel } from '../lib/api';
import { TRANSLATIONS } from '../lib/i18n';
import type { DashboardSummary, ExpenseRecord, IncomeRecord, Language, User } from '../types';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const CATEGORY_COLORS = [
  '#134e4a',
  '#0f766e',
  '#0284c7',
  '#d97706',
  '#475569',
  '#dc2626',
  '#7c3aed',
  '#64748b',
];

interface DashboardViewProps {
  user: User;
  language: Language;
  monthYear: string;
  onMonthChange: (m: string) => void;
  refreshTick: number;
  onNavigate: (page: 'income' | 'expenses' | 'reports' | 'budget') => void;
  onUnreadCountChange: (count: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  language,
  monthYear,
  onMonthChange,
  refreshTick,
  onNavigate,
  onUnreadCountChange,
}) => {
  const t = TRANSLATIONS[language];
  const isHi = language === 'hi';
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
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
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

  const hasRecords = data.total_income > 0 || data.total_expenses > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {user.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-indigo-600/10 dark:bg-indigo-400/15 flex items-center justify-center text-sm font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display truncate">
              {t.dashboardTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {formatMonthLabel(data.month_year)}
              <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{user.name}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <input
            type="month"
            value={monthYear}
            onChange={(e) => onMonthChange(e.target.value)}
            aria-label="Select month"
            className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => onNavigate('income')}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addIncome}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="px-3.5 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addExpense}</span>
          </button>
        </div>
      </div>

      {/* Budget Alert Banner */}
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
                  ? isHi
                    ? `मासिक बजट सीमा पार हो गई (${data.budget_percent}%)`
                    : `Monthly budget exceeded (${data.budget_percent}% used)`
                  : isHi
                    ? `मासिक बजट सीमा के करीब (${data.budget_percent}%)`
                    : `Monthly budget approaching limit (${data.budget_percent}% used)`}
              </p>
              <p className="text-xs mt-0.5 opacity-90 tabular-nums">
                {formatINR(data.month_expenses)} / {formatINR(data.budget.limit_amount)} (
                {formatMonthLabel(data.month_year)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('budget')}
            className="text-xs font-medium underline underline-offset-4 self-start sm:self-center whitespace-nowrap"
          >
            {isHi ? 'बजट बदलें' : 'Adjust Budget'}
          </button>
        </div>
      )}

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.totalIncome}</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums font-display">
            {formatINR(data.total_income)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatMonthLabel(data.month_year)}: {formatINR(data.month_income)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.totalExpenses}</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
            {formatINR(data.total_expenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatMonthLabel(data.month_year)}: {formatINR(data.month_expenses)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.availableBalance}</p>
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
            {isHi ? 'कुल आय − कुल खर्च' : 'Total Income minus Total Expenses'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.monthlyBudget}</p>
            {data.budget && (
              <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
                {data.budget_percent}%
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
                        : 'bg-indigo-600'
                  }`}
                  style={{ width: `${Math.min(data.budget_percent, 100)}%` }}
                />
              </div>
            </>
          ) : (
            <div className="mt-2">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isHi ? 'कोई बजट सेट नहीं' : 'No budget set'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="mt-2 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
              >
                {isHi ? 'मासिक बजट सेट करें' : 'Set monthly limit'}
              </button>
            </div>
          )}
        </div>
      </div>

      {!hasRecords ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 font-display">
            {isHi ? 'आपका रिकॉर्ड खाली है' : 'Your ledger has no records yet'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isHi
              ? 'ऊपर दिए गए बटन से अपनी पहली आय या दैनिक खर्च जोड़कर शुरुआत करें।'
              : 'Use the buttons above to add your first income source or daily expense entry.'}
          </p>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                    {isHi ? 'श्रेणी के अनुसार खर्च' : 'Expenses by Category'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatMonthLabel(data.month_year)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  {isHi ? 'पूरी रिपोर्ट' : 'View Reports'}
                </button>
              </div>

              {data.category_breakdown.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-sm text-slate-500">
                  {isHi ? 'इस महीने कोई खर्च नहीं' : 'No expenses recorded this month.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="h-52 flex items-center justify-center">
                    <Doughnut
                      data={{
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
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '64%',
                        plugins: { legend: { display: false } },
                      }}
                    />
                  </div>
                  <div className="space-y-2.5">
                    {data.category_breakdown.map((item, idx) => (
                      <div key={item.category} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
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
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                  {isHi ? 'मासिक आय बनाम खर्च' : 'Income vs Expenses'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isHi ? 'पिछले महीनों की तुलना' : 'Monthly summary'}
                </p>
              </div>
              <div className="h-56">
                <Bar
                  data={{
                    labels: data.monthly_trend.map((m) => formatMonthLabel(m.month)),
                    datasets: [
                      {
                        label: isHi ? 'आय' : 'Income',
                        data: data.monthly_trend.map((m) => m.income),
                        backgroundColor: '#134e4a',
                        borderRadius: 4,
                      },
                      {
                        label: isHi ? 'खर्च' : 'Expenses',
                        data: data.monthly_trend.map((m) => m.expenses),
                        backgroundColor: '#94a3b8',
                        borderRadius: 4,
                      },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom' } },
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
          </div>

          {/* Recent Incomes & Recent Expenses (from INCOMES & EXPENSES tables) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                  {isHi ? 'हाल की आय (INCOMES)' : 'Recent Incomes'}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('income')}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>{isHi ? 'सभी देखें' : 'Manage'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {data.recent_incomes.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No income entries yet.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recent_incomes.map((inc: IncomeRecord) => (
                    <div key={inc.id} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{inc.source}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatDateShort(inc.income_date)}
                        </p>
                      </div>
                      <span className="font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{formatINR(inc.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                  {isHi ? 'हाल के खर्च (EXPENSES)' : 'Recent Expenses'}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>{isHi ? 'सभी देखें' : 'Manage'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {data.recent_expenses.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No expense entries yet.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recent_expenses.map((exp: ExpenseRecord) => (
                    <div key={exp.id} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{exp.title}</p>
                        <p className="text-xs text-slate-500">
                          {exp.category} · {exp.payment_method} ·{' '}
                          <span className="tabular-nums">{formatDateShort(exp.expense_date)}</span>
                        </p>
                      </div>
                      <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        -{formatINR(exp.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
