import React, { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, formatDateShort, formatINR } from '../lib/api';
import { INCOME_SOURCES, TRANSLATIONS } from '../lib/i18n';
import { exportIncomesPdf } from '../lib/pdf';
import type { IncomeRecord, Language, User } from '../types';

interface IncomeViewProps {
  user: User;
  language: Language;
  refreshTick: number;
  onChanged: () => void;
}

export const IncomeView: React.FC<IncomeViewProps> = ({
  user,
  language,
  refreshTick,
  onChanged,
}) => {
  const t = TRANSLATIONS[language];
  const isHi = language === 'hi';
  const today = new Date().toISOString().slice(0, 10);

  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit Form state (INCOMES table: source, amount, income_date)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [source, setSource] = useState<string>('Salary');
  const [customSource, setCustomSource] = useState('');
  const [amount, setAmount] = useState('');
  const [incomeDate, setIncomeDate] = useState(today);
  const [saving, setSaving] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params: Record<string, string> = {};
    if (search.trim()) params.q = search.trim();
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;

    api
      .getIncomes(params)
      .then((res) => {
        if (active) setIncomes(res.incomes);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load incomes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, fromDate, toDate, refreshTick]);

  const totalFiltered = useMemo(
    () => incomes.reduce((acc, item) => acc + item.amount, 0),
    [incomes]
  );

  const resetForm = () => {
    setEditingId(null);
    setSource('Salary');
    setCustomSource('');
    setAmount('');
    setIncomeDate(today);
  };

  const startEdit = (inc: IncomeRecord) => {
    setEditingId(inc.id);
    if ((INCOME_SOURCES as readonly string[]).includes(inc.source)) {
      setSource(inc.source);
      setCustomSource('');
    } else {
      setSource('Other');
      setCustomSource(inc.source);
    }
    setAmount(String(inc.amount));
    setIncomeDate(inc.income_date);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const finalSource = source === 'Other' && customSource.trim() ? customSource.trim() : source;
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError(isHi ? 'कृपया सही राशि दर्ज करें।' : 'Enter a valid income amount.');
      return;
    }

    setSaving(true);
    try {
      const payload = { source: finalSource, amount: numAmount, income_date: incomeDate };
      if (editingId !== null) {
        await api.updateIncome(editingId, payload);
      } else {
        await api.createIncome(payload);
      }
      resetForm();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save income.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      await api.deleteIncome(id);
      if (editingId === id) resetForm();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete income.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportPdf = () => {
    exportIncomesPdf(incomes, user);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            {t.incomeTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t.incomeSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={incomes.length === 0}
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

      {/* Add / Edit Income Form (INCOMES: source, amount, income_date) */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
            {editingId !== null
              ? isHi
                ? 'आय रिकॉर्ड बदलें'
                : 'Edit Income Entry'
              : t.addIncome}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="inc-source" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'आय का स्रोत (Source)' : 'Income Source'}
            </label>
            <select
              id="inc-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {INCOME_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {source === 'Other' && (
            <div>
              <label htmlFor="inc-custom" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isHi ? 'स्रोत का नाम' : 'Specify Source'}
              </label>
              <input
                id="inc-custom"
                type="text"
                required
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value)}
                placeholder="Scholarship / Stipend"
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label htmlFor="inc-amount" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'राशि (₹ Amount)' : 'Amount (₹)'}
            </label>
            <input
              id="inc-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="15000"
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="inc-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isHi ? 'आय की तारीख (Income Date)' : 'Income Date'}
            </label>
            <input
              id="inc-date"
              type="date"
              required
              value={incomeDate}
              onChange={(e) => setIncomeDate(e.target.value)}
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] disabled:opacity-50 text-white rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? '...' : editingId !== null ? t.save : t.addIncome}</span>
          </button>
        </div>
      </form>

      {/* Filter Bar & Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isHi ? 'स्रोत खोजें...' : 'Search income source...'}
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="px-3 py-2 text-sm tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums">
          {t.totalIncome}:{' '}
          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
            {formatINR(totalFiltered)}
          </span>{' '}
          ({incomes.length})
        </div>
      </div>

      {/* Income History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading income records...</div>
        ) : incomes.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">
              {isHi ? 'कोई आय रिकॉर्ड नहीं मिला' : 'No income records found'}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {isHi
                ? 'ऊपर दिए गए फॉर्म से अपनी पहली आय जोड़ें।'
                : 'Use the form above to record your first income entry.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5">{isHi ? 'तारीख' : 'Income Date'}</th>
                  <th className="py-2.5 px-5">{isHi ? 'स्रोत' : 'Source'}</th>
                  <th className="py-2.5 px-5 text-right">{isHi ? 'राशि' : 'Amount'}</th>
                  <th className="py-2.5 px-5 text-right">{isHi ? 'कार्रवाई' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {incomes.map((inc) => (
                  <tr
                    key={inc.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateShort(inc.income_date)}
                    </td>
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                      {inc.source}
                    </td>
                    <td className="py-3 px-5 text-right font-medium tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      +{formatINR(inc.amount)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(inc)}
                          aria-label={`Edit ${inc.source}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(inc.id)}
                          disabled={deletingId === inc.id}
                          aria-label={`Delete ${inc.source}`}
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
