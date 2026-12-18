import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { getGoogleAccessToken, googleSignIn } from '../lib/googleAuth';
import type { Language, OtpChallengeResponse, User } from '../types';
import { BrandLogo } from './BrandLogo';
import { GoogleSignInTrustGuide } from './GoogleSignInTrustGuide';

interface AuthViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onAuthenticated: (user: User) => void;
  notice?: string | null;
  initialMode?: 'login' | 'register';
  onBackToHome?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  language,
  onLanguageChange,
  onAuthenticated,
  notice = null,
  initialMode = 'login',
  onBackToHome,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [enable2fa, setEnable2fa] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleGuideAutoOpen, setGoogleGuideAutoOpen] = useState(false);

  const isHi = language === 'hi';

  const hasMinLen = password.length >= 8;
  const hasLetterAndNum = /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleGoogleLogin = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const { accessToken } = await googleSignIn();
      const res = await api.googleLogin(accessToken);
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isHi
            ? 'Google साइन-इन रद्द हो गया या पॉप-अप ब्लॉक है। कृपया पॉप-अप की अनुमति दें।'
            : 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.';
      setError(msg);
      setGoogleGuideAutoOpen(true);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (!hasMinLen || !hasLetterAndNum) {
        setError(
          isHi
            ? 'पासवर्ड कम से कम 8 अक्षर का हो और उसमें कम से कम एक अक्षर व एक संख्या हो।'
            : 'Password must be at least 8 characters and include a letter and a number.'
        );
        return;
      }
    }

    setLoading(true);
    try {
      const gmailToken = getGoogleAccessToken();
      const res =
        mode === 'register'
          ? await api.register({
              name,
              email,
              password,
              enable_2fa: enable2fa,
              gmail_access_token: gmailToken,
            })
          : await api.login({ email, password, gmail_access_token: gmailToken });

      if (res.requires_otp && res.challenge_token) {
        setOtpChallenge(res);
        setOtpCode('');
        setResendCooldown(30);
      } else if (res.token && res.user) {
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge?.challenge_token) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.verifyAuthOtp({
        challenge_token: otpChallenge.challenge_token,
        otp: otpCode,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallenge?.challenge_token || resendCooldown > 0) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.resendAuthOtp(otpChallenge.challenge_token, getGoogleAccessToken());
      setOtpChallenge((prev) => ({ ...prev, ...res }));
      setOtpCode('');
      setResendCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Left Branded Column Matching Uploaded Logo Background (#293345) */}
      <div className="lg:w-1/2 bg-[#293345] text-slate-100 p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 max-w-lg">
          <div className="flex items-center justify-between gap-4">
            <BrandLogo size="sm" tone="light" />
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onLanguageChange(isHi ? 'en' : 'hi')}
                className="text-xs font-medium text-indigo-200 hover:text-white whitespace-nowrap"
              >
                {isHi ? 'English' : 'हिंदी'}
              </button>
              {onBackToHome && (
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="text-xs font-medium text-slate-300 hover:text-white underline underline-offset-4 whitespace-nowrap"
                >
                  {isHi ? 'होम पेज पर जाएँ' : 'Back to Home'}
                </button>
              )}
            </div>
          </div>
          <h1 className="mt-10 text-3xl lg:text-4xl font-semibold tracking-tight leading-tight text-white font-display [text-wrap:balance]">
            {isHi
              ? 'Gmail और 2-स्टेप ईमेल OTP सुरक्षा के साथ अपना व्यक्तिगत लेज़र संभालें।'
              : 'Track your daily income and expenses with Gmail sign-in & 2-step email OTP.'}
          </h1>
          <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-md">
            {isHi
              ? 'Google अकाउंट से तुरंत साइन इन करें या ईमेल पर 6-अंकीय OTP सत्यापन और यूज़र-आधारित SQLite डेटा सुरक्षा का उपयोग करें।'
              : 'Authenticate directly with your Google / Gmail account or use salted scrypt credentials with 6-digit Gmail OTP verification.'}
          </p>
        </div>

        <div className="relative z-10 mt-10">
          <div className="rounded-2xl border border-white/10 bg-[#1e2636]/75 p-8 max-w-md flex flex-col items-center text-center">
            <BrandLogo size="xl" showText={false} tone="light" />
            <p className="mt-5 text-2xl font-bold tracking-tight text-white font-display">
              SpendWise
            </p>
            <p className="mt-1.5 text-sm text-slate-300 max-w-xs">
              {isHi
                ? 'पर्सनल एक्सपेंस और इनकम ट्रैकर · सुरक्षित PDF रिपोर्ट्स'
                : 'Personal Expense & Income Tracker · Private Ledger & PDF Reports'}
            </p>
            <div className="mt-6 pt-5 border-t border-white/10 w-full flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-indigo-200/90">
              <span>Google Sign-In</span>
              <span aria-hidden="true">·</span>
              <span>2-Step Gmail OTP</span>
              <span aria-hidden="true">·</span>
              <span>PDF &amp; JSON</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md space-y-3">
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-indigo-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isHi ? 'वापस होम पेज पर जाएँ' : 'Back to Home'}</span>
            </button>
          )}

          <div className="w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            {!otpChallenge ? (
              <>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isHi ? 'साइन इन' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isHi ? 'नया अकाउंट' : 'Create Account'}
                  </button>
                </div>

                <h2 className="text-xl font-semibold text-slate-900 font-display">
                  {mode === 'login'
                    ? isHi
                      ? 'अपने अकाउंट में लॉगिन करें'
                      : 'Sign in to your ledger'
                    : isHi
                      ? 'नया SpendWise अकाउंट बनाएँ'
                      : 'Create your SpendWise account'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {mode === 'login'
                    ? isHi
                      ? 'अपने Gmail से तुरंत साइन इन करें या ईमेल और पासवर्ड दर्ज करें।'
                      : 'Continue directly with your Google / Gmail account or verify with email OTP.'
                    : isHi
                      ? 'Gmail से एक क्लिक में शुरू करें या पूरा नाम, ईमेल और पासवर्ड दर्ज करें।'
                      : 'Sign in directly with Google / Gmail or register with your full name and email.'}
                </p>

                {(error || notice) && (
                  <div
                    role="alert"
                    className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700"
                  >
                    {error || notice}
                  </div>
                )}

                {/* Official Sign in with Google (Gmail) Button */}
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleLoading || loading}
                    className="w-full h-11 px-4 bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 border border-slate-300 rounded-lg text-sm font-medium text-slate-800 transition-colors flex items-center justify-center gap-3 shadow-2xs"
                  >
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="w-5 h-5 shrink-0"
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
                    <span className="whitespace-nowrap">
                      {googleLoading
                        ? isHi
                          ? 'Google से जुड़ रहा है...'
                          : 'Connecting to Google...'
                        : isHi
                          ? 'Gmail (Google) से साइन इन करें'
                          : 'Sign in with Google'}
                    </span>
                  </button>
                  <p className="mt-2 text-xs text-slate-500 text-center">
                    {isHi
                      ? 'केवल नाम, सत्यापित Gmail और फ़ोटो पढ़ता है · ईमेल इनबॉक्स या पासवर्ड कभी साझा नहीं होता'
                      : 'Reads Name, Verified Gmail & Photo only · Never accesses inbox or password'}
                  </p>
                  <GoogleSignInTrustGuide
                    key={googleGuideAutoOpen ? 'open' : 'default'}
                    language={language}
                    variant="compact"
                    defaultOpen={googleGuideAutoOpen}
                  />
                </div>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                    {isHi ? 'या ईमेल और पासवर्ड से' : 'or with Gmail & password'}
                  </span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <form onSubmit={handleStep1Submit} className="space-y-4">
                  {mode === 'register' && (
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        {isHi ? 'पूरा नाम' : 'Full Name'}
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Rathva Mamta B."
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {isHi ? 'Gmail / ईमेल पता (OTP के लिए)' : 'Gmail / Email Address (for OTP)'}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      maxLength={160}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {isHi ? 'पासवर्ड' : 'Password'}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 8 : 1}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'register'
                            ? isHi
                              ? 'कम से कम 8 अक्षर और संख्या'
                              : 'At least 8 characters with a number'
                            : isHi
                              ? 'अपना पासवर्ड दर्ज करें'
                              : 'Enter your password'
                        }
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {mode === 'register' && (
                      <div className="mt-2 space-y-1 text-xs">
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasMinLen ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{isHi ? 'कम से कम 8 अक्षर' : 'At least 8 characters'}</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasLetterAndNum ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isHi
                              ? 'कम से कम 1 अक्षर (A-Z) और 1 संख्या (0-9)'
                              : 'Includes at least 1 letter and 1 number'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {mode === 'register' && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={enable2fa}
                        onChange={(e) => setEnable2fa(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                      />
                      <span>
                        {isHi
                          ? 'हर साइन-इन और प्रोफ़ाइल अपडेट पर 2-स्टेप Gmail OTP सत्यापन चालू रखें'
                          : 'Keep 2-Step Gmail OTP verification enabled for password sign-in and profile updates'}
                      </span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full py-2.5 px-4 bg-[#293345] hover:bg-[#1e2636] disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>
                      {loading
                        ? isHi
                          ? 'प्रतीक्षा करें...'
                          : 'Please wait...'
                        : mode === 'login'
                          ? isHi
                            ? 'आगे बढ़ें'
                            : 'Continue'
                          : isHi
                            ? 'Gmail OTP भेजें'
                            : 'Send Gmail OTP'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              /* Step 2: 6-Digit Gmail OTP Verification */
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-indigo-700 mb-2">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>
                    {isHi ? 'चरण 2 / 2 · Gmail OTP सत्यापन' : 'Step 2 of 2 · Gmail OTP Verification'}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900 font-display">
                  {otpChallenge.purpose === 'register_verify'
                    ? isHi
                      ? 'अपना Gmail पता सत्यापित करें'
                      : 'Verify your Gmail address'
                    : isHi
                      ? '2-स्टेप Gmail OTP दर्ज करें'
                      : 'Enter 2-Step Gmail OTP'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {otpChallenge.delivery_mode === 'gmail_api' || otpChallenge.delivery_mode === 'smtp'
                    ? isHi
                      ? `हमने ${otpChallenge.masked_email} पर 6-अंकीय सत्यापन कोड भेजा है (5 मिनट के लिए मान्य)।`
                      : `A 6-digit verification code was sent to ${otpChallenge.masked_email} (valid for 5 minutes).`
                    : isHi
                      ? `${otpChallenge.masked_email} के लिए नीचे दिया गया 6-अंकीय सत्यापन कोड दर्ज करें (5 मिनट के लिए मान्य)।`
                      : `Enter the 6-digit verification code below for ${otpChallenge.masked_email} (valid for 5 minutes).`}
                </p>

                {otpChallenge.preview_otp && (
                  <div className="mt-4 p-3.5 rounded-lg border border-indigo-200 bg-indigo-50/70 text-xs text-indigo-700 space-y-2">
                    <p className="leading-relaxed">
                      {isHi
                        ? 'ईमेल पासवर्ड लॉगिन के लिए अभी SMTP मेलर सेट नहीं है। ऊपर "Gmail (Google) से साइन इन करें" सीधे Google से लॉगिन करता है, या अभी सत्यापन पूरा करने के लिए यह कोड भरें:'
                        : 'No SMTP mail sender is configured for password-only login yet (use "Sign in with Google" above for direct Gmail auth, or use this verification code):'}
                    </p>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-base font-semibold tracking-[0.25em] text-[#293345] tabular-nums">
                        {otpChallenge.preview_otp}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtpCode(otpChallenge.preview_otp || '')}
                        className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-100 rounded-md whitespace-nowrap"
                      >
                        {isHi ? 'कोड भरें' : 'Auto-Fill Code'}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleOtpSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="auth-otp" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {isHi ? '6-अंकीय OTP कोड' : '6-Digit OTP Code'}
                    </label>
                    <input
                      id="auth-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] border border-slate-300 rounded-lg bg-white text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="w-full py-2.5 px-4 bg-[#293345] hover:bg-[#1e2636] disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>
                      {loading
                        ? isHi
                          ? 'सत्यापित हो रहा है...'
                          : 'Verifying...'
                        : isHi
                          ? 'OTP सत्यापित करें और डैशबोर्ड खोलें'
                          : 'Verify OTP & Open Dashboard'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="flex items-center justify-between pt-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpChallenge(null);
                        setOtpCode('');
                        setError(null);
                      }}
                      className="text-slate-600 hover:text-slate-900 underline underline-offset-4"
                    >
                      {isHi ? '← वापस विवरण बदलें' : '← Back to credentials'}
                    </button>

                    <button
                      type="button"
                      disabled={loading || resendCooldown > 0}
                      onClick={handleResendOtp}
                      className="inline-flex items-center gap-1.5 font-medium text-indigo-700 hover:underline disabled:opacity-50 disabled:no-underline"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {resendCooldown > 0
                          ? isHi
                            ? `पुनः भेजें (${resendCooldown}s)`
                            : `Resend (${resendCooldown}s)`
                          : isHi
                            ? 'नया OTP भेजें'
                            : 'Resend OTP'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5 text-center">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isHi
                    ? 'डैशबोर्ड केवल Google / Gmail साइन इन या ईमेल OTP सत्यापन के बाद ही खुलता है।'
                    : 'Dashboard access strictly requires Google Sign-In or verified Gmail OTP.'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
