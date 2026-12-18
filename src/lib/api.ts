import type {
  BankAccount,
  Budget,
  DashboardSummary,
  NotificationItem,
  ParsedPreviewRow,
  Transaction,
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
    if (res.status === 401 && hadToken) {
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
  register: (payload: { name: string; email: string; password: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  demoLogin: () =>
    apiFetch<{ token: string; user: User }>('/api/auth/demo', {
      method: 'POST',
    }),

  getDashboard: (month: string) =>
    apiFetch<DashboardSummary>(`/api/dashboard?month=${encodeURIComponent(month)}`),

  getTransactions: (params: Record<string, string>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
    const query = qs.toString();
    return apiFetch<{ transactions: Transaction[] }>(
      `/api/transactions${query ? `?${query}` : ''}`
    );
  },

  createTransaction: (payload: {
    date: string;
    description: string;
    amount: number;
    type: 'Income' | 'Expense';
    category: string;
    payment_method: string;
  }) =>
    apiFetch<{ transaction: Transaction }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTransaction: (
    id: number,
    payload: {
      date: string;
      description: string;
      amount: number;
      type: 'Income' | 'Expense';
      category: string;
      payment_method: string;
    }
  ) =>
    apiFetch<{ transaction: Transaction }>(`/api/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteTransaction: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/transactions/${id}`, {
      method: 'DELETE',
    }),

  previewCsvImport: (formData: FormData) =>
    apiFetch<{
      bank_name: string;
      masked_number: string;
      sync_type: 'CSV';
      rows: ParsedPreviewRow[];
    }>('/api/import/csv-preview', {
      method: 'POST',
      body: formData,
    }),

  initiateAA: (payload: { bank_name: string; last4: string; mobile: string }) =>
    apiFetch<{
      consent_handle: string;
      bank_name: string;
      masked_number: string;
      mode: string;
      consent_window_days: number;
    }>('/api/aa/initiate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fetchAA: (payload: {
    bank_name: string;
    last4: string;
    otp: string;
    consent_handle: string;
  }) =>
    apiFetch<{
      bank_name: string;
      masked_number: string;
      sync_type: 'AA';
      consent_handle: string;
      rows: ParsedPreviewRow[];
    }>('/api/aa/fetch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmImport: (payload: {
    bank_name: string;
    masked_number: string;
    sync_type: 'CSV' | 'AA';
    consent_handle?: string | null;
    rows: ParsedPreviewRow[];
  }) =>
    apiFetch<{ imported_count: number; skipped_duplicates: number }>('/api/import/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAccounts: () => apiFetch<{ accounts: BankAccount[] }>('/api/accounts'),

  revokeAccount: (id: number) =>
    apiFetch<{ revoked: boolean }>(`/api/aa/revoke/${id}`, { method: 'POST' }),

  deleteAccount: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/accounts/${id}`, { method: 'DELETE' }),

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
      by_income_source: Array<{ category: string; count: number; total: number }>;
      overall: { total_income: number; total_expenses: number };
    }>(`/api/reports?granularity=${encodeURIComponent(granularity)}&month=${encodeURIComponent(month)}`),

  getNotifications: () => apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationRead: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'POST' }),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  updateProfile: (name: string) =>
    apiFetch<{ user: User }>('/api/settings/profile', {
      method: 'PUT',
      body: JSON.stringify({ name }),
    }),

  updatePassword: (current_password: string, new_password: string) =>
    apiFetch<{ ok: boolean }>('/api/settings/password', {
      method: 'PUT',
      body: JSON.stringify({ current_password, new_password }),
    }),
};
