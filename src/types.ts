export type TransactionType = 'Income' | 'Expense';

export type TransactionSource = 'Manual' | 'CSV' | 'AA';

export type ExpenseCategory =
  | 'Food'
  | 'Shopping'
  | 'Travel'
  | 'Education'
  | 'Bills'
  | 'Healthcare'
  | 'Entertainment'
  | 'Other';

export type IncomeCategory =
  | 'Salary'
  | 'Business'
  | 'Freelancing'
  | 'Investments'
  | 'Other';

export type TransactionCategory = ExpenseCategory | IncomeCategory;

export type PaymentMethod =
  | 'Google Pay'
  | 'PhonePe'
  | 'Paytm'
  | 'PayPal'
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
  currency: string;
  created_at: string;
}

export interface BankAccount {
  id: number;
  user_id: number;
  bank_name: string;
  masked_number: string;
  sync_type: 'CSV' | 'AA';
  consent_status: 'ACTIVE' | 'PENDING' | 'REVOKED';
  consent_handle: string | null;
  last_synced_at: string | null;
  created_at: string;
}

export interface Transaction {
  id: number;
  user_id: number;
  account_id: number | null;
  bank_name?: string | null;
  masked_number?: string | null;
  date: string;
  description: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  payment_method: PaymentMethod;
  source: TransactionSource;
  tx_hash: string | null;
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

export interface ParsedPreviewRow {
  temp_id: string;
  date: string;
  description: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  payment_method: PaymentMethod;
  tx_hash: string;
  isDuplicate: boolean;
  isLikelySalary: boolean;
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
  recent_transactions: Transaction[];
  unread_notifications: number;
}
