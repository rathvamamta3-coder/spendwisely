import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { User } from '../types';

interface AuthViewProps {
  onAuthenticated: (user: User) => void;
  notice?: string | null;
  initialMode?: 'login' | 'register';
  onBackToHome?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onAuthenticated,
  notice = null,
  initialMode = 'login',
  onBackToHome,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ name, email, password })
          : await api.login({ email, password });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.demoLogin();
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open demo workspace.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Left Editorial Column */}
      <div className="lg:w-1/2 bg-slate-900 text-slate-100 p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 max-w-lg">
          <div className="flex items-center justify-between gap-4">
            <div className="text-xl font-bold tracking-tight font-display text-white">
              SpendWise
            </div>
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="text-xs font-medium text-slate-300 hover:text-white underline underline-offset-4"
              >
                Back to Home
              </button>
            )}
          </div>
          <h1 className="mt-10 text-3xl lg:text-4xl font-semibold tracking-tight leading-tight text-white [text-wrap:balance]">
            Track your money, control your expenses, and protect your privacy.
          </h1>
          <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-md">
            Centralize income, UPI and cash expenses, monthly budgets, and bank statements in one
            private ledger — without ever sharing your banking passwords, OTPs, or full account
            numbers.
          </p>
        </div>

        <div className="relative z-10 mt-10">
          <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-800/50 aspect-[4/3] max-w-md">
            {!imgError ? (
              <img
                src="/src/assets/images/auth_editorial_finance_1797446315881.jpg"
                alt="Minimalist paper financial ledger on a slate desk"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-800">
                <ShieldCheck className="w-10 h-10 text-teal-400 mb-3" />
                <p className="text-sm font-medium text-slate-200">Privacy-First Personal Ledger</p>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
            <span>Last-4 masked accounts (XXXX4512)</span>
            <span aria-hidden="true">·</span>
            <span>Zero-disk CSV parsing</span>
            <span aria-hidden="true">·</span>
            <span>Duplicate hash protection</span>
          </div>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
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
              Sign In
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
              Create Account
            </button>
          </div>

          <h2 className="text-xl font-semibold text-slate-900 font-display">
            {mode === 'login' ? 'Sign in to your ledger' : 'Create your private account'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {mode === 'login'
              ? 'Access your personal income, expenses, budgets, and reports.'
              : 'Passwords are salted and hashed on the server before saving.'}
          </p>

          {(error || notice) && (
            <div
              role="alert"
              className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700"
            >
              {error || notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Arjun Mehta"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="w-full py-2.5 px-4 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              Explore Demo Workspace
            </button>
            <p className="mt-2.5 text-xs text-slate-500 flex items-center justify-center gap-1.5 text-center">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>SpendWise never asks for UPI PINs, OTPs, or banking passwords.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
