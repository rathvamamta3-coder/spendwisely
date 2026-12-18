export type Language = 'en' | 'hi';

export type ExpenseCategory =
  | 'Food'
  | 'Shopping'
  | 'Transportation'
  | 'Education'
  | 'Entertainment'
  | 'Bills'
  | 'Healthcare'
  | 'Other';

export type IncomeSource =
  | 'Salary'
  | 'Allowance'
  | 'Freelancing'
  | 'Business'
  | 'Investments'
  | 'Other';

export type PaymentMethod =
  | 'Google Pay'
  | 'PhonePe'
  | 'Paytm'
  | 'Cash'
  | 'Debit Card'
  | 'Credit Card'
  | 'Net Banking'
  | 'UPI'
  | 'Other';

export interface User {
  id: number;
  name: string;
  email: string;
  email_verified: number;
  auth_provider: 'password' | 'google';
  avatar_url: string;
  given_name: string;
  family_name: string;
  google_sub: string;
  last_google_sync: string;
  phone: string;
  two_factor_enabled: number;
  created_at: string;
}

export interface OtpChallengeResponse {
  requires_otp: boolean;
  purpose?: 'register_verify' | 'login_2fa' | 'profile_update' | 'toggle_2fa';
  challenge_token?: string;
  masked_email?: string;
  expires_in_sec?: number;
  delivery_mode?: 'gmail_api' | 'smtp' | 'preview';
  preview_otp?: string;
  token?: string;
  user?: User;
}

export interface IncomeRecord {
  id: number;
  user_id: number;
  source: string;
  amount: number;
  income_date: string;
  created_at: string;
}

export interface ExpenseRecord {
  id: number;
  user_id: number;
  title: string;
  amount: number;
  category: ExpenseCategory;
  payment_method: PaymentMethod;
  expense_date: string;
  created_at: string;
}

export interface Budget {
  id: number;
  user_id: number;
  month_year: string;
  limit_amount: number;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  level: 'info' | 'success' | 'warning' | 'alert';
  is_read: number;
  created_at: string;
}

export interface DashboardSummary {
  month_year: string;
  total_income: number;
  total_expenses: number;
  available_balance: number;
  month_income: number;
  month_expenses: number;
  budget: Budget | null;
  budget_percent: number;
  budget_status: 'none' | 'normal' | 'warning' | 'exceeded';
  category_breakdown: Array<{ category: string; total: number }>;
  payment_method_breakdown: Array<{ payment_method: string; total: number }>;
  monthly_trend: Array<{ month: string; income: number; expenses: number }>;
  recent_incomes: IncomeRecord[];
  recent_expenses: ExpenseRecord[];
  unread_notifications: number;
}

export interface SessionInfo {
  id: number;
  user_agent: string;
  created_at: string;
  expires_at: number;
  is_current: boolean;
}
