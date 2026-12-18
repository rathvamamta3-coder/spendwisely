import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { AuthView } from './components/AuthView';
import { BankImportView } from './components/BankImportView';
import { BudgetView } from './components/BudgetView';
import { DashboardView } from './components/DashboardView';
import { LandingPage } from './components/LandingPage';
import { LedgerView } from './components/LedgerView';
import { NotificationsView, SettingsView } from './components/NotificationsAndSettings';
import { ReportsView } from './components/ReportsView';
import { TransactionModal } from './components/TransactionModal';
import { getCurrentMonthYear, setAuthToken, setOnUnauthorizedHandler } from './lib/api';
import type { Transaction, TransactionType, User } from './types';

type PageId =
  | 'dashboard'
  | 'income'
  | 'expenses'
  | 'transactions'
  | 'import'
  | 'budget'
  | 'reports'
  | 'notifications'
  | 'settings';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'income', label: 'Income', icon: ArrowDownLeft },
  { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
  { id: 'transactions', label: 'Transactions', icon: ListOrdered },
  { id: 'import', label: 'Bank Import', icon: Upload },
  { id: 'budget', label: 'Budget', icon: PiggyBank },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<PageId>('dashboard');
  const [monthYear, setMonthYear] = useState<string>(getCurrentMonthYear());
  const [refreshTick, setRefreshTick] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authScreen, setAuthScreen] = useState<'landing' | 'login' | 'register'>('landing');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('Expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setUser(null);
      setPage('dashboard');
      setUnreadNotifications(0);
      setAuthNotice('Your session expired or the account was reset. Please sign in again.');
    });
    return () => setOnUnauthorizedHandler(null);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const handleOpenAddModal = (type: TransactionType) => {
    setEditingTx(null);
    setModalInitialType(type);
    setModalOpen(true);
  };

  const handleOpenEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalInitialType(tx.type);
    setModalOpen(true);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setAuthNotice(null);
    setUser(null);
    setAuthScreen('landing');
    setPage('dashboard');
    setUnreadNotifications(0);
  };

  if (!user) {
    if (authScreen === 'landing' && !authNotice) {
      return (
        <LandingPage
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

  const activeNav = NAV_ITEMS.find((item) => item.id === page) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap">
          SpendWise
        </span>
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
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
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
                    active ? 'text-slate-200' : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  {unreadNotifications}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="px-2 py-2 flex items-center gap-3">
          {!avatarError ? (
            <img
              src="/src/assets/images/avatar_user_profile_1797446315987.jpg"
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Log Out</span>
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
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
              <span className="font-medium text-slate-900 dark:text-slate-100">SpendWise</span>
              <span aria-hidden="true">/</span>
              <span>{activeNav.label}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleOpenAddModal(page === 'income' ? 'Income' : 'Expense')}
            className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Record Entry</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              monthYear={monthYear}
              onMonthChange={setMonthYear}
              refreshTick={refreshTick}
              onOpenAddModal={handleOpenAddModal}
              onNavigate={(p) => setPage(p as PageId)}
              onUnreadCountChange={setUnreadNotifications}
            />
          )}

          {(page === 'income' || page === 'expenses' || page === 'transactions') && (
            <LedgerView
              mode={page}
              refreshTick={refreshTick}
              onAddNew={handleOpenAddModal}
              onEdit={handleOpenEditModal}
              onChanged={triggerRefresh}
            />
          )}

          {page === 'import' && <BankImportView onImportSuccess={triggerRefresh} />}

          {page === 'budget' && (
            <BudgetView
              monthYear={monthYear}
              onMonthChange={setMonthYear}
              refreshTick={refreshTick}
              onBudgetSaved={triggerRefresh}
            />
          )}

          {page === 'reports' && (
            <ReportsView
              monthYear={monthYear}
              onMonthChange={setMonthYear}
              refreshTick={refreshTick}
            />
          )}

          {page === 'notifications' && (
            <NotificationsView
              refreshTick={refreshTick}
              onUnreadUpdated={triggerRefresh}
            />
          )}

          {page === 'settings' && (
            <SettingsView
              user={user}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onUserUpdated={setUser}
              onAccountChanged={triggerRefresh}
            />
          )}
        </main>
      </div>

      <TransactionModal
        isOpen={modalOpen}
        initialType={modalInitialType}
        editingTransaction={editingTx}
        onClose={() => setModalOpen(false)}
        onSaved={triggerRefresh}
      />
    </div>
  );
}
