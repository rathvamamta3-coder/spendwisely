import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Info,
  KeyRound,
  Languages,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { connectGmailSender, getGoogleAccessToken, googleSignIn } from '../lib/googleAuth';
import { TRANSLATIONS } from '../lib/i18n';
import { formatAccountId } from '../lib/pdf';
import type {
  Language,
  NotificationItem,
  OtpChallengeResponse,
  SessionInfo,
  User,
} from '../types';

interface NotificationsViewProps {
  language: Language;
  refreshTick: number;
  onUnreadUpdated: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  language,
  refreshTick,
  onUnreadUpdated,
}) => {
  const t = TRANSLATIONS[language];
  const isHi = language === 'hi';
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [notifError, setNotifError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotifError(null);
    api
      .getNotifications()
      .then((res) => {
        if (active) setItems(res.notifications);
      })
      .catch((err) => {
        if (active) {
          setNotifError(
            err instanceof Error
              ? err.message
              : isHi
                ? 'नोटिफिकेशन लोड करने में समस्या आई।'
                : 'Unable to load notifications.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, isHi]);

  const handleMarkRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      onUnreadUpdated();
    } catch (err) {
      setNotifError(
        err instanceof Error
          ? err.message
          : isHi
            ? 'नोटिफिकेशन पढ़ा हुआ चिह्नित करने में त्रुटि।'
            : 'Unable to mark notification as read.'
      );
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      onUnreadUpdated();
    } catch (err) {
      setNotifError(
        err instanceof Error
          ? err.message
          : isHi
            ? 'सभी नोटिफिकेशन पढ़ने में त्रुटि।'
            : 'Unable to mark notifications as read.'
      );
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
            {t.notificationsTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isHi
              ? 'बजट चेतावनी, आय-खर्च रिमाइंडर और अकाउंट सुरक्षा सूचनाएँ।'
              : 'Budget warnings, record reminders, and account security events.'}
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
              {isHi ? 'सभी' : 'All'} ({items.length})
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
              {isHi ? 'अपठित' : 'Unread'} ({items.filter((n) => n.is_read === 0).length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleMarkAll}
            disabled={items.every((n) => n.is_read === 1)}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>{isHi ? 'सभी पढ़ा हुआ चिह्नित करें' : 'Mark All Read'}</span>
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
          <div className="p-6 text-sm text-slate-500">
            {isHi ? 'नोटिफिकेशन लोड हो रहे हैं...' : 'Loading notifications...'}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {filter === 'unread'
                ? isHi
                  ? 'कोई अपठित नोटिफिकेशन नहीं'
                  : 'No unread notifications'
                : isHi
                  ? 'कोई नोटिफिकेशन नहीं'
                  : 'No notifications'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {isHi
                ? 'बजट सीमा के करीब पहुँचने या नए रिकॉर्ड दर्ज करने पर सूचनाएँ यहाँ दिखेंगी।'
                : 'Alerts appear here when you record entries or approach your monthly budget.'}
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
                      <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                        · {isHi ? 'नया' : 'Unread'}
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
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                >
                  {isHi ? 'पढ़ा हुआ मानें' : 'Mark Read'}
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
  language: Language;
  onLanguageChange: (lang: Language) => void;
  user: User;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUserUpdated: (u: User) => void;
  onLoggedOutAll: () => void;
  onAccountDeleted: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  language,
  onLanguageChange,
  user,
  darkMode,
  onToggleDarkMode,
  onUserUpdated,
  onLoggedOutAll,
  onAccountDeleted,
}) => {
  const t = TRANSLATIONS[language];
  const isHi = language === 'hi';

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [contactPhone, setContactPhone] = useState(user.phone || '');
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<string | null>(null);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [profileOtpChallenge, setProfileOtpChallenge] = useState<OtpChallengeResponse | null>(null);
  const [profileOtpCode, setProfileOtpCode] = useState('');
  const [profileOtpLoading, setProfileOtpLoading] = useState(false);
  const [profileCooldown, setProfileCooldown] = useState(0);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [tfaChallenge, setTfaChallenge] = useState<OtpChallengeResponse | null>(null);
  const [tfaTargetState, setTfaTargetState] = useState<boolean>(false);
  const [tfaOtpCode, setTfaOtpCode] = useState('');
  const [tfaLoading, setTfaLoading] = useState(false);
  const [tfaMsg, setTfaMsg] = useState<string | null>(null);
  const [tfaErr, setTfaErr] = useState<string | null>(null);
  const [gmailConnected, setGmailConnected] = useState<boolean>(Boolean(getGoogleAccessToken()));
  const [googleSyncLoading, setGoogleSyncLoading] = useState(false);
  const [googleSyncMsg, setGoogleSyncMsg] = useState<string | null>(null);
  const [googleSyncErr, setGoogleSyncErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionErr, setSessionErr] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const [backupLoading, setBackupLoading] = useState(false);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletingAcc, setDeletingAcc] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);

  useEffect(() => {
    setName(user.name);
    setEmail(user.email);
    setContactPhone(user.phone || '');
  }, [user]);

  useEffect(() => {
    if (profileCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setProfileCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [profileCooldown]);

  useEffect(() => {
    let active = true;
    setSessionsLoading(true);
    api
      .getSessions()
      .then((res) => {
        if (active) setSessions(res.sessions);
      })
      .catch((err) => {
        if (active) {
          setSessionErr(err instanceof Error ? err.message : 'Unable to load active sessions.');
        }
      })
      .finally(() => {
        if (active) setSessionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleConnectGmailSender = async () => {
    setProfileErr(null);
    setTfaErr(null);
    try {
      await connectGmailSender();
      setGmailConnected(true);
    } catch (err) {
      setProfileErr(
        err instanceof Error
          ? err.message
          : isHi
            ? 'Gmail अनुमति जोड़ने में समस्या आई।'
            : 'Could not connect Gmail sender permission.'
      );
    }
  };

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    setPhoneErr(null);
    setPhoneSaving(true);
    try {
      const res = await api.updateContactPhone(contactPhone.trim());
      onUserUpdated(res.user);
      setPhoneMsg(
        isHi
          ? 'संपर्क फ़ोन नंबर सेव हो गया। अब यह हर डाउनलोड किए गए PDF में दिखाई देगा।'
          : 'Contact phone saved. It will now appear on every exported PDF statement.'
      );
    } catch (err) {
      setPhoneErr(
        err instanceof Error
          ? err.message
          : isHi
            ? 'फ़ोन नंबर सेव करने में समस्या आई।'
            : 'Unable to save contact phone number.'
      );
    } finally {
      setPhoneSaving(false);
    }
  };

  const handleSyncFromGoogle = async () => {
    setGoogleSyncErr(null);
    setGoogleSyncMsg(null);
    setGoogleSyncLoading(true);
    try {
      let token = getGoogleAccessToken();
      if (!token) {
        const res = await googleSignIn();
        token = res.accessToken;
        setGmailConnected(true);
      }
      const synced = await api.syncGoogleProfile(token);
      onUserUpdated(synced.user);
      setGoogleSyncMsg(
        isHi
          ? 'Google अकाउंट से आपका नाम, ईमेल और प्रोफ़ाइल फ़ोटो सफलतापूर्वक अपडेट हो गया।'
          : 'Fetched latest name, verified Gmail, and profile photo from Google.'
      );
    } catch (err) {
      setGoogleSyncErr(
        err instanceof Error
          ? err.message
          : isHi
            ? 'Google से विवरण लाने में समस्या आई।'
            : 'Unable to fetch details from Google.'
      );
    } finally {
      setGoogleSyncLoading(false);
    }
  };

  const handleProfileRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);

    setProfileOtpLoading(true);
    try {
      const challenge = await api.requestProfileOtp({
        name,
        email,
        gmail_access_token: getGoogleAccessToken(),
      });
      setProfileOtpChallenge(challenge);
      setProfileOtpCode('');
      setProfileCooldown(30);
    } catch (err) {
      setProfileErr(
        err instanceof Error
          ? err.message
          : isHi
            ? 'OTP भेजने में समस्या आई।'
            : 'Unable to send Gmail verification OTP.'
      );
    } finally {
      setProfileOtpLoading(false);
    }
  };

  const handleProfileVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileOtpChallenge?.challenge_token) return;
    setProfileErr(null);
    setProfileMsg(null);
    setProfileOtpLoading(true);
    try {
      const res = await api.verifyProfileOtp({
        challenge_token: profileOtpChallenge.challenge_token,
        otp: profileOtpCode,
      });
      onUserUpdated(res.user);
      setProfileOtpChallenge(null);
      setProfileOtpCode('');
      setProfileMsg(
        isHi
          ? 'Gmail OTP सत्यापन के साथ आपकी प्रोफ़ाइल और नाम अपडेट हो गया।'
          : 'Profile name and Gmail address updated securely via OTP.'
      );
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to verify OTP.');
    } finally {
      setProfileOtpLoading(false);
    }
  };

  const handleResendProfileOtp = async () => {
    if (!profileOtpChallenge?.challenge_token || profileCooldown > 0) return;
    setProfileErr(null);
    setProfileOtpLoading(true);
    try {
      const res = await api.resendSettingsOtp(
        profileOtpChallenge.challenge_token,
        getGoogleAccessToken()
      );
      setProfileOtpChallenge((prev) => ({ ...prev, ...res }));
      setProfileOtpCode('');
      setProfileCooldown(30);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to resend OTP.');
    } finally {
      setProfileOtpLoading(false);
    }
  };

  const handleRequest2faToggle = async () => {
    const nextEnable = user.two_factor_enabled !== 1;
    setTfaErr(null);
    setTfaMsg(null);
    setTfaLoading(true);
    try {
      const challenge = await api.request2faOtp(nextEnable, getGoogleAccessToken());
      setTfaTargetState(nextEnable);
      setTfaChallenge(challenge);
      setTfaOtpCode('');
    } catch (err) {
      setTfaErr(err instanceof Error ? err.message : 'Unable to start 2-step verification update.');
    } finally {
      setTfaLoading(false);
    }
  };

  const handleVerify2faToggle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tfaChallenge?.challenge_token) return;
    setTfaErr(null);
    setTfaMsg(null);
    setTfaLoading(true);
    try {
      const res = await api.verify2faOtp({
        challenge_token: tfaChallenge.challenge_token,
        otp: tfaOtpCode,
      });
      onUserUpdated(res.user);
      setTfaChallenge(null);
      setTfaOtpCode('');
      setTfaMsg(
        res.user.two_factor_enabled === 1
          ? isHi
            ? 'पासवर्ड साइन-इन के लिए 2-स्टेप Gmail OTP सत्यापन चालू कर दिया गया है।'
            : '2-Step Gmail OTP verification is now enabled for password sign-in.'
          : isHi
            ? '2-स्टेप Gmail OTP सत्यापन बंद कर दिया गया है।'
            : '2-Step Gmail OTP verification was turned off.'
      );
    } catch (err) {
      setTfaErr(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setTfaLoading(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwErr(
        isHi
          ? 'नया पासवर्ड कम से कम 8 अक्षर का हो और उसमें कम से कम एक अक्षर और एक संख्या हो।'
          : 'New password must be at least 8 characters and include a letter and a number.'
      );
      return;
    }
    try {
      await api.updatePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg(
        isHi
          ? 'पासवर्ड सुरक्षित रूप से अपडेट हो गया और अन्य सभी सेशन बंद कर दिए गए।'
          : 'Password updated securely and all other sessions were signed out.'
      );
      const sRes = await api.getSessions();
      setSessions(sRes.sessions);
    } catch (err) {
      setPwErr(
        err instanceof Error
          ? err.message
          : isHi
            ? 'पासवर्ड अपडेट करने में समस्या आई।'
            : 'Unable to update password.'
      );
    }
  };

  const handleLogoutAllDevices = async () => {
    setRevokingAll(true);
    setSessionErr(null);
    try {
      await api.logoutAll();
      onLoggedOutAll();
    } catch (err) {
      setSessionErr(err instanceof Error ? err.message : 'Unable to revoke sessions.');
      setRevokingAll(false);
    }
  };

  const handleBackupDownload = async () => {
    setBackupErr(null);
    setBackupMsg(null);
    setBackupLoading(true);
    try {
      await api.downloadBackup();
      setBackupMsg(
        isHi
          ? 'आपके SQLite डेटाबेस (USERS, INCOMES, EXPENSES, BUDGETS) की बैकअप फ़ाइल डाउनलोड हो गई।'
          : 'SQLite JSON backup downloaded (USERS profile, INCOMES, EXPENSES, BUDGETS).'
      );
    } catch (err) {
      setBackupErr(
        err instanceof Error
          ? err.message
          : isHi
            ? 'बैकअप डाउनलोड करने में समस्या आई।'
            : 'Unable to export database backup.'
      );
    } finally {
      setBackupLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteErr(null);
    setDeletingAcc(true);
    try {
      await api.deleteAccount(
        user.auth_provider === 'google'
          ? { confirm_text: deleteConfirm }
          : { password: deleteConfirm }
      );
      onAccountDeleted();
    } catch (err) {
      setDeleteErr(err instanceof Error ? err.message : 'Unable to delete account.');
      setDeletingAcc(false);
    }
  };

  const isDemoUser = user.email === 'demo@spendwise.in';
  const isGoogleAccount = user.auth_provider === 'google';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            {t.settingsTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isHi
              ? 'अपनी प्रोफ़ाइल, पासवर्ड, सक्रिय सेशन, भाषा और SQLite डेटाबेस बैकअप प्रबंधित करें।'
              : 'Manage your account credentials, active sessions, language, appearance, and SQLite backup.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>
            {darkMode
              ? isHi
                ? 'लाइट मोड चालू करें'
                : 'Switch to Light Mode'
              : isHi
                ? 'डार्क मोड चालू करें'
                : 'Switch to Dark Mode'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Gmail OTP Verification Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                  {isHi ? 'प्रोफ़ाइल और Gmail OTP सत्यापन' : 'Profile & Gmail Verification'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {user.email_verified === 1
                  ? isHi
                    ? `सत्यापित Gmail: ${user.email}`
                    : `Verified Email: ${user.email}`
                  : isHi
                    ? 'Gmail सत्यापन लंबित'
                    : 'Email verification pending'}
                <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
                {isGoogleAccount
                  ? isHi
                    ? 'Google अकाउंट से जुड़ा'
                    : 'Google Sign-In'
                  : user.two_factor_enabled === 1
                    ? isHi
                      ? '2-स्टेप Gmail OTP चालू'
                      : '2-Step Gmail OTP Active'
                    : isHi
                      ? '2-स्टेप Gmail OTP बंद'
                      : '2-Step Gmail OTP Off'}
              </p>
            </div>
            {!gmailConnected && (
              <button
                type="button"
                onClick={handleConnectGmailSender}
                className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
              >
                {isHi ? 'Gmail भेजने हेतु जोड़ें' : 'Connect Gmail Sender'}
              </button>
            )}
          </div>

          {profileErr && (
            <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {profileErr}
            </div>
          )}
          {profileMsg && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
              {profileMsg}
            </div>
          )}

          {!profileOtpChallenge ? (
            <form onSubmit={handleProfileRequestOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="settings-name"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isHi ? 'पूरा नाम' : 'Full Name'}
                </label>
                <input
                  id="settings-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isHi ? 'Gmail / ईमेल पता (OTP हेतु)' : 'Gmail / Email Address (for OTP)'}
                </label>
                <input
                  id="settings-email"
                  type="email"
                  required
                  disabled={isGoogleAccount}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`w-full px-3.5 py-2 text-sm border rounded-lg ${
                    isGoogleAccount
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                  }`}
                />
                {isGoogleAccount && (
                  <p className="mt-1 text-xs text-slate-400">
                    {isHi
                      ? 'Google साइन-इन ईमेल स्वचालित रूप से सत्यापित है।'
                      : 'Managed by your Google Sign-In account.'}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={profileOtpLoading}
                className="px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {profileOtpLoading
                  ? isHi
                    ? 'Gmail OTP भेजा जा रहा है...'
                    : 'Sending Gmail OTP...'
                  : isHi
                    ? 'Gmail OTP भेजें और प्रोफ़ाइल अपडेट करें'
                    : 'Send Gmail OTP & Update Profile'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleProfileVerifyOtp} className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-400">
                <Mail className="w-4 h-4 shrink-0" />
                <span>
                  {isHi
                    ? `चरण 2: ${profileOtpChallenge.masked_email} पर भेजा गया OTP दर्ज करें`
                    : `Step 2: Enter the 6-digit OTP sent to ${profileOtpChallenge.masked_email}`}
                </span>
              </div>

              {profileOtpChallenge.preview_otp && (
                <div className="p-3.5 rounded-lg border border-indigo-200 bg-indigo-50/70 text-xs text-indigo-700 space-y-2">
                  <p className="leading-relaxed">
                    {isHi
                      ? 'सीधा Gmail ईमेल भेजने के लिए ऊपर "Gmail भेजने हेतु जोड़ें" क्लिक करें, या अभी सत्यापन के लिए यह कोड भरें:'
                      : 'Click "Connect Gmail Sender" to email real OTPs to your Gmail inbox, or use this verification code:'}
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-base font-semibold tracking-[0.25em] text-[#293345] tabular-nums">
                      {profileOtpChallenge.preview_otp}
                    </span>
                    <button
                      type="button"
                      onClick={() => setProfileOtpCode(profileOtpChallenge.preview_otp || '')}
                      className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-100 rounded-md whitespace-nowrap"
                    >
                      {isHi ? 'कोड भरें' : 'Auto-Fill Code'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="profile-otp-code"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isHi ? '6-अंकीय OTP कोड' : '6-Digit Verification OTP'}
                </label>
                <input
                  id="profile-otp-code"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={profileOtpCode}
                  onChange={(e) => setProfileOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full px-3.5 py-2 text-center font-mono text-base tracking-[0.3em] border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={profileOtpLoading || profileOtpCode.length !== 6}
                  className="px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  {profileOtpLoading
                    ? isHi
                      ? 'सत्यापित हो रहा है...'
                      : 'Verifying...'
                    : isHi
                      ? 'OTP सत्यापित करें और सेव करें'
                      : 'Verify OTP & Save Profile'}
                </button>
                <button
                  type="button"
                  disabled={profileOtpLoading || profileCooldown > 0}
                  onClick={handleResendProfileOtp}
                  className="px-3 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline disabled:opacity-50 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {profileCooldown > 0
                      ? isHi
                        ? `पुनः भेजें (${profileCooldown}s)`
                        : `Resend (${profileCooldown}s)`
                      : isHi
                        ? 'नया OTP भेजें'
                        : 'Resend OTP'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOtpChallenge(null);
                    setProfileOtpCode('');
                    setProfileErr(null);
                  }}
                  className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline"
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Password Change or Google Account Fetched Details */}
        {isGoogleAccount ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-indigo-600/10 dark:bg-indigo-400/15 flex items-center justify-center text-sm font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                    {user.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display truncate">
                    {isHi ? 'Google अकाउंट से प्राप्त विवरण' : 'Fetched Google Profile Details'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={googleSyncLoading}
                onClick={handleSyncFromGoogle}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${googleSyncLoading ? 'animate-spin' : ''}`} />
                <span>
                  {googleSyncLoading
                    ? isHi
                      ? 'लाया जा रहा है...'
                      : 'Syncing...'
                    : isHi
                      ? 'Google से रिफ्रेश करें'
                      : 'Sync from Google'}
                </span>
              </button>
            </div>

            {googleSyncErr && (
              <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {googleSyncErr}
              </div>
            )}
            {googleSyncMsg && (
              <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
                {googleSyncMsg}
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">{isHi ? 'पूरा नाम' : 'Full Name'}</dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">{user.name}</dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">{isHi ? 'पहला / अंतिम नाम' : 'First / Last Name'}</dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">
                  {[user.given_name, user.family_name].filter(Boolean).join(' ') || '—'}
                </dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">{isHi ? 'सत्यापित Gmail' : 'Verified Gmail'}</dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">{user.email}</dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">{isHi ? 'Google अकाउंट ID' : 'Google Account ID'}</dt>
                <dd className="mt-1 font-mono text-slate-900 dark:text-slate-100 truncate">
                  {user.google_sub ? `${user.google_sub.slice(0, 6)}••••${user.google_sub.slice(-4)}` : 'Verified'}
                </dd>
              </div>
            </dl>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {user.last_google_sync
                  ? isHi
                    ? `अंतिम सिंक: ${user.last_google_sync}`
                    : `Last synced: ${user.last_google_sync}`
                  : isHi
                    ? 'Google अकाउंट से जुड़ा'
                    : 'Connected via Google Sign-In'}
              </span>
              {!gmailConnected && (
                <button
                  type="button"
                  onClick={handleConnectGmailSender}
                  className="font-medium text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  {isHi ? 'Gmail OTP भेजना जोड़ें' : 'Connect Gmail Sender'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handlePasswordSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                {isHi ? 'पासवर्ड बदलें' : 'Update Password'}
              </h2>
            </div>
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
              <label
                htmlFor="pw-current"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {isHi ? 'वर्तमान पासवर्ड' : 'Current Password'}
              </label>
              <input
                id="pw-current"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="pw-new"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {isHi ? 'नया पासवर्ड (8+ अक्षर और संख्या)' : 'New Password (8+ chars with letter & number)'}
              </label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              {isHi ? 'पासवर्ड अपडेट करें' : 'Change Password'}
            </button>
          </form>
        )}
      </div>

      {/* PDF Statement Details: Name, Account ID & Optional Contact Phone */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                {isHi ? 'PDF स्टेटमेंट विवरण (नाम, ID व फ़ोन)' : 'PDF Statement Details (Name, ID & Phone)'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isHi
                ? 'हर डाउनलोड किए गए खर्च, आय और रिपोर्ट PDF के शीर्ष पर यह विवरण दिखेगा। फ़ोन नंबर केवल PDF हेतु वैकल्पिक है।'
                : 'Displayed in the Account Holder header on every downloaded Expense, Income, and Report PDF.'}
            </p>
          </div>
          <span className="text-xs font-mono font-medium text-indigo-700 dark:text-indigo-400 tabular-nums shrink-0">
            {isHi ? 'अकाउंट ID:' : 'Account ID:'} {formatAccountId(user.id)}
          </span>
        </div>

        {phoneErr && (
          <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {phoneErr}
          </div>
        )}
        {phoneMsg && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
            {phoneMsg}
          </div>
        )}

        <form onSubmit={handleSavePhone} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              {isHi ? 'नाम (PDF में)' : 'Name on PDF'}
            </p>
            <div className="px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 truncate">
              {user.name}
            </div>
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="settings-pdf-phone"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {isHi ? 'संपर्क फ़ोन नंबर (PDF हेतु)' : 'Contact Phone Number (for PDF)'}
            </label>
            <input
              id="settings-pdf-phone"
              type="tel"
              maxLength={24}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={phoneSaving}
              className="w-full px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              {phoneSaving
                ? isHi
                  ? 'सेव हो रहा...'
                  : 'Saving...'
                : isHi
                  ? 'फ़ोन सेव करें'
                  : 'Save Phone'}
            </button>
          </div>
        </form>
      </div>

      {/* 2-Step Gmail OTP Sign-In Protection */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                {isHi ? '2-स्टेप Gmail OTP लॉगिन सुरक्षा' : '2-Step Gmail OTP Sign-In Verification'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {user.two_factor_enabled === 1
                ? isHi
                  ? `चालू है: पासवर्ड साइन-इन पर ${user.email} पर 6-अंकीय OTP कोड मांगा जाता है।`
                  : `Enabled: password sign-in requires a 6-digit OTP sent to ${user.email}.`
                : isHi
                  ? 'बंद है: आप इसे चालू करके हर पासवर्ड साइन-इन पर Gmail OTP सुरक्षा जोड़ सकते हैं।'
                  : 'Disabled: enable to protect password sign-ins with a 6-digit Gmail OTP.'}
            </p>
          </div>

          {!tfaChallenge && (
            <button
              type="button"
              disabled={tfaLoading}
              onClick={handleRequest2faToggle}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto disabled:opacity-50 ${
                user.two_factor_enabled === 1
                  ? 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
                  : 'bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white'
              }`}
            >
              {tfaLoading
                ? isHi
                  ? 'OTP भेजा जा रहा है...'
                  : 'Sending OTP...'
                : user.two_factor_enabled === 1
                  ? isHi
                    ? '2-स्टेप Gmail OTP बंद करें'
                    : 'Disable 2-Step OTP'
                  : isHi
                    ? '2-स्टेप Gmail OTP चालू करें'
                    : 'Enable 2-Step OTP'}
            </button>
          )}
        </div>

        {tfaErr && (
          <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {tfaErr}
          </div>
        )}
        {tfaMsg && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
            {tfaMsg}
          </div>
        )}

        {tfaChallenge && (
          <form onSubmit={handleVerify2faToggle} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isHi
                ? `${tfaTargetState ? '2-स्टेप सुरक्षा चालू करने' : '2-स्टेप सुरक्षा बंद करने'} के लिए ${tfaChallenge.masked_email} पर भेजा गया OTP दर्ज करें:`
                : `Enter the 6-digit OTP sent to ${tfaChallenge.masked_email} to ${tfaTargetState ? 'enable' : 'disable'} 2-step verification:`}
            </p>
            {tfaChallenge.preview_otp && (
              <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/70 text-xs text-[#293345] space-y-1.5">
                <p>
                  {isHi
                    ? 'लाइव ईमेल के लिए ऊपर "Gmail भेजने हेतु जोड़ें" उपयोग करें, या सत्यापन के लिए यह कोड भरें:'
                    : 'Connect Gmail Sender above for live inbox delivery, or use this verification code:'}
                </p>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold tracking-[0.25em] tabular-nums">
                    {tfaChallenge.preview_otp}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTfaOtpCode(tfaChallenge.preview_otp || '')}
                    className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-100 rounded-md whitespace-nowrap"
                  >
                    {isHi ? 'कोड भरें' : 'Auto-Fill Code'}
                  </button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={tfaOtpCode}
                onChange={(e) => setTfaOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-40 px-3.5 py-2 text-center font-mono text-sm tracking-[0.3em] border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              />
              <button
                type="submit"
                disabled={tfaLoading || tfaOtpCode.length !== 6}
                className="px-4 py-2 text-xs font-medium bg-[#293345] hover:bg-[#1e2636] text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                {isHi ? 'पुष्टि करें' : 'Confirm with OTP'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTfaChallenge(null);
                  setTfaOtpCode('');
                }}
                className="px-3 py-2 text-xs text-slate-500 hover:underline"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Active Sessions & Session Revocation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
              {isHi ? 'सक्रिय लॉगिन सेशन सुरक्षा' : 'Active Login Sessions'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isHi
                ? 'आप एक क्लिक में सभी डिवाइस और ब्राउज़र से अपना सेशन समाप्त कर सकते हैं।'
                : 'Every session token is tracked on the server and can be revoked across all devices anytime.'}
            </p>
          </div>
          <button
            type="button"
            disabled={revokingAll}
            onClick={handleLogoutAllDevices}
            className="px-3.5 py-2 text-xs font-medium border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>
              {revokingAll
                ? isHi
                  ? 'बंद हो रहे हैं...'
                  : 'Signing out...'
                : isHi
                  ? 'सभी डिवाइस से लॉगआउट करें'
                  : 'Sign Out All Devices'}
            </span>
          </button>
        </div>

        {sessionErr && (
          <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {sessionErr}
          </div>
        )}

        {sessionsLoading ? (
          <p className="text-xs text-slate-500">
            {isHi ? 'सक्रिय सेशन लोड हो रहे हैं...' : 'Loading active sessions...'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {sessions.map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {s.user_agent}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {isHi ? 'शुरू हुआ:' : 'Issued:'} {s.created_at}
                  </p>
                </div>
                <span
                  className={`font-medium whitespace-nowrap ${
                    s.is_current ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-500'
                  }`}
                >
                  {s.is_current ? (isHi ? 'वर्तमान सेशन' : 'Current Session') : isHi ? 'सक्रिय' : 'Active'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Language Preference & SQLite Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Languages className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                {isHi ? 'भाषा चुनें (Language)' : 'Interface Language'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isHi
                  ? 'पूरे SpendWise इंटरफ़ेस को English या हिंदी में देखें।'
                  : 'Switch SpendWise labels and guides between English and Hindi.'}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                language === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('hi')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                language === 'hi'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              हिंदी (Hindi)
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                {isHi ? 'SQLite डेटाबेस बैकअप' : 'SQLite Database Backup'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isHi
                  ? 'अपने व्यक्तिगत INCOMES, EXPENSES और BUDGETS रिकॉर्ड की JSON बैकअप कॉपी डाउनलोड करें।'
                  : 'Export a local JSON backup of your USERS profile, INCOMES, EXPENSES, and BUDGETS tables.'}
              </p>
            </div>
          </div>

          {backupErr && (
            <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {backupErr}
            </div>
          )}
          {backupMsg && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
              {backupMsg}
            </div>
          )}

          <button
            type="button"
            disabled={backupLoading}
            onClick={handleBackupDownload}
            className="px-4 py-2 text-sm font-medium bg-[#293345] hover:bg-[#1e2636] dark:bg-indigo-600 dark:hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>
              {backupLoading
                ? isHi
                  ? 'बैकअप तैयार हो रहा है...'
                  : 'Exporting backup...'
                : isHi
                  ? 'SQLite बैकअप डाउनलोड करें'
                  : 'Download Database Backup'}
            </span>
          </button>
        </div>
      </div>

      {/* Delete Own Account (for registered user accounts) */}
      {!isDemoUser && (
        <form
          onSubmit={handleDeleteAccount}
          className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <Trash2 className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-display">
                {isHi ? 'अपना अकाउंट स्थायी रूप से हटाएँ' : 'Delete Account & Personal Data'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isGoogleAccount
                  ? isHi
                    ? 'अकाउंट और सभी SQLite रिकॉर्ड स्थायी रूप से हटाने के लिए DELETE टाइप करें।'
                    : 'Type DELETE to permanently erase your account and all SQLite records.'
                  : isHi
                    ? 'पासवर्ड की पुष्टि करने पर आपके सभी आय, खर्च, बजट और सेशन रिकॉर्ड स्थायी रूप से हट जाएंगे।'
                    : 'Confirm with your current password to permanently erase your account and all SQLite records.'}
              </p>
            </div>
          </div>

          {deleteErr && (
            <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {deleteErr}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type={isGoogleAccount ? 'text' : 'password'}
              required
              placeholder={
                isGoogleAccount
                  ? isHi
                    ? 'पुष्टि के लिए DELETE लिखें'
                    : 'Type DELETE to confirm'
                  : isHi
                    ? 'पुष्टि के लिए पासवर्ड दर्ज करें'
                    : 'Enter password to confirm'
              }
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              className="flex-1 px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={deletingAcc}
              className="px-4 py-2 text-sm font-medium bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              {deletingAcc
                ? isHi
                  ? 'हटाया जा रहा है...'
                  : 'Deleting...'
                : isHi
                  ? 'अकाउंट हटाएँ'
                  : 'Delete My Account'}
            </button>
          </div>
        </form>
      )}

      {/* Security & Data Management Commitments */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isHi
              ? 'सुरक्षा और डेटा प्रबंधन (Security & Data Management)'
              : 'Security & Data Management'}
          </p>
          <p>
            {isHi
              ? 'SpendWise में सॉल्टेड scrypt पासवर्ड हैशिंग, रिवोकेबल सेशन प्रमाणीकरण, पैरामीटराइज़्ड SQL क्वेरीज़ और user_id द्वारा डेटा अलगाव का उपयोग किया गया है। यह एक व्यक्तिगत रिकॉर्ड-कीपिंग टूल है जो सीधे बैंक अकाउंट से नहीं जुड़ता या ऑनलाइन पेमेंट शुरू नहीं करता।'
              : 'SpendWise protects accounts with salted scrypt password hashing, revocable server-tracked sessions, strict user_id record isolation, parameterized SQL queries, and input validation.'}
          </p>
        </div>
      </div>
    </div>
  );
};
