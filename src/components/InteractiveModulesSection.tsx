import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  FileText,
  KeyRound,
  Lock,
  PiggyBank,
  Search,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { formatINR } from '../lib/api';
import type { Language } from '../types';

type ModulePhase = 'all' | 'security' | 'tracking' | 'reporting';

interface ModuleItem {
  code: string;
  phase: Exclude<ModulePhase, 'all'>;
  phaseLabelEn: string;
  phaseLabelHi: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  detailEn: string;
  detailHi: string;
  metaEn: string;
  metaHi: string;
  ctaType: 'google' | 'register' | 'login';
  ctaLabelEn: string;
  ctaLabelHi: string;
}

const MODULES: ModuleItem[] = [
  {
    code: '01',
    phase: 'security',
    phaseLabelEn: 'Security & Access',
    phaseLabelHi: 'सुरक्षा व एक्सेस',
    titleEn: 'Google & Gmail Sign-Up',
    titleHi: 'Google व Gmail रजिस्ट्रेशन',
    summaryEn: 'Sign in with Google or register using full name, Gmail, and an 8+ char password.',
    summaryHi: 'Google से साइन इन करें या नाम, Gmail व पासवर्ड से अकाउंट बनाएँ।',
    detailEn:
      'Choose 1-click Google OAuth to fetch your verified name, Gmail, and photo automatically, or create a dedicated password-protected account with strong password hashing.',
    detailHi:
      '1-क्लिक Google OAuth से अपना सत्यापित नाम, Gmail और फोटो तुरंत प्राप्त करें, या मजबूत पासवर्ड सुरक्षा के साथ नया अकाउंट बनाएँ।',
    metaEn: 'Table: USERS · Auth: Google OAuth & Scrypt',
    metaHi: 'टेबल: USERS · सुरक्षा: Google OAuth व Scrypt',
    ctaType: 'google',
    ctaLabelEn: 'Try Google Sign-In',
    ctaLabelHi: 'Google से साइन इन करें',
  },
  {
    code: '02',
    phase: 'security',
    phaseLabelEn: 'Security & Access',
    phaseLabelHi: 'सुरक्षा व एक्सेस',
    titleEn: '2-Step Gmail OTP Login',
    titleHi: '2-स्टेप Gmail OTP लॉगिन',
    summaryEn: 'Verify sign-ins with Google Sign-In or a 6-digit Gmail OTP and revocable tokens.',
    summaryHi: 'Google साइन-इन या ईमेल पर 6-अंकीय OTP से लॉगिन सत्यापित करें।',
    detailEn:
      'Every password login issues a time-bound 6-digit OTP to your Gmail address before unlocking the dashboard, protecting accounts with HMAC-signed revocable sessions.',
    detailHi:
      'डैशबोर्ड खुलने से पहले आपके Gmail पर 6-अंकीय OTP भेजा जाता है और हर डिवाइस का सेशन अलग से ट्रैक होता है।',
    metaEn: 'Expiry: 5 min OTP · Revocable Session JTI',
    metaHi: 'अवधि: 5 मिनट OTP · सेशन टोकन नियंत्रण',
    ctaType: 'login',
    ctaLabelEn: 'Open Sign-In Screen',
    ctaLabelHi: 'साइन इन स्क्रीन खोलें',
  },
  {
    code: '03',
    phase: 'tracking',
    phaseLabelEn: 'Daily Ledger',
    phaseLabelHi: 'दैनिक लेज़र',
    titleEn: 'Dashboard Summary',
    titleHi: 'डैशबोर्ड सारांश',
    summaryEn: 'Live totals for income, expenses, available balance, and monthly category charts.',
    summaryHi: 'कुल आय, खर्च, शेष राशि और श्रेणी चार्ट एक जगह देखें।',
    detailEn:
      'Monitor your available balance, monthly budget utilization bar, and top spending categories in real time—strictly isolated to your signed-in user ID.',
    detailHi:
      'उपलब्ध शेष राशि, मासिक बजट प्रगति और प्रमुख खर्च श्रेणियों का विश्लेषण रीयल-टाइम में देखें।',
    metaEn: 'Scope: Strict User-ID Isolation · Live Totals',
    metaHi: 'सुरक्षा: यूज़र-ID अलगाव · लाइव गणना',
    ctaType: 'register',
    ctaLabelEn: 'Create Free Account',
    ctaLabelHi: 'नया अकाउंट बनाएँ',
  },
  {
    code: '04',
    phase: 'tracking',
    phaseLabelEn: 'Daily Ledger',
    phaseLabelHi: 'दैनिक लेज़र',
    titleEn: 'Income Management',
    titleHi: 'आय प्रबंधन (INCOMES)',
    summaryEn: 'Store income source, amount, and date cleanly inside the INCOMES table.',
    summaryHi: 'आय का स्रोत, राशि और तारीख INCOMES टेबल में सेव करें।',
    detailEn:
      'Log salary deposits, freelance payouts, scholarships, or pocket money with exact dates so your available balance always stays accurate.',
    detailHi:
      'वेतन, फ्रीलांसिंग, छात्रवृत्ति या पॉकेट मनी की राशि और तारीख दर्ज करें ताकि शेष राशि हमेशा सटीक रहे।',
    metaEn: 'Table: INCOMES · Currency: INR (₹)',
    metaHi: 'टेबल: INCOMES · मुद्रा: INR (₹)',
    ctaType: 'register',
    ctaLabelEn: 'Start Tracking Income',
    ctaLabelHi: 'आय दर्ज करना शुरू करें',
  },
  {
    code: '05',
    phase: 'tracking',
    phaseLabelEn: 'Daily Ledger',
    phaseLabelHi: 'दैनिक लेज़र',
    titleEn: 'Expense Recording',
    titleHi: 'खर्च रिकॉर्डिंग (EXPENSES)',
    summaryEn: 'Log title, amount, category, payment method (GPay, PhonePe, Cash), and date.',
    summaryHi: 'शीर्षक, राशि, श्रेणी, पेमेंट मेथड (GPay, PhonePe, Cash) दर्ज करें।',
    detailEn:
      'Record everyday spending across 8 clear categories and track whether money left via Google Pay, PhonePe, Paytm, Cash, UPI, or Card.',
    detailHi:
      'भोजन, पढ़ाई, बिल और स्वास्थ्य जैसी 8 श्रेणियों में खर्च दर्ज करें और Google Pay, PhonePe, Paytm या Cash माध्यम चुनें।',
    metaEn: 'Table: EXPENSES · 8 Categories · 9 Payment Methods',
    metaHi: 'टेबल: EXPENSES · 8 श्रेणियाँ · 9 पेमेंट मेथड',
    ctaType: 'register',
    ctaLabelEn: 'Log Your First Expense',
    ctaLabelHi: 'पहला खर्च दर्ज करें',
  },
  {
    code: '06',
    phase: 'tracking',
    phaseLabelEn: 'Daily Ledger',
    phaseLabelHi: 'दैनिक लेज़र',
    titleEn: 'Manage Expenses',
    titleHi: 'खर्च संपादन व फ़िल्टर',
    summaryEn: 'Search, filter by category or payment method, edit, and delete saved records.',
    summaryHi: 'सेव किए गए खर्च खोजें, फ़िल्टर करें, बदलें या हटाएँ।',
    detailEn:
      'Find any transaction instantly by keyword, category, payment app, or date range. Correct mistakes or remove entries with immediate balance recalculation.',
    detailHi:
      'कीवर्ड, श्रेणी, पेमेंट ऐप या तारीख से कोई भी रिकॉर्ड तुरंत खोजें और आवश्यकतानुसार एडिट या डिलीट करें।',
    metaEn: 'Actions: Search · Filter · Edit · Delete',
    metaHi: 'सुविधा: खोज · फ़िल्टर · संपादन · हटाना',
    ctaType: 'login',
    ctaLabelEn: 'Sign In to Manage Ledger',
    ctaLabelHi: 'लेज़र खोलने के लिए साइन इन करें',
  },
  {
    code: '07',
    phase: 'reporting',
    phaseLabelEn: 'Reports & Export',
    phaseLabelHi: 'रिपोर्ट्स व निर्यात',
    titleEn: 'PDF Reports & Charts',
    titleHi: 'PDF रिपोर्ट्स व चार्ट',
    summaryEn: 'Analyze daily, weekly, monthly, or yearly cash flow and download PDF history.',
    summaryHi: 'दैनिक, साप्ताहिक, मासिक रिपोर्ट देखें और PDF डाउनलोड करें।',
    detailEn:
      'Switch between Daily, Weekly, Monthly, and Yearly horizons, inspect savings rate trends, and generate clean print-ready A4 PDF transaction statements.',
    detailHi:
      'दैनिक, साप्ताहिक, मासिक और वार्षिक रिपोर्ट तुलना करें और प्रिंट-रेडी A4 PDF स्टेटमेंट एक क्लिक में डाउनलोड करें।',
    metaEn: 'Export: Print-Ready A4 PDF · Chart.js Analytics',
    metaHi: 'निर्यात: A4 PDF स्टेटमेंट · Chart.js ग्राफ़',
    ctaType: 'register',
    ctaLabelEn: 'Generate Your Reports',
    ctaLabelHi: 'रिपोर्ट्स बनाना शुरू करें',
  },
  {
    code: '08',
    phase: 'security',
    phaseLabelEn: 'Profile & Session',
    phaseLabelHi: 'प्रोफ़ाइल व सेशन',
    titleEn: 'Verified Profile & Logout',
    titleHi: 'प्रोफ़ाइल OTP व लॉगआउट',
    summaryEn: 'Sync Google profile, update details via Gmail OTP, manage sessions, and backup.',
    summaryHi: 'Google प्रोफ़ाइल सिंक करें, सेशन प्रबंधित करें और SQLite बैकअप लें।',
    detailEn:
      'Refresh your Google photo and name anytime, confirm profile edits with Gmail OTP, sign out across all active devices, or export a portable JSON backup.',
    detailHi:
      'कभी भी Google फोटो व नाम सिंक करें, सभी डिवाइस से लॉगआउट करें या अपनी पूरी हिस्ट्री का JSON बैकअप डाउनलोड करें।',
    metaEn: 'Sync: Google UserInfo · Backup: JSON Export',
    metaHi: 'सिंक: Google प्रोफ़ाइल · बैकअप: JSON निर्यात',
    ctaType: 'google',
    ctaLabelEn: 'Sign in with Google',
    ctaLabelHi: 'Google से साइन इन करें',
  },
];

