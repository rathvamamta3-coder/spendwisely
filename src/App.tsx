import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { AuthView } from './components/AuthView';
import { BrandLogo } from './components/BrandLogo';
import { BudgetView } from './components/BudgetView';
import { DashboardView } from './components/DashboardView';
import { ExpenseView } from './components/ExpenseView';
import { IncomeView } from './components/IncomeView';
import { LandingPage } from './components/LandingPage';
import { NotificationsView, SettingsView } from './components/NotificationsAndSettings';
import { ReportsView } from './components/ReportsView';
import { api, getCurrentMonthYear, setAuthToken, setOnUnauthorizedHandler } from './lib/api';
import { googleSignOut } from './lib/googleAuth';
import { TRANSLATIONS } from './lib/i18n';
import type { Language, User } from './types';

type PageId =
  | 'dashboard'
  | 'income'
  | 'expenses'
  | 'reports'
  | 'budget'
  | 'notifications'
  | 'settings';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [language, setLanguage] = useState<Language>('en');
  const [page, setPage] = useState<PageId>('dashboard');
  const [pageHistory, setPageHistory] = useState<PageId[]>([]);
  const [monthYear, setMonthYear] = useState<string>(getCurrentMonthYear());
  const [refreshTick, setRefreshTick] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authScreen, setAuthScreen] = useState<'landing' | 'login' | 'register'>('landing');

  const t = TRANSLATIONS[language];

  const navItems: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { id: 'income', label: t.navIncome, icon: ArrowDownLeft },
    { id: 'expenses', label: t.navExpenses, icon: ArrowUpRight },
    { id: 'reports', label: t.navReports, icon: BarChart3 },
    { id: 'budget', label: t.navBudget, icon: PiggyBank },
    { id: 'notifications', label: t.navNotifications, icon: Bell },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      googleSignOut().catch(() => {});
      setUser(null);
      setPage('dashboard');
      setUnreadNotifications(0);
      setAuthNotice('Your session expired or the account was reset. Please sign in again.');
    });
    return () => setOnUnauthorizedHandler(null);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const navigateTo = useCallback(
    (nextPage: PageId) => {
      if (nextPage === page) return;
      setPageHistory((prev) => [...prev, page]);
      setPage(nextPage);
    },
    [page]
  );

  const handleGoBack = useCallback(() => {
    setPageHistory((prev) => {
      if (prev.length === 0) {
        setPage('dashboard');
        return prev;
      }
      const previous = prev[prev.length - 1];
      setPage(previous);
      return prev.slice(0, -1);
    });
  }, []);

  const handleLogout = () => {
    api.logout().catch(() => {});
    googleSignOut().catch(() => {});
    setAuthToken(null);
    setAuthNotice(null);
    setUser(null);
    setAuthScreen('landing');
    setPage('dashboard');
    setPageHistory([]);
    setUnreadNotifications(0);
  };

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatar_url]);

  if (!user) {
    if (authScreen === 'landing' && !authNotice) {
      return (
        <LandingPage
          language={language}
          onLanguageChange={setLanguage}
          notice={authNotice}
          onOpenAuth={(mode) => setAuthScreen(mode)}
          onAuthenticated={(u) => {
            setAuthNotice(null);
            setUser(u);
            setPage('dashboard');
            triggerRefresh();
          }}
        />
      );
    }

    return (
      <AuthView
        language={language}
        onLanguageChange={setLanguage}
        notice={authNotice}
        initialMode={authScreen === 'register' ? 'register' : 'login'}
        onBackToHome={() => {
          setAuthNotice(null);
          setAuthScreen('landing');
        }}
        onAuthenticated={(u) => {
          setAuthNotice(null);
          setUser(u);
          setPage('dashboard');
          triggerRefresh();
        }}
      />
    );
  }

  const activeNav = navItems.find((item) => item.id === page) ?? navItems[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <BrandLogo size="sm" tone="auto" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigateTo(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#293345] text-white dark:bg-indigo-600 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'notifications' && unreadNotifications > 0 && (
                <span
                  className={`text-xs tabular-nums font-medium ${
                    active ? 'text-indigo-200' : 'text-indigo-700 dark:text-indigo-400'
                  }`}
                >
                  {unreadNotifications}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="px-1">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`py-1 text-xs font-medium rounded-md transition-colors ${
                language === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`py-1 text-xs font-medium rounded-md transition-colors ${
                language === 'hi'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        <div className="px-2 py-1.5 flex items-center gap-3">
          {!avatarError && user.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-indigo-600/10 dark:bg-indigo-400/15 flex items-center justify-center text-xs font-semibold text-indigo-800 dark:text-indigo-300 shrink-0">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.name}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{t.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            {page !== 'dashboard' && (
              <button
                type="button"
                onClick={handleGoBack}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t.back}</span>
              </button>
            )}
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors"
              >
                SpendWise
              </button>
              <span aria-hidden="true">/</span>
              <span>{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0">
            <div
              className={`flex items-center gap-2 min-w-0 ${
                page !== 'dashboard' && page !== 'income' && page !== 'expenses'
                  ? 'sm:pr-3 sm:border-r sm:border-slate-200 dark:sm:border-slate-800'
                  : ''
              }`}
            >
              {!avatarError && user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="hidden sm:block w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="hidden sm:flex w-7 h-7 rounded-full bg-indigo-600/10 dark:bg-indigo-400/15 items-center justify-center text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 shrink-0">
                  {user.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 truncate max-w-[120px] sm:max-w-[180px] lg:max-w-[220px]">
                {user.name}
              </span>
            </div>
            {page !== 'dashboard' && page !== 'income' && page !== 'expenses' && (
              <button
                type="button"
                onClick={() => navigateTo('expenses')}
                className="px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addExpense}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              user={user}
              language={language}
              monthYear={monthYear}
              onMonthChange={setMonthYear}
              refreshTick={refreshTick}
              onNavigate={(p) => navigateTo(p)}
              onUnreadCountChange={setUnreadNotifications}
            />
          )}

          {page === 'income' && (
            <IncomeView
              user={user}
              language={language}
              refreshTick={refreshTick}
              onChanged={triggerRefresh}
            />
          )}

          {page === 'expenses' && (
            <ExpenseView
              user={user}
              language={language}
              refreshTick={refreshTick}
              onChanged={triggerRefresh}
            />
          )}

          {page === 'reports' && (
            <ReportsView
              user={user}
              language={language}
              monthYear={monthYear}
              onMonthChange={setMonthYear}
              refreshTick={refreshTick}
            />
          )}

          {page === 'budget' && (
            <BudgetView
              language={language}
              monthYear={monthYear}
              onMonthChange={setMonthYear}
              refreshTick={refreshTick}
              onBudgetSaved={triggerRefresh}
            />
          )}

          {page === 'notifications' && (
            <NotificationsView
              language={language}
              refreshTick={refreshTick}
              onUnreadUpdated={triggerRefresh}
            />
          )}

          {page === 'settings' && (
            <SettingsView
              language={language}
              onLanguageChange={setLanguage}
              user={user}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onUserUpdated={setUser}
              onLoggedOutAll={() => {
                googleSignOut().catch(() => {});
                setAuthToken(null);
                setUser(null);
                setPage('dashboard');
                setPageHistory([]);
                setUnreadNotifications(0);
                setAuthScreen('login');
                setAuthNotice('Signed out from all devices. Please sign in again.');
              }}
              onAccountDeleted={() => {
                googleSignOut().catch(() => {});
                setAuthToken(null);
                setUser(null);
                setPage('dashboard');
                setPageHistory([]);
                setUnreadNotifications(0);
                setAuthScreen('landing');
                setAuthNotice(null);
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
