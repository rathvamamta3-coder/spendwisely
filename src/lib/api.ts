import type {
  Budget,
  DashboardSummary,
  ExpenseCategory,
  ExpenseRecord,
  IncomeRecord,
  NotificationItem,
  OtpChallengeResponse,
  PaymentMethod,
  SessionInfo,
  User,
} from '../types';

// Session token is held strictly in JS memory (never localStorage or sessionStorage).
let authToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const hadToken = Boolean(authToken);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const isSessionInvalid =
      typeof data === 'object' &&
      data !== null &&
      'code' in data &&
      (data as { code?: unknown }).code === 'SESSION_INVALID';
    if (res.status === 401 && hadToken && isSessionInvalid) {
      authToken = null;
      onUnauthorizedHandler?.();
    }
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : 'Request failed. Please try again.';
    throw new Error(message);
  }
  return data as T;
}

export function formatINR(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '-' : ''}₹${formatted}`;
}

export function getCurrentMonthYear(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthYear: string): string {
  const [y, m] = monthYear.split('-').map(Number);
  if (!y || !m) return monthYear;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const api = {
  register: (payload: {
    name: string;
    email: string;
    password: string;
    enable_2fa: boolean;
    gmail_access_token?: string | null;
  }) =>
    apiFetch<OtpChallengeResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  googleLogin: (access_token: string) =>
    apiFetch<{ requires_otp: boolean; token: string; user: User }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ access_token }),
    }),

  syncGoogleProfile: (access_token: string) =>
    apiFetch<{ user: User }>('/api/settings/google-sync', {
      method: 'POST',
      body: JSON.stringify({ access_token }),
    }),

  login: (payload: { email: string; password: string; gmail_access_token?: string | null }) =>
    apiFetch<OtpChallengeResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyAuthOtp: (payload: { challenge_token: string; otp: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resendAuthOtp: (challenge_token: string, gmail_access_token?: string | null) =>
    apiFetch<OtpChallengeResponse>('/api/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ challenge_token, gmail_access_token }),
    }),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  logoutAll: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout-all', {
      method: 'POST',
    }),

  getDashboard: (month: string) =>
    apiFetch<DashboardSummary>(`/api/dashboard?month=${encodeURIComponent(month)}`),

  getIncomes: (params: Record<string, string>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
    const query = qs.toString();
    return apiFetch<{ incomes: IncomeRecord[] }>(`/api/incomes${query ? `?${query}` : ''}`);
  },

  createIncome: (payload: { source: string; amount: number; income_date: string }) =>
    apiFetch<{ income: IncomeRecord }>('/api/incomes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateIncome: (
    id: number,
    payload: { source: string; amount: number; income_date: string }
  ) =>
    apiFetch<{ income: IncomeRecord }>(`/api/incomes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteIncome: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/incomes/${id}`, {
      method: 'DELETE',
    }),

  getExpenses: (params: Record<string, string>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
    const query = qs.toString();
    return apiFetch<{ expenses: ExpenseRecord[] }>(`/api/expenses${query ? `?${query}` : ''}`);
  },

  createExpense: (payload: {
    title: string;
    amount: number;
    category: ExpenseCategory;
    payment_method: PaymentMethod;
    expense_date: string;
  }) =>
    apiFetch<{ expense: ExpenseRecord }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateExpense: (
    id: number,
    payload: {
      title: string;
      amount: number;
      category: ExpenseCategory;
      payment_method: PaymentMethod;
      expense_date: string;
    }
  ) =>
    apiFetch<{ expense: ExpenseRecord }>(`/api/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteExpense: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/expenses/${id}`, {
      method: 'DELETE',
    }),

  getBudgets: (month: string) =>
    apiFetch<{
      month_year: string;
      budget: Budget | null;
      spent: number;
      history: Array<Budget & { spent_amount: number }>;
      category_breakdown: Array<{ category: string; total: number }>;
    }>(`/api/budgets?month=${encodeURIComponent(month)}`),

  saveBudget: (payload: { month_year: string; limit_amount: number }) =>
    apiFetch<{ budget: Budget }>('/api/budgets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReports: (granularity: string, month: string) =>
    apiFetch<{
      granularity: string;
      month_year: string;
      series: Array<{ label: string; income: number; expenses: number }>;
      by_category: Array<{ category: string; count: number; total: number }>;
      by_payment_method: Array<{ payment_method: string; count: number; total: number }>;
      by_income_source: Array<{ source: string; count: number; total: number }>;
      overall: { total_income: number; total_expenses: number };
    }>(`/api/reports?granularity=${encodeURIComponent(granularity)}&month=${encodeURIComponent(month)}`),

  getNotifications: () => apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationRead: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'POST' }),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  requestProfileOtp: (payload: {
    name: string;
    email: string;
    gmail_access_token?: string | null;
  }) =>
    apiFetch<OtpChallengeResponse>('/api/settings/profile/request-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyProfileOtp: (payload: { challenge_token: string; otp: string }) =>
    apiFetch<{ user: User }>('/api/settings/profile/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateContactPhone: (phone: string) =>
    apiFetch<{ user: User }>('/api/settings/phone', {
      method: 'PATCH',
      body: JSON.stringify({ phone }),
    }),

  resendSettingsOtp: (challenge_token: string, gmail_access_token?: string | null) =>
    apiFetch<OtpChallengeResponse>('/api/settings/profile/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ challenge_token, gmail_access_token }),
    }),

  request2faOtp: (enable: boolean, gmail_access_token?: string | null) =>
    apiFetch<OtpChallengeResponse>('/api/settings/2fa/request-otp', {
      method: 'POST',
      body: JSON.stringify({ enable, gmail_access_token }),
    }),

  verify2faOtp: (payload: { challenge_token: string; otp: string }) =>
    apiFetch<{ user: User }>('/api/settings/2fa/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePassword: async (current_password: string, new_password: string) => {
    const res = await apiFetch<{ ok: boolean; token?: string }>('/api/settings/password', {
      method: 'PUT',
      body: JSON.stringify({ current_password, new_password }),
    });
    if (res.token) {
      authToken = res.token;
    }
    return res;
  },

  getSessions: () => apiFetch<{ sessions: SessionInfo[] }>('/api/settings/sessions'),

  deleteAccount: (payload: { password?: string; confirm_text?: string }) =>
    apiFetch<{ deleted: boolean }>('/api/settings/account', {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }),

  downloadBackup: async () => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    const res = await fetch('/api/backup', { headers });
    if (!res.ok) throw new Error('Unable to export database backup.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spendwise-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
