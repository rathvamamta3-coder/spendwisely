import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { User } from '../types';

interface LandingPageProps {
  onOpenAuth: (initialMode: 'login' | 'register') => void;
  onAuthenticated: (user: User) => void;
  notice?: string | null;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onAuthenticated,
  notice = null,
}) => {
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(notice);
  const [imgError, setImgError] = useState(false);

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      const res = await api.demoLogin();
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch demo workspace.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones, single-line controls */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            SpendWise
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#features"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#bank-sync"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Bank Sync
            </a>
            <a
              href="#privacy"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Create Account
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {error && (
          <div className="max-w-7xl mx-auto px-6 pt-6">
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700"
            >
              {error}
            </div>
          </div>
        )}

        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-teal-700">
                Personal Finance &amp; Expense Management
              </p>
              <h1 className="mt-3 text-[clamp(2.25rem,4vw,3.75rem)] font-semibold tracking-tight leading-[1.08] text-slate-900 font-display [text-wrap:balance]">
                Track every rupee without exposing your bank credentials.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Record income, monitor Google Pay, PhonePe, Paytm, card, and cash spending, parse
                bank CSV statements safely in memory, and stay ahead of monthly budgets from one
                unified ledger.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleDemo}
                  disabled={demoLoading}
                  className="px-5 py-3 text-sm font-medium bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{demoLoading ? 'Opening Workspace...' : 'Open Live Dashboard Demo'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="px-5 py-3 text-sm font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Create Free Account
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                {!imgError ? (
                  <img
                    src="/src/assets/images/auth_editorial_finance_1797446315881.jpg"
                    alt="Minimalist financial ledger on a stone desk"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-slate-200">
                    <ShieldCheck className="w-10 h-10 text-teal-400 mb-3" />
                    <p className="text-sm font-medium">Privacy-First Personal Ledger</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Capability Proof Strip */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Account Masking</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                XXXX4512
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Only last 4 digits stored; full account numbers and IFSC codes are excluded.
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Statement Handling</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 font-display">
                Zero Disk Storage
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Bank CSV files are parsed strictly in memory and discarded after preview.
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Duplicate Protection</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 font-mono">
                SHA-256 tx_hash
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Re-uploading the same statement automatically flags and skips duplicate entries.
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Budget Thresholds</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums font-display">
                80% &amp; 100% Alerts
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Automatic banners and notifications trigger before monthly limits are crossed.
              </p>
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-12 border-t border-slate-200">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-display">
              Built for everyday UPI, cash, and bank tracking
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              Every module connects directly to your private database so income, expenses, budgets,
              and charts stay synchronized.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-teal-700">01. Multi-Method Ledger</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900 font-display">
                  Income, Expenses &amp; Unified Transaction History
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">
                  Record salary, freelancing, business revenue, and daily expenses across Google Pay,
                  PhonePe, Paytm, PayPal, Cash, Debit Card, Credit Card, and Net Banking. Filter
                  by date range, category, payment method, or source and export filtered views to
                  CSV anytime.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Google Pay</span>
                <span aria-hidden="true">·</span>
                <span>PhonePe</span>
                <span aria-hidden="true">·</span>
                <span>Paytm</span>
                <span aria-hidden="true">·</span>
                <span>Cash &amp; Cards</span>
                <span aria-hidden="true">·</span>
                <span>Net Banking</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-teal-700">02. Monthly Budget Planner</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900 font-display">
                  Live Limits &amp; Alerts
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Set monthly spending limits, compare category shares, and see remaining balance
                  update automatically as you log or import transactions.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                Example: ₹45,000 limit · 80% warning · 100% alert
              </div>
            </div>

            <div id="bank-sync" className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-teal-700">03. Tiered Bank Import</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900 font-display">
                  CSV Upload &amp; AA Sandbox
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Upload monthly bank CSV statements or test 30-day RBI Account Aggregator consent
                  sync. Review detected salary credits and edit categories before confirming import.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
                Editable preview table · Instant duplicate detection
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-teal-700">04. Reports &amp; Visual Charts</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900 font-display">
                  Daily, Weekly, Monthly &amp; Yearly Analytics
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">
                  Inspect category spending proportions, compare payment methods, track net savings
                  rate, and export summary reports with tabular financial figures.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Category Doughnut Chart</span>
                <span aria-hidden="true">·</span>
                <span>Income vs Expense Bars</span>
                <span aria-hidden="true">·</span>
                <span>Downloadable CSV Summaries</span>
              </div>
            </div>
          </div>
        </section>

        {/* Privacy Section */}
        <section id="privacy" className="max-w-7xl mx-auto px-6 py-12 border-t border-slate-200">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Lock className="w-4 h-4 text-teal-700" />
                <span>Zero-PIN, Zero-Password Banking Policy</span>
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                SpendWise never asks for your UPI PIN, net-banking password, or bank OTPs. Account
                passwords are salted and hashed on the server, every query is scoped strictly to your
                signed-in user ID, and linked bank consents can be revoked in one click from
                Settings.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-5 py-2.5 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                Sign In to SpendWise
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span className="font-medium text-slate-800">
            SpendWise — Personal Finance &amp; Expense Management
          </span>
          <div className="flex items-center gap-4">
            <a href="#features" className="hover:text-slate-800">
              Features
            </a>
            <a href="#bank-sync" className="hover:text-slate-800">
              Bank Sync
            </a>
            <a href="#privacy" className="hover:text-slate-800">
              Privacy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
