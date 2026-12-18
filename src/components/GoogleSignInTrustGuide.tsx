import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Eye,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { Language } from '../types';

interface GoogleSignInTrustGuideProps {
  language: Language;
  variant?: 'section' | 'compact';
  defaultOpen?: boolean;
  googleLoading?: boolean;
  onGoogleLogin?: () => void;
}

const SIGN_IN_STEPS = {
  en: [
    {
      num: '01',
      title: 'Select Sign in with Google',
      desc: 'Click the Sign in with Google button and choose your personal Gmail account in the Google pop-up window.',
    },
    {
      num: '02',
      title: 'If you see "Google hasn\'t verified this app"',
      desc: 'Because this web app is running on a preview testing domain, Google shows a standard notice. Click "Advanced" at the bottom-left of Google\'s pop-up.',
    },
    {
      num: '03',
      title: 'Confirm the app link',
      desc: 'Click "Go to Mamta Rathva\'s Apps (unsafe)"—this is Google\'s standard testing-mode prompt and does not share your Google password.',
    },
    {
      num: '04',
      title: 'Review permissions & Continue',
      desc: 'Verify the screen asks only for your Name, Email address, and Profile picture, then click Continue to open your isolated dashboard.',
    },
  ],
  hi: [
    {
      num: '01',
      title: 'Google से साइन इन चुनें',
      desc: '"Sign in with Google" बटन पर क्लिक करें और Google पॉप-अप विंडो में अपना Gmail अकाउंट चुनें।',
    },
    {
      num: '02',
      title: 'यदि "Google hasn\'t verified this app" दिखे',
      desc: 'चूँकि यह ऐप प्रीव्यू टेस्टिंग डोमेन पर चल रहा है, Google यह सामान्य सूचना दिखाता है। पॉप-अप में नीचे बाईं ओर "Advanced" पर क्लिक करें।',
    },
    {
      num: '03',
      title: 'ऐप लिंक की पुष्टि करें',
      desc: '"Go to Mamta Rathva\'s Apps (unsafe)" पर क्लिक करें — यह Google का मानक टेस्टिंग चरण है और आपका पासवर्ड कभी साझा नहीं होता।',
    },
    {
      num: '04',
      title: 'अनुमतियाँ जांचें और Continue करें',
      desc: 'सुनिश्चित करें कि केवल आपका नाम, ईमेल और प्रोफ़ाइल फ़ोटो ही मांगा गया है, फिर Continue पर क्लिक करके डैशबोर्ड खोलें।',
    },
  ],
};

const SECURITY_PROTOCOLS = {
  en: [
    {
      icon: 'eye',
      title: 'Identity-Only Permissions (Least Privilege)',
      desc: 'Google Sign-In only requests your Name, Verified Gmail, and Profile Photo. SpendWise never requests access to your Gmail inbox, Drive, or Contacts during sign-in.',
    },
    {
      icon: 'key',
      title: 'Server-Side Google Token Verification',
      desc: 'Your Google token is validated directly with Google\'s userinfo endpoint on the server before issuing a signed session.',
    },
    {
      icon: 'lock',
      title: 'Zero Persistent OAuth Token Storage',
      desc: 'Google OAuth access tokens remain strictly in active page memory and are never saved in browser localStorage or sessionStorage.',
    },
    {
      icon: 'db',
      title: 'Isolated Per-User Ledger & Revocable Sessions',
      desc: 'Every income, expense, and budget row is filtered by your user ID, and you can sign out all devices, export JSON backups, or delete your account anytime.',
    },
  ],
  hi: [
    {
      icon: 'eye',
      title: 'केवल पहचान की अनुमति (न्यूनतम अधिकार)',
      desc: 'Google साइन-इन केवल आपका नाम, सत्यापित Gmail और प्रोफ़ाइल फ़ोटो पढ़ता है। साइन-इन के समय आपके ईमेल इनबॉक्स, Drive या कॉन्टैक्ट्स की कोई अनुमति नहीं मांगी जाती।',
    },
    {
      icon: 'key',
      title: 'सर्वर-साइड Google टोकन सत्यापन',
      desc: 'सेशन शुरू करने से पहले सर्वर सीधे Google के आधिकारिक userinfo एंडपॉइंट से आपके टोकन की पुष्टि करता है।',
    },
    {
      icon: 'lock',
      title: 'ब्राउज़र स्टोरेज में OAuth टोकन सेव नहीं होते',
      desc: 'Google एक्सेस टोकन केवल सक्रिय पेज मेमोरी में रहता है और इसे कभी localStorage या sessionStorage में सेव नहीं किया जाता।',
    },
    {
      icon: 'db',
      title: 'यूज़र-आधारित डेटा अलगाव व सेशन नियंत्रण',
      desc: 'आपकी आय, खर्च और बजट केवल आपके यूज़र ID से जुड़े होते हैं। आप कभी भी सभी डिवाइस लॉगआउट, JSON बैकअप या अकाउंट डिलीट कर सकते हैं।',
    },
  ],
};

