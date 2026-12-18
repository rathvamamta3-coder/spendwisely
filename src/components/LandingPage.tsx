import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  FileText,
  PiggyBank,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { api, formatINR, setAuthToken } from '../lib/api';
import { googleSignIn } from '../lib/googleAuth';
import type { Language, User } from '../types';
import { BrandLogo } from './BrandLogo';
import { GoogleSignInTrustGuide } from './GoogleSignInTrustGuide';
import { InteractiveModulesSection } from './InteractiveModulesSection';

interface LandingPageProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onOpenAuth: (initialMode: 'login' | 'register') => void;
  onAuthenticated: (user: User) => void;
  notice?: string | null;
}

const SAMPLE_ENTRIES = [
  { id: 1, title: 'Hostel & Mess Tiffin', category: 'Food', method: 'UPI', app: 'Google Pay', amount: 3200, date: '14 Dec' },
  { id: 2, title: 'Reference Books & Lab Printouts', category: 'Education', method: 'Cash', app: 'Cash', amount: 1450, date: '12 Dec' },
  { id: 3, title: 'Metro & Bus Commute Pass', category: 'Transportation', method: 'UPI', app: 'PhonePe', amount: 950, date: '10 Dec' },
  { id: 4, title: 'Mobile & Wi-Fi Recharge', category: 'Bills', method: 'UPI', app: 'Paytm', amount: 799, date: '08 Dec' },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  language,
  onLanguageChange,
  onOpenAuth,
  onAuthenticated,
  notice = null,
}) => {
  const [previewMethod, setPreviewMethod] = useState<'All' | 'UPI' | 'Cash'>('All');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const isHi = language === 'hi';

  const handleDirectGoogleLogin = async () => {
    setGoogleError(null);
    setGoogleLoading(true);
    try {
      const { accessToken } = await googleSignIn();
      const res = await api.googleLogin(accessToken);
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setGoogleError(
        err instanceof Error
          ? err.message
          : isHi
            ? 'Google साइन-इन रद्द हो गया या पॉप-अप ब्लॉक है।'
            : 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const filteredPreview = useMemo(() => {
    if (previewMethod === 'All') return SAMPLE_ENTRIES;
    return SAMPLE_ENTRIES.filter((item) => item.method === previewMethod);
  }, [previewMethod]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 clean zones (Brand — 4 single-line links — 1 primary CTA) */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg">
            <BrandLogo size="sm" tone="dark" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Main Navigation">
            <a href="#features" className="hover:text-[#293345] transition-colors whitespace-nowrap shrink-0">
              {isHi ? 'सुविधाएँ' : 'Features'}
            </a>
            <a href="#modules" className="hover:text-[#293345] transition-colors whitespace-nowrap shrink-0">
              {isHi ? 'मॉड्यूल्स' : 'Modules'}
            </a>
            <a href="#security" className="hover:text-[#293345] transition-colors whitespace-nowrap shrink-0">
              {isHi ? 'सुरक्षा' : 'Security'}
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="hover:text-[#293345] transition-colors whitespace-nowrap shrink-0"
            >
              {isHi ? 'रजिस्टर' : 'Register'}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#293345] hover:bg-[#1e2636] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isHi ? 'साइन इन' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {notice && (
          <div className="max-w-7xl mx-auto px-6 pt-6">
            <div role="alert" className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
              {notice}
            </div>
          </div>
        )}

        {/* Hero Section: Balanced Proposition + Branded Ledger Showcase */}
        <section className="max-w-7xl mx-auto px-6 pt-8 pb-12 lg:pt-12 lg:pb-16">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200/80 mb-8 lg:mb-10">
            <p className="text-xs sm:text-sm font-medium text-[#293345]">
              <span>{isHi ? 'पर्सनल एक्सपेंस ट्रैकर' : 'Personal Expense & Income Tracker'}</span>
              <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
              <span className="text-slate-600">
                {isHi ? 'छात्रों, कर्मचारियों व व्यक्तिगत उपयोग के लिए' : 'Built for Students, Employees & Everyday Budgets'}
              </span>
            </p>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  !isHi ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('hi')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  isHi ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिंदी
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Hero Left: Clear Proposition */}
            <div className="lg:col-span-6 flex flex-col justify-between py-1">
              <div>
                <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-semibold tracking-tight leading-[1.08] text-slate-950 font-display [text-wrap:balance]">
                  {isHi
                    ? 'हर रुपये का स्पष्ट हिसाब, पूरी सुरक्षा और PDF रिपोर्ट के साथ।'
                    : 'Every rupee accounted for, privately inside your own ledger.'}
                </h1>
                <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  {isHi
                    ? 'कागज़ी डायरी या स्प्रेडशीट की जगह सुरक्षित डिजिटल रिकॉर्ड रखें। आय और खर्च दर्ज करें, UPI या कैश ट्रैक करें, मासिक बजट तय करें और एक क्लिक में PDF हिस्ट्री डाउनलोड करें।'
                    : 'Replace notebooks and messy spreadsheets with a structured SQLite ledger. Track income, categorize UPI and cash expenses, set monthly limits, and export clean PDF transaction histories.'}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={handleDirectGoogleLogin}
                    className="px-5 py-3 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] disabled:opacity-60 text-white rounded-lg transition-colors inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
                  >
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5"
                      aria-hidden="true"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                    <span>
                      {googleLoading
                        ? isHi
                          ? 'Google से जुड़ रहा है...'
                          : 'Connecting...'
                        : isHi
                          ? 'Google से साइन इन करें'
                          : 'Sign in with Google'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="px-5 py-3 text-sm font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <span>{isHi ? 'नया अकाउंट बनाएँ' : 'Create Free Account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {googleError && (
                  <div role="alert" className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                    {googleError}
                  </div>
                )}

                <p className="mt-4 text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="font-medium text-slate-800 hover:text-indigo-700 underline underline-offset-4"
                  >
                    {isHi ? 'ईमेल व पासवर्ड से साइन इन' : 'Sign in with email & password'}
                  </button>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <a href="#security" className="font-medium text-indigo-700 hover:underline underline-offset-4">
                    {isHi ? 'Google सुरक्षा प्रोटोकॉल देखें ↓' : 'Google sign-in steps & security ↓'}
                  </a>
                </p>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-slate-500">{isHi ? '2-स्टेप सुरक्षा' : '2-Step Verification'}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">Google / Gmail OTP</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">{isHi ? 'डेटा अलगाव' : 'Record Isolation'}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {isHi ? 'यूज़र-ID SQLite' : 'User-ID SQLite'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">{isHi ? 'रिपोर्ट फॉर्मेट' : 'History Export'}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">PDF &amp; JSON</p>
                </div>
              </div>
            </div>

            {/* Hero Right: Branded Interactive Ledger Showcase */}
            <div className="lg:col-span-6 flex flex-col">
              <div className="h-full bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
                {/* Brand Header Band Matching Uploaded Logo Background (#293345) */}
                <div className="bg-[#293345] px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <BrandLogo size="md" showText={false} tone="light" />
                    <div className="min-w-0">
                      <p className="text-xs text-slate-300">
                        {isHi ? 'इंटरैक्टिव लेजर प्रिव्यू' : 'Interactive Ledger Preview'}
                      </p>
                      <p className="text-sm sm:text-base font-semibold text-white font-display truncate">
                        {isHi ? 'दिसंबर 2026 सारांश' : 'December 2026 Snapshot'}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-white/10 rounded-lg">
                    {(['All', 'UPI', 'Cash'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setPreviewMethod(tab)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          previewMethod === tab
                            ? 'bg-white text-[#293345] shadow-xs'
                            : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Inner Preview Body */}
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
                  <div>
                    {/* 3 Snapshot Totals */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-50">
                        <p className="text-xs text-slate-500">{isHi ? 'आय' : 'Income'}</p>
                        <p className="mt-1 text-base sm:text-lg font-semibold text-emerald-700 tabular-nums font-display">
                          {formatINR(42500)}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50">
                        <p className="text-xs text-slate-500">{isHi ? 'खर्च' : 'Expenses'}</p>
                        <p className="mt-1 text-base sm:text-lg font-semibold text-slate-900 tabular-nums font-display">
                          {formatINR(9488)}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#293345] text-white">
                        <p className="text-xs text-indigo-200">{isHi ? 'शेष राशि' : 'Balance'}</p>
                        <p className="mt-1 text-base sm:text-lg font-semibold tabular-nums font-display">
                          {formatINR(33012)}
                        </p>
                      </div>
                    </div>

                    {/* Sample Filterable Rows */}
                    <div className="mt-5 divide-y divide-slate-100 border-t border-b border-slate-100">
                      {filteredPreview.map((item) => (
                        <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {item.category} · {item.app} · {item.date}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            -{formatINR(item.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quiet Security Footnote */}
                  <div className="mt-5 pt-3 flex items-center gap-2.5 text-xs text-slate-600">
                    <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
                    <p className="leading-relaxed">
                      {isHi
                        ? 'डैशबोर्ड केवल साइन इन या रजिस्ट्रेशन के बाद ही खुलता है।'
                        : 'Protected access: sign in or create an account to open your private dashboard and export PDFs.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Grid: Core Capabilities */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-14 border-t border-slate-200">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-display [text-wrap:balance]">
              {isHi ? 'व्यक्तिगत वित्त प्रबंधन के लिए व्यवस्थित कार्यप्रणाली' : 'Built for Daily Financial Clarity'}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              {isHi
                ? 'डायरी और स्प्रेडशीट की गलतियों को खत्म करें — हर एंट्री व्यवस्थित रूप से सेव होती है।'
                : 'Structured entry forms, instant filtering, budget alerts, and downloadable PDF records.'}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Wide Card 1 */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-indigo-700">
                  <Wallet className="w-5 h-5 shrink-0" />
                  <h3 className="text-lg font-semibold text-slate-900 font-display">
                    {isHi ? 'आय और खर्च का संपूर्ण लेज़र (INCOMES & EXPENSES)' : 'Unified Income & Expense Ledger'}
                  </h3>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-2xl">
                  {isHi
                    ? 'वेतन, पॉकेट मनी, फ्रीलांसिंग जैसी आय और भोजन, पढ़ाई, यात्रा, बिल व स्वास्थ्य जैसे खर्चों को अलग-अलग श्रेणियों और Google Pay, PhonePe, Paytm व Cash पेमेंट मेथड के साथ रिकॉर्ड करें।'
                    : 'Record salary, allowances, or freelancing income alongside categorized expenses across Food, Shopping, Transportation, Education, Entertainment, Bills, and Healthcare. Search, edit, or delete any entry anytime.'}
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
                <span>Google Pay · PhonePe · Paytm · Cash · Cards</span>
                <span aria-hidden="true">·</span>
                <span>{isHi ? 'तुरंत खोज और तारीख फ़िल्टर' : 'Instant search & date range filter'}</span>
              </div>
            </div>

            {/* Narrow Card 2 */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-indigo-700">
                  <FileText className="w-5 h-5 shrink-0" />
                  <h3 className="text-lg font-semibold text-slate-900 font-display">
                    {isHi ? 'PDF ट्रांज़ैक्शन हिस्ट्री' : 'PDF Transaction Statements'}
                  </h3>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  {isHi
                    ? 'फ़िल्टर किए गए खर्च, आय और संपूर्ण रिपोर्ट्स को एक क्लिक में साफ़ PDF दस्तावेज़ के रूप में डाउनलोड करें।'
                    : 'Download formatted PDF statements for your filtered expenses, income records, and combined cash-flow reports.'}
                </p>
              </div>
              <p className="mt-6 pt-4 border-t border-slate-100 text-xs font-medium text-indigo-700">
                {isHi ? 'प्रिंट और शेयर करने के लिए तैयार' : 'Print-ready A4 tables'}
              </p>
            </div>

            {/* Narrow Card 3 */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-indigo-700">
                  <PiggyBank className="w-5 h-5 shrink-0" />
                  <h3 className="text-lg font-semibold text-slate-900 font-display">
                    {isHi ? 'मासिक बजट और चेतावनी' : 'Monthly Budget Guardrails'}
                  </h3>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  {isHi
                    ? 'हर महीने के लिए खर्च सीमा तय करें। 80% और 100% खर्च पर डैशबोर्ड और नोटिफिकेशन में अलर्ट मिलता है।'
                    : 'Set a spending limit per month and receive automatic alerts at 80% and 100% utilization.'}
                </p>
              </div>
              <p className="mt-6 pt-4 border-t border-slate-100 text-xs font-medium text-indigo-700 tabular-nums">
                80% Warning · 100% Alert
              </p>
            </div>

            {/* Wide Card 4 */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-indigo-700">
                  <BarChart3 className="w-5 h-5 shrink-0" />
                  <h3 className="text-lg font-semibold text-slate-900 font-display">
                    {isHi ? 'दैनिक, साप्ताहिक, मासिक और वार्षिक रिपोर्ट्स' : 'Multi-Period Financial Reports & Charts'}
                  </h3>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-2xl">
                  {isHi
                    ? 'Chart.js द्वारा बने डोनट और बार चार्ट की मदद से समझें कि पैसा किस श्रेणी और पेमेंट मेथड पर खर्च हो रहा है और आपकी बचत दर क्या है।'
                    : 'Compare income vs expenses across daily, weekly, monthly, and yearly horizons alongside interactive category and payment-method charts and net savings rate calculations.'}
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
                <span>Daily · Weekly · Monthly · Yearly</span>
                <span aria-hidden="true">·</span>
                <span>{isHi ? 'English और हिंदी भाषा समर्थन' : 'Full English & Hindi support'}</span>
              </div>
            </div>
          </div>
        </section>

        {/* 8 Core Modules Interactive Flow Explorer */}
        <InteractiveModulesSection
          language={language}
          googleLoading={googleLoading}
          onGoogleLogin={handleDirectGoogleLogin}
          onOpenAuth={onOpenAuth}
        />

        {/* Google Sign-In Steps & Security Protocol */}
        <GoogleSignInTrustGuide
          language={language}
          variant="section"
          googleLoading={googleLoading}
          onGoogleLogin={handleDirectGoogleLogin}
        />
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" tone="dark" />
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{isHi ? 'पर्सनल एक्सपेंस ट्रैकर' : 'Personal Expense Tracker'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#features" className="hover:text-slate-900">{isHi ? 'सुविधाएँ' : 'Features'}</a>
            <a href="#modules" className="hover:text-slate-900">{isHi ? 'मॉड्यूल्स' : 'Modules'}</a>
            <a href="#security" className="hover:text-slate-900">{isHi ? 'सुरक्षा' : 'Security'}</a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="font-medium text-indigo-700 hover:underline"
            >
              {isHi ? 'साइन इन' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
