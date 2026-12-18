import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api, formatINR, formatMonthLabel } from '../lib/api';
import type { Budget } from '../types';

interface BudgetViewProps {
  monthYear: string;
  onMonthChange: (m: string) => void;
  refreshTick: number;
  onBudgetSaved: () => void;
}

export const BudgetView: React.FC<BudgetViewProps> = ({
  monthYear,
  onMonthChange,
  refreshTick,
  onBudgetSaved,
}) => {
  const [limitInput, setLimitInput] = useState('');
  const [spent, setSpent] = useState(0);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [history, setHistory] = useState<Array<Budget & { spent_amount: number }>>([]);
  const [categories, setCategories] = useState<Array<{ category: string; total: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getBudgets(monthYear)
      .then((res) => {
        if (!active) return;
        setBudget(res.budget);
        setSpent(res.spent);
        setHistory(res.history);
        setCategories(res.category_breakdown);
        setLimitInput(res.budget ? String(res.budget.limit_amount) : '');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load budget data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [monthYear, refreshTick]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    const val = Number(limitInput);
    if (!Number.isFinite(val) || val <= 0) {
      setError('Enter a valid monthly budget amount greater than zero.');
      return;
    }

    setSaving(true);
    try {
      await api.saveBudget({ month_year: monthYear, limit_amount: val });
      setSavedNotice(`Monthly budget saved for ${formatMonthLabel(monthYear)}.`);
      onBudgetSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setSaving(false);
    }
  };

  const limit = budget?.limit_amount ?? 0;
  const remaining = limit - spent;
  const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Monthly Budget Planner
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Set monthly spending limits and receive automatic alerts at 80% and 100% usage.
          </p>
        </div>

        <input
          type="month"
          value={monthYear}
          onChange={(e) => onMonthChange(e.target.value)}
          aria-label="Select budget month"
          className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 self-start sm:self-auto"
        />
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Budget Setup Form */}
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
            Set Budget for {formatMonthLabel(monthYear)}
          </h2>
          <div>
            <label htmlFor="budget-limit" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Monthly Spending Limit (₹)
            </label>
            <input
              id="budget-limit"
              type="number"
              min="1"
              step="100"
              required
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              placeholder="45000"
              className="w-full px-3.5 py-2.5 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            {saving ? 'Saving...' : budget ? 'Update Monthly Budget' : 'Save Monthly Budget'}
          </button>
        </form>

        {/* Budget Progress Card */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          {loading ? (
            <div className="h-32 animate-pulse bg-slate-100 dark:bg-slate-800 rounded-lg" />
          ) : !budget ? (
            <div className="py-6 text-center">
              <p className="text-base font-medium text-slate-900 dark:text-slate-100">
                No budget configured for {formatMonthLabel(monthYear)}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Current spending this month: {formatINR(spent)}. Enter a limit on the left to start
                tracking.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                    Budget Utilization
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatMonthLabel(monthYear)}
                  </p>
                </div>
                <span
                  className={`text-sm font-semibold tabular-nums inline-flex items-center gap-1.5 ${
                    pct >= 100
                      ? 'text-red-600 dark:text-red-400'
                      : pct >= 80
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {pct >= 80 && <AlertTriangle className="w-4 h-4" />}
                  <span>
                    {pct}% used ({pct >= 100 ? 'Exceeded' : pct >= 80 ? 'Approaching Limit' : 'On Track'})
                  </span>
                </span>
              </div>

              <div className="mt-5 h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    pct >= 100 ? 'bg-red-600' : pct >= 80 ? 'bg-amber-500' : 'bg-teal-600'
                  }`}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Monthly Budget</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatINR(limit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Spending</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatINR(spent)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {remaining >= 0 ? 'Remaining Budget' : 'Over Budget By'}
                  </p>
                  <p
                    className={`mt-1 text-lg font-semibold tabular-nums ${
                      remaining >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {formatINR(Math.abs(remaining))}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Category Share vs Budget + Budget History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display mb-4">
            Category Spending ({formatMonthLabel(monthYear)})
          </h2>
          {categories.length === 0 ? (
            <p className="text-sm text-slate-500">No expenses logged for this month yet.</p>
          ) : (
            <div className="space-y-3.5">
              {categories.map((cat) => {
                const share = spent > 0 ? Math.round((cat.total / spent) * 100) : 0;
                return (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {cat.category}
                      </span>
                      <span className="tabular-nums text-slate-700 dark:text-slate-300">
                        {formatINR(cat.total)} · {share}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-slate-700 dark:bg-teal-500" style={{ width: `${share}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
              Budget History
            </h2>
          </div>
          {history.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">No past budgets saved yet.</div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-6">Month</th>
                  <th className="py-2.5 px-6 text-right">Limit</th>
                  <th className="py-2.5 px-6 text-right">Spent</th>
                  <th className="py-2.5 px-6 text-right">Usage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((item) => {
                  const usedPct = Math.round((item.spent_amount / item.limit_amount) * 100);
                  return (
                    <tr key={item.id}>
                      <td className="py-3 px-6 font-medium text-slate-900 dark:text-slate-100">
                        {formatMonthLabel(item.month_year)}
                      </td>
                      <td className="py-3 px-6 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {formatINR(item.limit_amount)}
                      </td>
                      <td className="py-3 px-6 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {formatINR(item.spent_amount)}
                      </td>
                      <td
                        className={`py-3 px-6 text-right tabular-nums font-medium ${
                          usedPct >= 100
                            ? 'text-red-600'
                            : usedPct >= 80
                              ? 'text-amber-600'
                              : 'text-emerald-700'
                        }`}
                      >
                        {usedPct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