const MINI_LEDGER_ROWS = [
  { id: 1, title: 'Mess Tiffin', category: 'Food', app: 'Google Pay', amount: 3200 },
  { id: 2, title: 'Lab Printouts', category: 'Education', app: 'Cash', amount: 650 },
  { id: 3, title: 'Metro Card', category: 'Transportation', app: 'PhonePe', amount: 950 },
];

const REPORT_WINDOWS = {
  Daily: { income: 1450, expense: 420 },
  Weekly: { income: 10500, expense: 3180 },
  Monthly: { income: 42500, expense: 14200 },
  Yearly: { income: 510000, expense: 168400 },
} as const;

interface InteractiveModulesSectionProps {
  language: Language;
  googleLoading: boolean;
  onGoogleLogin: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export const InteractiveModulesSection: React.FC<InteractiveModulesSectionProps> = ({
  language,
  googleLoading,
  onGoogleLogin,
  onOpenAuth,
}) => {
  const isHi = language === 'hi';
  const [phaseFilter, setPhaseFilter] = useState<ModulePhase>('all');
  const [activeCode, setActiveCode] = useState<string>('01');

  // Interactive Sandbox states per module
  const [authPreviewMode, setAuthPreviewMode] = useState<'google' | 'gmail'>('google');
  const [otpVerifiedDemo, setOtpVerifiedDemo] = useState(false);
  const [summaryWindow, setSummaryWindow] = useState<'thisMonth' | 'lastMonth'>('thisMonth');
  const [sampleIncomePreset, setSampleIncomePreset] = useState<'Salary' | 'Freelance' | 'Allowance'>('Salary');
  const [selectedPayMethod, setSelectedPayMethod] = useState<'Google Pay' | 'PhonePe' | 'Paytm' | 'Cash'>('Google Pay');
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [reportPeriod, setReportPeriod] = useState<keyof typeof REPORT_WINDOWS>('Monthly');
  const [sessionRevokedDemo, setSessionRevokedDemo] = useState(false);

  const visibleModules = useMemo(() => {
    if (phaseFilter === 'all') return MODULES;
    return MODULES.filter((m) => m.phase === phaseFilter);
  }, [phaseFilter]);

  const activeIndex = useMemo(() => {
    const idx = MODULES.findIndex((m) => m.code === activeCode);
    return idx >= 0 ? idx : 0;
  }, [activeCode]);

  const activeModule = MODULES[activeIndex];

  const handlePhaseChange = (nextPhase: ModulePhase) => {
    setPhaseFilter(nextPhase);
    if (nextPhase !== 'all') {
      const firstMatch = MODULES.find((m) => m.phase === nextPhase);
      if (firstMatch && firstMatch.phase !== activeModule.phase) {
        setActiveCode(firstMatch.code);
      }
    }
  };

  const handleStep = (direction: -1 | 1) => {
    const pool = visibleModules.length > 0 ? visibleModules : MODULES;
    const currentInPool = pool.findIndex((m) => m.code === activeModule.code);
    const nextIdx =
      currentInPool >= 0
        ? (currentInPool + direction + pool.length) % pool.length
        : 0;
    setActiveCode(pool[nextIdx].code);
  };

  const handlePrimaryCta = () => {
    if (activeModule.ctaType === 'google') {
      onGoogleLogin();
    } else {
      onOpenAuth(activeModule.ctaType);
    }
  };

  const filteredMiniRows = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    if (!q) return MINI_LEDGER_ROWS;
    return MINI_LEDGER_ROWS.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.app.toLowerCase().includes(q)
    );
  }, [ledgerQuery]);

  const renderModuleIcon = (code: string) => {
    switch (code) {
      case '01':
        return <UserCheck className="w-4 h-4 shrink-0" />;
      case '02':
        return <KeyRound className="w-4 h-4 shrink-0" />;
      case '03':
        return <BarChart3 className="w-4 h-4 shrink-0" />;
      case '04':
        return <Wallet className="w-4 h-4 shrink-0" />;
      case '05':
        return <PiggyBank className="w-4 h-4 shrink-0" />;
      case '06':
        return <Search className="w-4 h-4 shrink-0" />;
      case '07':
        return <FileText className="w-4 h-4 shrink-0" />;
      default:
        return <ShieldCheck className="w-4 h-4 shrink-0" />;
    }
  };

  const renderInteractivePreview = () => {
    switch (activeModule.code) {
      case '01':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                {isHi ? 'साइन-अप तरीका चुनें' : 'Preview Sign-Up Method'}
              </span>
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setAuthPreviewMode('google')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    authPreviewMode === 'google'
                      ? 'bg-[#293345] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Google OAuth
                </button>
                <button
                  type="button"
                  onClick={() => setAuthPreviewMode('gmail')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    authPreviewMode === 'gmail'
                      ? 'bg-[#293345] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isHi ? 'Gmail + पासवर्ड' : 'Gmail + Password'}
                </button>
              </div>
            </div>
            {authPreviewMode === 'google' ? (
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 space-y-1.5">
                <p className="font-semibold text-slate-900">
                  {isHi ? 'Google से स्वतः प्राप्त विवरण:' : 'Fetched automatically from Google:'}
                </p>
                <p className="text-slate-600">
                  {isHi
                    ? 'पूरा नाम · सत्यापित Gmail · प्रोफ़ाइल फ़ोटो · Google ID'
                    : 'Full Name · Verified Gmail · Profile Photo · Google Account ID'}
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 space-y-1.5">
                <p className="font-semibold text-slate-900">
                  {isHi ? 'ईमेल रजिस्ट्रेशन नियम:' : 'Standard Gmail Registration Checks:'}
                </p>
                <p className="text-slate-600">
                  {isHi
                    ? 'कम से कम 8 अक्षरों का पासवर्ड · Scrypt हैश · Gmail OTP सत्यापन'
                    : '8+ character password · Scrypt salted hash · Mandatory Gmail OTP verify'}
                </p>
              </div>
            )}
          </div>
        );

      case '02':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                {isHi ? 'इंटरैक्टिव 2-स्टेप OTP जांच' : 'Interactive 2-Step Verification Demo'}
              </span>
              <button
                type="button"
                onClick={() => setOtpVerifiedDemo((v) => !v)}
                className="px-3 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 transition-colors whitespace-nowrap"
              >
                {otpVerifiedDemo
                  ? isHi
                    ? 'रीसेट करें'
                    : 'Reset Check'
                  : isHi
                    ? 'OTP सत्यापन देखें'
                    : 'Simulate 6-Digit Verify'}
              </button>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono tracking-widest text-slate-900 tabular-nums">
                  {otpVerifiedDemo ? '4 8 2 9 1 0' : '• • • • • •'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {otpVerifiedDemo
                    ? isHi
                      ? 'सत्यापित: डैशबोर्ड सेशन टोकन जारी किया गया'
                      : 'Verified: revocable session token issued'
                    : isHi
                      ? 'लॉगिन के लिए Gmail पर 6-अंकीय कोड भेजा जाता है'
                      : '6-digit code sent to your Gmail before dashboard opens'}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${
                  otpVerifiedDemo ? 'text-emerald-700' : 'text-slate-600'
                }`}
              >
                {otpVerifiedDemo ? <Check className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {otpVerifiedDemo ? (isHi ? 'सत्यापित' : 'Verified') : isHi ? 'लॉक' : 'Locked'}
              </span>
            </div>
          </div>
        );

      case '03': {
        const vals =
          summaryWindow === 'thisMonth'
            ? { inc: 42500, exp: 14200 }
            : { inc: 38000, exp: 16950 };
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                {isHi ? 'मासिक तुलना देखें' : 'Switch Summary Period'}
              </span>
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSummaryWindow('thisMonth')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    summaryWindow === 'thisMonth'
                      ? 'bg-[#293345] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isHi ? 'इस माह' : 'This Month'}
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryWindow('lastMonth')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    summaryWindow === 'lastMonth'
                      ? 'bg-[#293345] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isHi ? 'पिछला माह' : 'Last Month'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <p className="text-xs text-slate-500">{isHi ? 'आय' : 'Income'}</p>
                <p className="mt-0.5 text-sm font-semibold text-emerald-700 tabular-nums">
                  {formatINR(vals.inc)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <p className="text-xs text-slate-500">{isHi ? 'खर्च' : 'Spent'}</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatINR(vals.exp)}
                </p>
              </div>
              <div className="bg-[#293345] text-white rounded-lg p-2.5">
                <p className="text-xs text-indigo-200">{isHi ? 'शेष' : 'Balance'}</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {formatINR(vals.inc - vals.exp)}
                </p>
              </div>
            </div>
          </div>
        );
      }

      case '04': {
        const amounts = { Salary: 35000, Freelance: 12500, Allowance: 6000 };
        const selectedAmt = amounts[sampleIncomePreset];
        return (
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-600">
              {isHi ? 'आय स्रोत चुनकर जोड़ प्रिव्यू देखें:' : 'Select an income source to preview balance update:'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(['Salary', 'Freelance', 'Allowance'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSampleIncomePreset(src)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    sampleIncomePreset === src
                      ? 'bg-[#293345] text-white border-[#293345]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                {sampleIncomePreset} · INCOMES
              </span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                +{formatINR(selectedAmt)}
              </span>
            </div>
          </div>
        );
      }

      case '05':
        return (
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-600">
              {isHi ? 'पेमेंट माध्यम चुनें:' : 'Select a payment method stored on each expense:'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(['Google Pay', 'PhonePe', 'Paytm', 'Cash'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setSelectedPayMethod(method)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    selectedPayMethod === method
                      ? 'bg-[#293345] text-white border-[#293345]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-700 truncate">
                {isHi ? 'किराना व टिफिन' : 'Monthly Groceries'} · Food · {selectedPayMethod}
              </span>
              <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                -{formatINR(1850)}
              </span>
            </div>
          </div>
        );

      case '06':
        return (
          <div className="space-y-2.5">
            <label className="block">
              <span className="sr-only">{isHi ? 'खर्च खोजें' : 'Search sample expenses'}</span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  placeholder={isHi ? 'खोजें (उदा. Food, Cash, Metro)...' : 'Try typing "Food", "Cash", or "Metro"...'}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-indigo-600"
                />
              </div>
            </label>
            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
              {filteredMiniRows.length > 0 ? (
                filteredMiniRows.map((row) => (
                  <div key={row.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-800 truncate">
                      {row.title} <span className="text-slate-400">· {row.category} · {row.app}</span>
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      -{formatINR(row.amount)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="px-3 py-2.5 text-xs text-slate-500">
                  {isHi ? 'कोई मिलान नहीं मिला।' : 'No matching sample entries.'}
                </p>
              )}
            </div>
          </div>
        );

      case '07': {
        const stats = REPORT_WINDOWS[reportPeriod];
        const saved = stats.income - stats.expense;
        const rate = Math.round((saved / stats.income) * 100);
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                {isHi ? 'रिपोर्ट अवधि चुनें:' : 'Report Horizon:'}
              </span>
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                {(['Daily', 'Weekly', 'Monthly', 'Yearly'] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setReportPeriod(period)}
                    className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      reportPeriod === period
                        ? 'bg-[#293345] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="text-slate-500">{isHi ? 'शुद्ध बचत' : 'Net Savings'}</p>
                <p className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                  {formatINR(saved)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">{isHi ? 'बचत दर' : 'Savings Rate'}</p>
                <p className="text-sm font-semibold text-emerald-700 tabular-nums mt-0.5">
                  {rate}%
                </p>
              </div>
            </div>
          </div>
        );
      }

      default:
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                {isHi ? 'सेशन सुरक्षा नियंत्रण' : 'Session Protection Preview'}
              </span>
              <button
                type="button"
                onClick={() => setSessionRevokedDemo((v) => !v)}
                className="px-3 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 transition-colors whitespace-nowrap"
              >
                {sessionRevokedDemo
                  ? isHi
                    ? 'सेशन बहाल करें'
                    : 'Restore Preview'
                  : isHi
                    ? 'सभी डिवाइस लॉगआउट जाँचें'
                    : 'Simulate Sign Out All'}
              </button>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-700">
              {sessionRevokedDemo
                ? isHi
                  ? 'सभी पुराने सेशन टोकन तुरंत अमान्य कर दिए गए हैं।'
                  : 'All active browser session tokens have been revoked immediately.'
                : isHi
                  ? 'Google विवरण सिंक, 2-स्टेप Gmail OTP और JSON बैकअप सक्रिय हैं।'
                  : 'Google profile sync, active session list, and portable JSON backup ready.'}
            </div>
          </div>
        );
    }
  };

  return (
    <section id="modules" className="max-w-7xl mx-auto px-6 py-14 border-t border-slate-200">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 mb-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-display [text-wrap:balance]">
            {isHi ? 'संपूर्ण 8 मॉड्यूल वर्कफ़्लो' : 'Eight Integrated Application Modules'}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            {isHi
              ? 'किसी भी मॉड्यूल पर क्लिक करके रजिस्ट्रेशन से लेकर रिपोर्ट्स और सेशन लॉगआउट तक लाइव वर्कफ़्लो देखें।'
              : 'Click any module below to explore the structured end-to-end flow from secure registration to reporting and session sign-out.'}
          </p>
        </div>

        {/* Interactive Phase Filter Bar */}
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg self-start lg:self-auto"
          role="tablist"
          aria-label={isHi ? 'मॉड्यूल चरण फ़िल्टर' : 'Filter application modules by stage'}
        >
          {(
            [
              { id: 'all', labelEn: 'All 8 Modules', labelHi: 'सभी 8 मॉड्यूल' },
              { id: 'security', labelEn: 'Security & Profile', labelHi: 'सुरक्षा व प्रोफ़ाइल' },
              { id: 'tracking', labelEn: 'Ledger & Cash Flow', labelHi: 'लेज़र व लेन-देन' },
              { id: 'reporting', labelEn: 'Reports & PDF', labelHi: 'रिपोर्ट व PDF' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={phaseFilter === tab.id}
              onClick={() => handlePhaseChange(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                phaseFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isHi ? tab.labelHi : tab.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Split Grid: Selectable Modules + Live Walkthrough Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Interactive Selectable Module Matrix */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {visibleModules.map((mod) => {
            const isSelected = mod.code === activeModule.code;
            return (
              <button
                key={mod.code}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveCode(mod.code)}
                className={`text-left rounded-xl border p-4 sm:p-5 transition-colors duration-150 flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                  isSelected
                    ? 'bg-[#293345] border-[#293345] text-white'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300 hover:bg-slate-50/80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-mono font-medium tabular-nums ${
                        isSelected ? 'text-indigo-300' : 'text-indigo-700'
                      }`}
                    >
                      {mod.code}. {isHi ? mod.phaseLabelHi : mod.phaseLabelEn}
                    </span>
                    <span className={isSelected ? 'text-indigo-200' : 'text-slate-400'}>
                      {renderModuleIcon(mod.code)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm sm:text-base font-semibold font-display">
                    {isHi ? mod.titleHi : mod.titleEn}
                  </h3>
                  <p
                    className={`mt-1.5 text-xs leading-relaxed ${
                      isSelected ? 'text-slate-200' : 'text-slate-600'
                    }`}
                  >
                    {isHi ? mod.summaryHi : mod.summaryEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Interactive Stage Inspector & Sandbox */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            {/* Inspector Header + Sequential Prev/Next Controls */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <p className="text-xs font-medium text-slate-500 tabular-nums">
                {isHi
                  ? `चरण ${activeModule.code} / 08 · ${activeModule.phaseLabelHi}`
                  : `Step ${activeModule.code} of 08 · ${activeModule.phaseLabelEn}`}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  aria-label={isHi ? 'पिछला मॉड्यूल' : 'Previous module'}
                  className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isHi ? 'पिछला' : 'Prev'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  aria-label={isHi ? 'अगला मॉड्यूल' : 'Next module'}
                  className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>{isHi ? 'अगला' : 'Next'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Active Module Description */}
            <div className="mt-5">
              <div className="flex items-center gap-2.5 text-indigo-700">
                {renderModuleIcon(activeModule.code)}
                <h3 className="text-lg font-semibold text-slate-900 font-display">
                  {activeModule.code}. {isHi ? activeModule.titleHi : activeModule.titleEn}
                </h3>
              </div>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                {isHi ? activeModule.detailHi : activeModule.detailEn}
              </p>
            </div>

            {/* Interactive Module Sandbox */}
            <div className="mt-5 p-4 rounded-xl bg-slate-50">
              {renderInteractivePreview()}
            </div>
          </div>

          {/* Metadata & Contextual Primary CTA */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <p className="text-xs text-slate-500">
              {isHi ? activeModule.metaHi : activeModule.metaEn}
            </p>
            <button
              type="button"
              disabled={activeModule.ctaType === 'google' && googleLoading}
              onClick={handlePrimaryCta}
              className="px-4 py-2.5 text-xs font-medium bg-[#293345] hover:bg-[#1e2636] disabled:opacity-60 text-white rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <span>
                {activeModule.ctaType === 'google' && googleLoading
                  ? isHi
                    ? 'जुड़ रहा है...'
                    : 'Connecting...'
                  : isHi
                    ? activeModule.ctaLabelHi
                    : activeModule.ctaLabelEn}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