export const GoogleSignInTrustGuide: React.FC<GoogleSignInTrustGuideProps> = ({
  language,
  variant = 'section',
  defaultOpen = false,
  googleLoading = false,
  onGoogleLogin,
}) => {
  const isHi = language === 'hi';
  const [expanded, setExpanded] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState<'steps' | 'protocol'>('steps');

  const steps = isHi ? SIGN_IN_STEPS.hi : SIGN_IN_STEPS.en;
  const protocols = isHi ? SECURITY_PROTOCOLS.hi : SECURITY_PROTOCOLS.en;

  const renderProtocolIcon = (kind: string) => {
    switch (kind) {
      case 'eye':
        return <Eye className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />;
      case 'key':
        return <KeyRound className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />;
      case 'lock':
        return <Lock className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />;
      default:
        return <Database className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />;
    }
  };

  if (variant === 'compact') {
    return (
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-medium text-slate-800 hover:text-indigo-700 transition-colors"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
            <span className="truncate">
              {isHi
                ? 'Google "Not verified" दिखने पर साइन-इन चरण व सुरक्षा प्रोटोकॉल देखें'
                : 'Seeing "App not verified"? View sign-in steps & security protocol'}
            </span>
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {expanded && (
          <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/80 space-y-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('steps')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'steps'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isHi ? 'साइन-इन चरण (1–4)' : 'Sign-In Steps (1–4)'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('protocol')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'protocol'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isHi ? 'सुरक्षा प्रोटोकॉल' : 'Security Protocol'}
              </button>
            </div>

            {activeTab === 'steps' ? (
              <ol className="divide-y divide-slate-200/80">
                {steps.map((step) => (
                  <li key={step.num} className="py-2 first:pt-0 last:pb-0 text-xs">
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {step.num}. {step.title}
                    </p>
                    <p className="mt-0.5 text-slate-600 leading-relaxed">{step.desc}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <ul className="divide-y divide-slate-200/80">
                {protocols.map((item) => (
                  <li key={item.title} className="py-2 first:pt-0 last:pb-0 flex items-start gap-2.5 text-xs">
                    {renderProtocolIcon(item.icon)}
                    <div>
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-slate-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section id="security" className="max-w-7xl mx-auto px-6 py-14 border-t border-slate-200">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-display [text-wrap:balance]">
            {isHi ? 'Google साइन-इन चरण और सुरक्षा प्रोटोकॉल' : 'Google Sign-In Steps & Security Protocol'}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            {isHi
              ? 'प्रीव्यू मोड में Google साइन-इन के दौरान दिखने वाली सूचना को कैसे पूरा करें और आपका डेटा कैसे सुरक्षित रहता है, इसकी स्पष्ट जानकारी।'
              : 'Transparent walkthrough for signing in safely with Google—even if Google shows a preview testing notice—plus the exact security guarantees protecting your data.'}
          </p>
        </div>

        {onGoogleLogin && (
          <button
            type="button"
            disabled={googleLoading}
            onClick={onGoogleLogin}
            className="px-4 py-2.5 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] disabled:opacity-60 text-white rounded-lg transition-colors self-start lg:self-auto whitespace-nowrap shrink-0"
          >
            {googleLoading
              ? isHi
                ? 'Google से जुड़ रहा है...'
                : 'Connecting to Google...'
              : isHi
                ? 'Google से साइन इन करें'
                : 'Continue with Google'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Step-by-step Google Verification Prompt Guide */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-slate-100">
              <p className="text-xs font-medium text-indigo-700">
                {isHi ? 'Google OAuth प्रीव्यू गाइड' : 'Google OAuth Sign-In Walkthrough'}
              </p>
              <h3 className="mt-1 text-lg font-semibold text-slate-900 font-display">
                {isHi
                  ? 'यदि "Google hasn\'t verified this app" दिखे तो यह 4 चरण अपनाएँ'
                  : '4 Steps When Google Shows "This app isn\'t verified"'}
              </h3>
            </div>

            <ol className="mt-4 divide-y divide-slate-100">
              {steps.map((step) => (
                <li key={step.num} className="py-3.5 first:pt-1 last:pb-1 flex items-start gap-3.5">
                  <span className="text-xs font-mono font-semibold text-indigo-700 tabular-nums pt-0.5 shrink-0">
                    {step.num}.
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{step.title}</p>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {isHi ? 'मांगी गई जानकारी: केवल नाम, ईमेल और फ़ोटो' : 'Requested: Name, Email & Photo only'}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{isHi ? 'Google पासवर्ड कभी साझा नहीं होता' : 'Google password is never shared'}</span>
          </div>
        </div>

        {/* Right: Trust & Security Protocol Architecture */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-slate-100">
              <p className="text-xs font-medium text-indigo-700">
                {isHi ? 'डेटा सुरक्षा और गोपनीयता मानक' : 'Privacy & Session Architecture'}
              </p>
              <h3 className="mt-1 text-lg font-semibold text-slate-900 font-display">
                {isHi ? 'SpendWise सुरक्षा प्रोटोकॉल' : 'SpendWise Security Protocol'}
              </h3>
            </div>

            <ul className="mt-4 divide-y divide-slate-100">
              {protocols.map((item) => (
                <li key={item.title} className="py-3.5 first:pt-1 last:pb-1 flex items-start gap-3">
                  {renderProtocolIcon(item.icon)}
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span>{isHi ? 'इमेज URL: केवल HTTPS' : 'Photo URLs: HTTPS verified'}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{isHi ? 'सेशन नियंत्रण: सभी डिवाइस लॉगआउट उपलब्ध' : 'Sessions: Instant 1-click revoke'}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
