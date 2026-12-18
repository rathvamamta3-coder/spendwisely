import React, { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, formatDateShort, formatINR } from '../lib/api';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from './TransactionModal';
import type { Transaction, TransactionType } from '../types';

interface LedgerViewProps {
  mode: 'income' | 'expenses' | 'transactions';
  refreshTick: number;
  onAddNew: (type: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onChanged: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  mode,
  refreshTick,
  onAddNew,
  onEdit,
  onChanged,
}) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Income' | 'Expense'>(
    mode === 'income' ? 'Income' : mode === 'expenses' ? 'Expense' : 'All'
  );
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [methodFilter, setMethodFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    setTypeFilter(mode === 'income' ? 'Income' : mode === 'expenses' ? 'Expense' : 'All');
    setCategoryFilter('All');
  }, [mode]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params: Record<string, string> = {};
    if (typeFilter !== 'All') params.type = typeFilter;
    if (categoryFilter !== 'All') params.category = categoryFilter;
    if (methodFilter !== 'All') params.payment_method = methodFilter;
    if (sourceFilter !== 'All') params.source = sourceFilter;
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;
    if (search.trim()) params.q = search.trim();

    api
      .getTransactions(params)
      .then((res) => {
        if (active) setTransactions(res.transactions);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load records.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [typeFilter, categoryFilter, methodFilter, sourceFilter, fromDate, toDate, search, refreshTick]);

  const summary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    const byCategory = new Map<string, number>();

    for (const tx of transactions) {
      if (tx.type === 'Income') income += tx.amount;
      else expenses += tx.amount;
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + tx.amount);
    }

    let topCategory = '—';
    let topVal = 0;
    for (const [cat, val] of byCategory.entries()) {
      if (val > topVal) {
        topVal = val;
        topCategory = cat;
      }
    }
    return { income, expenses, count: transactions.length, topCategory, topVal };
  }, [transactions]);

  const availableCategories = useMemo(() => {
    if (typeFilter === 'Income') return INCOME_CATEGORIES;
    if (typeFilter === 'Expense') return EXPENSE_CATEGORIES;
    return Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]));
  }, [typeFilter]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await api.deleteTransaction(id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete entry.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Description', 'Category', 'Payment Method', 'Source', 'Account', 'Amount'];
    const lines = [
      header.join(','),
      ...transactions.map((t) =>
        [
          t.date,
          t.type,
          `"${t.description.replace(/"/g, '""')}"`,
          t.category,
          t.payment_method,
          t.source,
          t.masked_number ?? '',
          t.amount.toFixed(2),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `spendwise-${mode}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const title =
    mode === 'income'
      ? 'Income Management'
      : mode === 'expenses'
        ? 'Expense Management'
        : 'All Transactions';

  const subtitle =
    mode === 'income'
      ? 'Track salary, freelancing, business revenue, and investment payouts.'
      : mode === 'expenses'
        ? 'Monitor daily spending across UPI apps, cards, cash, and bank transfers.'
        : 'Unified history of manual entries, CSV imports, and Account Aggregator syncs.';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            {title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={transactions.length === 0}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onAddNew(mode === 'income' ? 'Income' : 'Expense')}
            className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{mode === 'income' ? 'Add Income' : mode === 'expenses' ? 'Add Expense' : 'Add Entry'}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {mode === 'income'
              ? 'Filtered Total Income'
              : mode === 'expenses'
                ? 'Filtered Total Expenses'
                : 'Net Filtered Cash Flow'}
          </p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
            {mode === 'income'
              ? formatINR(summary.income)
              : mode === 'expenses'
                ? formatINR(summary.expenses)
                : formatINR(summary.income - summary.expenses)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Matching Records</p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
            {summary.count}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {mode === 'income' ? 'Top Income Source' : 'Highest Category'}
          </p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-display">
            {summary.topCategory}
            {summary.topVal > 0 ? ` (${formatINR(summary.topVal)})` : ''}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description or category..."
              aria-label="Search transactions"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          {mode === 'transactions' && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'All' | 'Income' | 'Expense')}
              aria-label="Filter by type"
              className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Types</option>
              <option value="Income">Income Only</option>
              <option value="Expense">Expenses Only</option>
            </select>
          )}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="All">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by payment method"
            className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="All">All Payment Methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {mode !== 'transactions' && (
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Filter by source"
              className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Sources</option>
              <option value="Manual">Manual Entry</option>
              <option value="CSV">CSV Statement</option>
              <option value="AA">Account Aggregator</option>
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <label htmlFor="filter-from">From</label>
            <input
              id="filter-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="filter-to">To</label>
            <input
              id="filter-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          {(search || categoryFilter !== 'All' || methodFilter !== 'All' || sourceFilter !== 'All' || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('All');
                setMethodFilter('All');
                setSourceFilter('All');
                setFromDate('');
                setToDate('');
              }}
              className="text-teal-700 dark:text-teal-400 font-medium hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Transactions Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-10 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">
              No matching records found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Adjust your filters or add a new {mode === 'income' ? 'income' : 'transaction'} entry.
            </p>
            <button
              type="button"
              onClick={() => onAddNew(mode === 'income' ? 'Income' : 'Expense')}
              className="mt-4 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              Log First Entry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5">Date</th>
                  <th className="py-2.5 px-5">Description</th>
                  <th className="py-2.5 px-5">Category</th>
                  <th className="py-2.5 px-5">Payment Method</th>
                  <th className="py-2.5 px-5">Source</th>
                  <th className="py-2.5 px-5 text-right">Amount</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateShort(tx.date)}
                    </td>
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                      {tx.description}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.payment_method}
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {tx.source}
                      {tx.masked_number ? ` · ${tx.masked_number}` : ''}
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
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          aria-label={`Edit ${tx.description}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tx.id)}
                          disabled={deletingId === tx.id}
                          aria-label={`Delete ${tx.description}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
