import React, { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Landmark, Lock, ShieldCheck, Upload } from 'lucide-react';
import { api, formatDateShort, formatINR } from '../lib/api';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from './TransactionModal';
import type { ParsedPreviewRow, PaymentMethod, TransactionCategory, TransactionType } from '../types';

const BANKS = [
  'HDFC Bank',
  'State Bank of India',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Yes Bank',
  'Other Bank',
];

interface BankImportViewProps {
  onImportSuccess: () => void;
}

export const BankImportView: React.FC<BankImportViewProps> = ({ onImportSuccess }) => {
  const [tier, setTier] = useState<'csv' | 'aa'>('csv');

  // Shared metadata
  const [bankName, setBankName] = useState('HDFC Bank');
  const [last4, setLast4] = useState('');

  // Tier 1 CSV state
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);

  // Tier 2 AA state
  const [mobile, setMobile] = useState('');
  const [aaStep, setAaStep] = useState<'form' | 'consent'>('form');
  const [consentHandle, setConsentHandle] = useState<string | null>(null);
  const [aaOtp, setAaOtp] = useState('');
  const [aaLoading, setAaLoading] = useState(false);

  // Preview state
  const [previewRows, setPreviewRows] = useState<ParsedPreviewRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewMeta, setPreviewMeta] = useState<{
    bank_name: string;
    masked_number: string;
    sync_type: 'CSV' | 'AA';
    consent_handle?: string | null;
  } | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const applyPreviewResult = (
    rows: ParsedPreviewRow[],
    meta: {
      bank_name: string;
      masked_number: string;
      sync_type: 'CSV' | 'AA';
      consent_handle?: string | null;
    }
  ) => {
    setPreviewRows(rows);
    setPreviewMeta(meta);
    const nonDuplicateIds = new Set(rows.filter((r) => !r.isDuplicate).map((r) => r.temp_id));
    setSelectedIds(nonDuplicateIds);
  };

  const handleCsvPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!/^\d{4}$/.test(last4.trim())) {
      setError('Enter the last 4 digits of your account (e.g. 4512) for safe masking.');
      return;
    }
    if (!file) {
      setError('Select a bank statement .csv file to parse.');
      return;
    }

    setParsing(true);
    try {
      const fd = new FormData();
      fd.append('bank_name', bankName);
      fd.append('last4', last4.trim());
      fd.append('file', file);
      const res = await api.previewCsvImport(fd);
      applyPreviewResult(res.rows, {
        bank_name: res.bank_name,
        masked_number: res.masked_number,
        sync_type: 'CSV',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse CSV statement.');
    } finally {
      setParsing(false);
    }
  };

  const handleInitiateAA = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setAaLoading(true);
    try {
      const res = await api.initiateAA({
        bank_name: bankName,
        last4: last4.trim(),
        mobile: mobile.trim(),
      });
      setConsentHandle(res.consent_handle);
      setAaStep('consent');
      setAaOtp('123456');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate Account Aggregator consent.');
    } finally {
      setAaLoading(false);
    }
  };

  const handleApproveAA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentHandle) return;
    setError(null);
    setAaLoading(true);
    try {
      const res = await api.fetchAA({
        bank_name: bankName,
        last4: last4.trim(),
        otp: aaOtp.trim(),
        consent_handle: consentHandle,
      });
      applyPreviewResult(res.rows, {
        bank_name: res.bank_name,
        masked_number: res.masked_number,
        sync_type: 'AA',
        consent_handle: res.consent_handle,
      });
      setAaStep('form');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setAaLoading(false);
    }
  };

  const updateRowField = <K extends keyof ParsedPreviewRow>(
    tempId: string,
    field: K,
    value: ParsedPreviewRow[K]
  ) => {
    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.temp_id !== tempId) return row;
        const next = { ...row, [field]: value };
        if (field === 'type') {
          next.category = value === 'Income' ? 'Salary' : 'Other';
        }
        return next;
      })
    );
  };

  const toggleSelect = (tempId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(tempId)) next.delete(tempId);
      else next.add(tempId);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (!previewMeta) return;
    const rowsToImport = previewRows.filter((r) => selectedIds.has(r.temp_id));
    if (rowsToImport.length === 0) {
      setError('Select at least one non-duplicate transaction to import.');
      return;
    }

    setConfirming(true);
    setError(null);
    try {
      const res = await api.confirmImport({
        bank_name: previewMeta.bank_name,
        masked_number: previewMeta.masked_number,
        sync_type: previewMeta.sync_type,
        consent_handle: previewMeta.consent_handle,
        rows: rowsToImport,
      });
      setSuccessMsg(
        `Imported ${res.imported_count} transactions into ${previewMeta.bank_name} (${previewMeta.masked_number}).${
          res.skipped_duplicates > 0 ? ` ${res.skipped_duplicates} duplicate entries skipped.` : ''
        }`
      );
      setPreviewRows([]);
      setPreviewMeta(null);
      setFile(null);
      onImportSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm import.');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Bank Import & Sync
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Parse CSV statements in memory or sync read-only transactions via RBI Account Aggregator.
          </p>
        </div>

        <a
          href="/api/import/sample-csv"
          download="spendwise-sample-statement.csv"
          className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>Download Sample CSV</span>
        </a>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setTier('csv');
            setError(null);
          }}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
            tier === 'csv'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>CSV Statement Upload (Tier 1)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTier('aa');
            setError(null);
          }}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
            tier === 'aa'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Landmark className="w-4 h-4" />
          <span>Account Aggregator Sync (Tier 2)</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-800 flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Tier 1: CSV Upload Card */}
      {tier === 'csv' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCsvPreview}
            className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                Upload Monthly Bank Statement (.csv)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Only Date, Description/Narration, Debit, and Credit are extracted. Customer IDs, IFSC
                codes, and addresses are discarded immediately.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="csv-bank" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Bank Name
                </label>
                <select
                  id="csv-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="csv-last4" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Account Last 4 Digits Only
                </label>
                <input
                  id="csv-last4"
                  type="text"
                  maxLength={4}
                  pattern="\d{4}"
                  required
                  value={last4}
                  onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4512"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="csv-file" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Statement File (.csv)
              </label>
              <label
                htmlFor="csv-file"
                className="flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-center"
              >
                <Upload className="w-6 h-6 text-slate-400 mb-2" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {file ? file.name : 'Choose a CSV bank statement'}
                </span>
                <span className="text-xs text-slate-500 mt-1">
                  Processed strictly in memory · Never written to disk
                </span>
                <input
                  id="csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={parsing}
                className="px-5 py-2.5 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {parsing ? 'Parsing Statement...' : 'Parse & Preview Transactions'}
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Privacy-First Safeguards</span>
            </div>
            <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <li>
                <strong className="text-slate-900 dark:text-slate-200">Masked Storage:</strong> Only{' '}
                <span className="font-mono">XXXX{last4 || '4512'}</span> is stored so you recognize the
                bank without exposing account numbers.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-200">Zero Disk Retention:</strong>{' '}
                Your CSV is parsed in RAM and discarded immediately after preview generation.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-200">Duplicate Protection:</strong>{' '}
                Every row receives a SHA-256 fingerprint (<span className="font-mono">tx_hash</span>) of
                date, amount, and description.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-200">Auto-Categorization:</strong>{' '}
                Detects Salary/NEFT credits, Swiggy/Zomato food orders, and UPI apps automatically.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Tier 2: RBI Account Aggregator Flow */}
      {tier === 'aa' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            {aaStep === 'form' ? (
              <form onSubmit={handleInitiateAA} className="space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                    Connect Bank via RBI Account Aggregator (Sandbox)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Request read-only 30-day transaction access through an RBI-regulated consent
                    screen. You can revoke access anytime in Settings.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="aa-bank" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Bank
                    </label>
                    <select
                      id="aa-bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="aa-last4" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Last 4 Digits
                    </label>
                    <input
                      id="aa-last4"
                      type="text"
                      maxLength={4}
                      required
                      value={last4}
                      onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="8821"
                      className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="aa-mobile" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Bank-Linked Mobile
                    </label>
                    <input
                      id="aa-mobile"
                      type="tel"
                      maxLength={10}
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9876543210"
                      className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>SpendWise never sees your net-banking password or UPI PIN</span>
                  </span>
                  <button
                    type="submit"
                    disabled={aaLoading}
                    className="px-5 py-2.5 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    {aaLoading ? 'Creating Consent...' : 'Connect Bank'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleApproveAA} className="space-y-5">
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    RBI Account Aggregator Consent Screen (Sandbox)
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    Approve 30-Day Read-Only Access for {bankName} (XXXX{last4})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Consent Handle: <span className="font-mono">{consentHandle}</span> · Purpose:
                    Personal Expense Tracking · Sandbox Demo OTP:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      123456
                    </span>
                  </p>
                </div>

                <div className="max-w-xs">
                  <label htmlFor="aa-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Enter 6-Digit Consent OTP
                  </label>
                  <input
                    id="aa-otp"
                    type="text"
                    maxLength={6}
                    required
                    value={aaOtp}
                    onChange={(e) => setAaOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full px-3.5 py-2 text-sm font-mono tracking-widest border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAaStep('form')}
                    className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={aaLoading}
                    className="px-5 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-600 text-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    {aaLoading ? 'Fetching Statement...' : 'Approve & Fetch 30 Days'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3 text-xs text-slate-600 dark:text-slate-400">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              How Account Aggregator Protects You
            </h3>
            <p>1. Read-only consent request covers only the last 30 days of statement entries.</p>
            <p>2. OTP approval occurs on the AA consent interface — never stored in SpendWise.</p>
            <p>3. Fetched rows pass through the exact same tx_hash deduplication & review table.</p>
            <p>4. Revoke bank access in one click anytime from Profile & Settings.</p>
          </div>
        </div>
      )}

      {/* Preview & Review Table */}
      {previewRows.length > 0 && previewMeta && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                Review Extracted Transactions — {previewMeta.bank_name} ({previewMeta.masked_number})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {previewRows.length} rows detected ·{' '}
                {previewRows.filter((r) => r.isDuplicate).length} duplicate(s) flagged ·{' '}
                {selectedIds.size} selected to import
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPreviewRows([]);
                  setPreviewMeta(null);
                }}
                className="px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Discard Preview
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={confirming || selectedIds.size === 0}
                className="px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {confirming ? 'Importing...' : `Confirm & Import (${selectedIds.size})`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Import</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {previewRows.map((row) => {
                  const categories = row.type === 'Income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
                  return (
                    <tr
                      key={row.temp_id}
                      className={row.isDuplicate ? 'opacity-60 bg-slate-50/70 dark:bg-slate-950/40' : ''}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(row.temp_id)}
                          disabled={row.isDuplicate}
                          onChange={() => toggleSelect(row.temp_id)}
                          aria-label={`Select ${row.description}`}
                          className="w-4 h-4 accent-teal-700"
                        />
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateShort(row.date)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {row.description}
                        </div>
                        <div className="text-xs mt-0.5 flex items-center gap-2">
                          {row.isDuplicate && (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Duplicate entry already in ledger (tx_hash match)
                            </span>
                          )}
                          {!row.isDuplicate && row.isLikelySalary && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Salary / recurring credit detected
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={row.type}
                          disabled={row.isDuplicate}
                          onChange={(e) =>
                            updateRowField(row.temp_id, 'type', e.target.value as TransactionType)
                          }
                          className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="Income">Income</option>
                          <option value="Expense">Expense</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={row.category}
                          disabled={row.isDuplicate}
                          onChange={(e) =>
                            updateRowField(
                              row.temp_id,
                              'category',
                              e.target.value as TransactionCategory
                            )
                          }
                          className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {categories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={row.payment_method}
                          disabled={row.isDuplicate}
                          onChange={(e) =>
                            updateRowField(
                              row.temp_id,
                              'payment_method',
                              e.target.value as PaymentMethod
                            )
                          }
                          className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {pm}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-medium tabular-nums whitespace-nowrap ${
                          row.type === 'Income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {row.type === 'Income' ? '+' : '-'}
                        {formatINR(row.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
