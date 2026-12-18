import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Landmark,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import type { BankAccount, NotificationItem, User } from '../types';

interface NotificationsViewProps {
  refreshTick: number;
  onUnreadUpdated: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  refreshTick,
  onUnreadUpdated,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  const [notifError, setNotifError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setNotifError(null);
    api
      .getNotifications()
      .then((res) => setItems(res.notifications))
      .catch((err) => setNotifError(err instanceof Error ? err.message : 'Unable to load notifications.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const handleMarkRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      onUnreadUpdated();
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      onUnreadUpdated();
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Unable to mark notifications as read.');
    }
  };

  const visible = filter === 'unread' ? items.filter((n) => n.is_read === 0) : items;

  const renderIcon = (level: NotificationItem['level']) => {
    if (level === 'alert' || level === 'warning') {
      return (
        <AlertTriangle
          className={`w-4 h-4 shrink-0 mt-0.5 ${
            level === 'alert' ? 'text-red-600' : 'text-amber-600'
          }`}
        />
      );
    }
    if (level === 'success') {
      return <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />;
    }
    return <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Notifications & Alerts
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Budget warnings, statement import summaries, and account security events.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filter === 'unread'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Unread ({items.filter((n) => n.is_read === 0).length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleMarkAll}
            disabled={items.every((n) => n.is_read === 1)}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </button>
        </div>
      </div>

      {notifError && (
        <div role="alert" className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700">
          {notifError}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading notifications...</div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No {filter === 'unread' ? 'unread ' : ''}notifications
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Alerts appear here when you record transactions, import statements, or approach your
              budget.
            </p>
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className={`p-4 sm:px-6 flex items-start justify-between gap-4 ${
                item.is_read === 0 ? 'bg-slate-50/80 dark:bg-slate-800/30' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                {renderIcon(item.level)}
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    {item.is_read === 0 && (
                      <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                        · Unread
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{item.message}</p>
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">{item.created_at}</p>
                </div>
              </div>

              {item.is_read === 0 && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(item.id)}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface SettingsViewProps {
  user: User;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUserUpdated: (u: User) => void;
  onAccountChanged: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  darkMode,
  onToggleDarkMode,
  onUserUpdated,
  onAccountChanged,
}) => {
  const [name, setName] = useState(user.name);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<number | null>(null);

  const loadAccounts = () => {
    setLoadingAccounts(true);
    setAccountError(null);
    api
      .getAccounts()
      .then((res) => setAccounts(res.accounts))
      .catch((err) => setAccountError(err instanceof Error ? err.message : 'Unable to load accounts.'))
      .finally(() => setLoadingAccounts(false));
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const res = await api.updateProfile(name);
      onUserUpdated(res.user);
      setProfileMsg('Profile name updated.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to update profile.');
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    try {
      await api.updatePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password updated securely.');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  const handleRevoke = async (id: number) => {
    setBusyAccountId(id);
    setAccountError(null);
    try {
      await api.revokeAccount(id);
      loadAccounts();
      onAccountChanged();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to revoke bank consent.');
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleRemoveAccount = async (id: number) => {
    setBusyAccountId(id);
    setAccountError(null);
    try {
      await api.deleteAccount(id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      onAccountChanged();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to remove bank account.');
      loadAccounts();
    } finally {
      setBusyAccountId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Profile & Privacy Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage your account credentials, linked masked bank accounts, and display appearance.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleProfileSave}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
            Account Information
          </h2>
          {profileErr && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {profileErr}
            </div>
          )}
          {profileMsg && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
              {profileMsg}
            </div>
          )}
          <div>
            <label htmlFor="settings-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              id="settings-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="settings-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Registered Email
            </label>
            <input
              id="settings-email"
              type="email"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-950/60 text-slate-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            Save Profile
          </button>
        </form>

        {/* Password Change */}
        <form
          onSubmit={handlePasswordSave}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
            Update Password
          </h2>
          {pwErr && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {pwErr}
            </div>
          )}
          {pwMsg && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
              {pwMsg}
            </div>
          )}
          <div>
            <label htmlFor="pw-current" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Current Password
            </label>
            <input
              id="pw-current"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              New Password (minimum 6 characters)
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            Change Password
          </button>
        </form>
      </div>

      {/* Linked Masked Bank Accounts */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
              Linked Bank Accounts (Privacy-Masked)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Only the last 4 digits are retained. Disconnect any bank or revoke AA consent anytime.
            </p>
          </div>
        </div>

        {accountError && (
          <div role="alert" className="mx-6 mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {accountError}
          </div>
        )}

        {loadingAccounts ? (
          <div className="p-6 text-sm text-slate-500">Loading linked accounts...</div>
        ) : accounts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No bank accounts linked yet. Import a CSV statement or connect via Account Aggregator.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <Landmark className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {acc.bank_name}{' '}
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        ({acc.masked_number})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Sync Type: {acc.sync_type} · Consent Status: {acc.consent_status}
                      {acc.last_synced_at ? ` · Last synced ${acc.last_synced_at}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {acc.sync_type === 'AA' && acc.consent_status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={busyAccountId === acc.id}
                      onClick={() => handleRevoke(acc.id)}
                      className="px-3 py-1.5 text-xs font-medium border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Disconnect Bank (Revoke AA)
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyAccountId === acc.id}
                    onClick={() => handleRemoveAccount(acc.id)}
                    aria-label={`Remove ${acc.bank_name} ${acc.masked_number}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy Commitments */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            SpendWise Privacy Architecture
          </p>
          <p>
            Full bank account numbers, IFSC codes, customer IDs, home addresses, UPI PINs, OTPs, and
            net-banking passwords are never stored in the SpendWise database. CSV uploads are parsed
            in RAM and discarded immediately after previewing.
          </p>
        </div>
      </div>
    </div>
  );
};
