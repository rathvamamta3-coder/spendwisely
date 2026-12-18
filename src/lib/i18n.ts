import type { Language } from '../types';

export const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Transportation',
  'Education',
  'Entertainment',
  'Bills',
  'Healthcare',
  'Other',
] as const;

export const INCOME_SOURCES = [
  'Salary',
  'Allowance',
  'Freelancing',
  'Business',
  'Investments',
  'Other',
] as const;

export const PAYMENT_METHODS = [
  'Google Pay',
  'PhonePe',
  'Paytm',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'UPI',
  'Other',
] as const;

export const TRANSLATIONS: Record<
  Language,
  {
    appTagline: string;
    navDashboard: string;
    navIncome: string;
    navExpenses: string;
    navReports: string;
    navBudget: string;
    navNotifications: string;
    navSettings: string;
    logout: string;
    addIncome: string;
    addExpense: string;
    totalIncome: string;
    totalExpenses: string;
    availableBalance: string;
    monthlyBudget: string;
    dashboardTitle: string;
    incomeTitle: string;
    incomeSubtitle: string;
    expenseTitle: string;
    expenseSubtitle: string;
    reportsTitle: string;
    reportsSubtitle: string;
    budgetTitle: string;
    notificationsTitle: string;
    settingsTitle: string;
    save: string;
    cancel: string;
    edit: string;
    delete: string;
    downloadPdf: string;
    signIn: string;
    createAccount: string;
    openDemo: string;
    back: string;
  }
> = {
  en: {
    appTagline: 'Personal Expense Tracker',
    navDashboard: 'Dashboard',
    navIncome: 'Income',
    navExpenses: 'Expenses',
    navReports: 'Reports',
    navBudget: 'Budget',
    navNotifications: 'Notifications',
    navSettings: 'Settings',
    logout: 'Logout',
    addIncome: 'Add Income',
    addExpense: 'Add Expense',
    totalIncome: 'Total Income',
    totalExpenses: 'Total Expenses',
    availableBalance: 'Available Balance',
    monthlyBudget: 'Monthly Budget',
    dashboardTitle: 'Dashboard Summary',
    incomeTitle: 'Income Management',
    incomeSubtitle: 'Record income source, amount, and income date in your personal ledger.',
    expenseTitle: 'Expense Management',
    expenseSubtitle: 'Record daily expenses, choose category and payment method, and edit or delete entries.',
    reportsTitle: 'Financial Reports',
    reportsSubtitle: 'Review organized income and expense records across daily, weekly, monthly, and yearly views.',
    budgetTitle: 'Monthly Budget Planner',
    notificationsTitle: 'Notifications & Alerts',
    settingsTitle: 'Profile, Language & Backup',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    downloadPdf: 'Download PDF',
    signIn: 'Sign In',
    createAccount: 'Create Account',
    openDemo: 'Open Live Demo',
    back: 'Back',
  },
  hi: {
    appTagline: 'पर्सनल एक्सपेंस ट्रैकर',
    navDashboard: 'डैशबोर्ड',
    navIncome: 'आय (Income)',
    navExpenses: 'खर्च (Expenses)',
    navReports: 'रिपोर्ट्स',
    navBudget: 'बजट',
    navNotifications: 'नोटिफिकेशन',
    navSettings: 'सेटिंग्स और बैकअप',
    logout: 'लॉगआउट',
    addIncome: 'आय जोड़ें',
    addExpense: 'खर्च जोड़ें',
    totalIncome: 'कुल आय',
    totalExpenses: 'कुल खर्च',
    availableBalance: 'उपलब्ध शेष राशि',
    monthlyBudget: 'मासिक बजट',
    dashboardTitle: 'डैशबोर्ड सारांश',
    incomeTitle: 'आय प्रबंधन (Income)',
    incomeSubtitle: 'आय का स्रोत, राशि और तारीख अपने व्यक्तिगत रिकॉर्ड में दर्ज करें।',
    expenseTitle: 'खर्च प्रबंधन (Expenses)',
    expenseSubtitle: 'दैनिक खर्च जोड़ें, श्रेणी और पेमेंट मेथड चुनें, और पुराने रिकॉर्ड बदलें या हटाएँ।',
    reportsTitle: 'वित्तीय रिपोर्ट्स (Reports)',
    reportsSubtitle: 'दैनिक, साप्ताहिक, मासिक और वार्षिक आय व खर्च का व्यवस्थित विवरण देखें।',
    budgetTitle: 'मासिक बजट योजना',
    notificationsTitle: 'नोटिफिकेशन और अलर्ट',
    settingsTitle: 'प्रोफ़ाइल, भाषा और बैकअप',
    save: 'सेव करें',
    cancel: 'रद्द करें',
    edit: 'बदलें',
    delete: 'हटाएँ',
    downloadPdf: 'PDF डाउनलोड करें',
    signIn: 'साइन इन',
    createAccount: 'नया अकाउंट बनाएँ',
    openDemo: 'लाइव डेमो खोलें',
    back: 'वापस जाएँ',
  },
};
