import React, { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, formatDateShort, formatINR } from '../lib/api';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, TRANSLATIONS } from '../lib/i18n';
import { exportExpensesPdf } from '../lib/pdf';
import type { ExpenseCategory, ExpenseRecord, Language, PaymentMethod, User } from '../types';

interface ExpenseViewProps {
  user: User;
  language: Language;
  refreshTick: number;
  onChanged: () => void;
}

export const ExpenseView: React.FC<ExpenseViewProps> = ({
  user,
  language,
  refreshTick,
  onChanged,
}) => {
  const t = TRANSLATIONS[language];
  const isHi = language === 'hi';
  const today = new Date().toISOString().slice(0, 10);

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit Form state (EXPENSES table: title, amount, category, payment_method, expense_date)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Google Pay');
  const [expenseDate, setExpenseDate] = useState(today);
  const [saving, setSaving] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [methodFilter, setMethodFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params: Record<string, string> = {};
    if (search.trim()) params.q = search.trim();
    if (catFilter !== 'All') params.category = catFilter;
    if (methodFilter !== 'All') params.payment_method = methodFilter;
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;

    api
      .getExpenses(params)
      .then((res) => {
        if (active) setExpenses(res.expenses);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load expenses.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, catFilter, methodFilter, fromDate, toDate, refreshTick]);

  const totalFiltered = useMemo(
    () => expenses.reduce((acc, item) => acc + item.amount, 0),
    [expenses]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAmount('');
    setCategory('Food');
    setPaymentMethod('Google Pay');
    setExpenseDate(today);
  };

  const startEdit = (exp: ExpenseRecord) => {
    setEditingId(exp.id);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setPaymentMethod(exp.payment_method);
    setExpenseDate(exp.expense_date);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError(isHi ? 'कृपया सही राशि दर्ज करें।' : 'Enter a valid expense amount.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amount: numAmount,
        category,
        payment_method: paymentMethod,
        expense_date: expenseDate,
      };
      if (editingId !== null) {
        await api.updateExpense(editingId, payload);
      } else {
        await api.createExpense(payload);
      }
      resetForm();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      await api.deleteExpense(id);
      if (editingId === id) resetForm();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete expense.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportPdf = () => {
    exportExpensesPdf(expenses, user);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            {t.expenseTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t.expenseSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={expenses.length === 0}
          className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>{t.downloadPdf}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Add / Edit Expense Form (EXPENSES: title, amount, category, payment_method, expense_date) */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
            {editingId !== null
              ? isHi
                ? 'खर्च रिकॉर्ड बदलें'
                : 'Edit Expense Entry'
              : t.addExpense}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.cancel}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="exp-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'खर्च का शीर्षक (Title)' : 'Expense Title'}
            </label>
            <input
              id="exp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isHi ? 'नाश्ता / बस पास / किताबें' : 'Campus Lunch / Bus Pass / Books'}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="exp-amount" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'राशि (₹ Amount)' : 'Amount (₹)'}
            </label>
            <input
              id="exp-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="250"
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="exp-category" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'श्रेणी (Category)' : 'Category'}
            </label>
            <select
              id="exp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-method" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'पेमेंट मेथड' : 'Payment Method'}
            </label>
            <select
              id="exp-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'तारीख (Date)' : 'Expense Date'}
            </label>
            <input
              id="exp-date"
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] disabled:opacity-50 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? '...' : editingId !== null ? t.save : t.addExpense}</span>
          </button>
        </div>
      </form>

      {/* Manage Expenses Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isHi ? 'खर्च शीर्षक या श्रेणी खोजें...' : 'Search expense title or category...'}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="All">{isHi ? 'सभी श्रेणियाँ' : 'All Categories'}</option>
            {EXPENSE_CATEGORIES.map((c) => (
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
            <option value="All">{isHi ? 'सभी पेमेंट मेथड' : 'All Payment Methods'}</option>
            {PAYMENT_METHODS.map((pm) => (
              <option key={pm} value={pm}>
                {pm}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums">
            {t.totalExpenses}:&nbsp;
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatINR(totalFiltered)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <label htmlFor="exp-from">{isHi ? 'से' : 'From'}</label>
            <input
              id="exp-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="exp-to">{isHi ? 'तक' : 'To'}</label>
            <input
              id="exp-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          {(search || catFilter !== 'All' || methodFilter !== 'All' || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCatFilter('All');
                setMethodFilter('All');
                setFromDate('');
                setToDate('');
              }}
              className="text-indigo-700 dark:text-indigo-400 font-medium hover:underline"
            >
              {isHi ? 'फ़िल्टर रीसेट करें' : 'Reset Filters'}
            </button>
          )}
        </div>
      </div>

      {/* Manage Expenses Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading expenses...</div>
        ) : expenses.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">
              {isHi ? 'कोई खर्च रिकॉर्ड नहीं मिला' : 'No expense records found'}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {isHi
                ? 'ऊपर दिए गए फॉर्म से अपना पहला खर्च दर्ज करें।'
                : 'Use the form above to record your first expense entry.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5">{isHi ? 'तारीख' : 'Expense Date'}</th>
                  <th className="py-2.5 px-5">{isHi ? 'शीर्षक' : 'Title'}</th>
                  <th className="py-2.5 px-5">{isHi ? 'श्रेणी' : 'Category'}</th>
                  <th className="py-2.5 px-5">{isHi ? 'पेमेंट मेथड' : 'Payment Method'}</th>
                  <th className="py-2.5 px-5 text-right">{isHi ? 'राशि' : 'Amount'}</th>
                  <th className="py-2.5 px-5 text-right">{isHi ? 'कार्रवाई' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {expenses.map((exp) => (
                  <tr
                    key={exp.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateShort(exp.expense_date)}
                    </td>
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                      {exp.title}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {exp.category}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {exp.payment_method}
                    </td>
                    <td className="py-3 px-5 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      -{formatINR(exp.amount)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(exp)}
                          aria-label={`Edit ${exp.title}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp.id)}
                          disabled={deletingId === exp.id}
                          aria-label={`Delete ${exp.title}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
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
