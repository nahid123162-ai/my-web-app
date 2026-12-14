import type { Language, NavTab, UserRole } from '../types';

export const ROLE_LABELS: Record<UserRole, { en: string; bn: string }> = {
  super_admin: { en: 'Super Admin', bn: 'সুপার অ্যাডমিন' },
  outlet_owner: { en: 'Outlet Owner', bn: 'আউটলেট মালিক' },
  outlet_manager: { en: 'Outlet Manager', bn: 'আউটলেট ম্যানেজার' },
  employee: { en: 'Employee', bn: 'কর্মচারী' },
  sales_manager: { en: 'Sales Manager', bn: 'সেলস ম্যানেজার' },
  area_manager: { en: 'Area Manager', bn: 'এরিয়া ম্যানেজার' },
};

export const NAV_LABELS: Record<NavTab, { en: string; bn: string }> = {
  dashboard: { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  outlets: { en: 'Outlet Management', bn: 'আউটলেট ব্যবস্থাপনা' },
  employees: { en: 'Employees & Roles', bn: 'কর্মচারী ও রোল' },
  kyc_customers: { en: 'KYC & Customers', bn: 'কেওয়াইসি ও গ্রাহক' },
  attendance_leave: { en: 'Attendance & Leave', bn: 'হাজিরা ও ছুটি' },
  remittances: { en: 'Remittance', bn: 'রেমিট্যান্স' },
  atm_cards: { en: 'ATM Card Tracking', bn: 'এটিএম কার্ড ট্র্যাকিং' },
  documents_reports: { en: 'Documents & Reports', bn: 'ডকুমেন্ট ও রিপোর্ট' },
  regional_panels: { en: 'Sales & Area Panels', bn: 'সেলস ও এরিয়া প্যানেল' },
  audit_notifications: { en: 'Audit & Alerts', bn: 'অডিট ও বিজ্ঞপ্তি' },
  settings_guide: { en: 'Settings & Firebase', bn: 'সেটিংস ও গাইড' },
};

export const UI_TEXT = {
  en: {
    brandName: 'DBBL AGENT PRO',
    tagline: 'Smart Banking. Smarter Management.',
    disclaimer: 'Independent Agent Banking Management Platform · Not an official DBBL application',
    signInGoogle: 'Sign in with Google',
    signInEmail: 'Sign in with Email',
    resetPassword: 'Reset Password',
    previewModeBtn: 'Explore Interactive Preview',
    previewBanner: 'Interactive Preview Mode — Sign in with Google to save records to Cloud Firestore',
    globalSearchPlaceholder: 'Search outlets, cards, KYC, customers, remittance...',
    allOutlets: 'All Authorized Outlets',
    logout: 'Sign Out',
    addRecord: 'Add Record',
    save: 'Save Changes',
    cancel: 'Cancel',
    confirm: 'Confirm',
    edit: 'Edit',
    exportPdf: 'Export PDF',
    exportExcel: 'Export Excel',
    loading: 'Loading workspace data...',
    emptyState: 'No records found matching your current filter.',
    initWorkspace: 'Initialize Starter Outlets & Records',
  },
  bn: {
    brandName: 'DBBL AGENT PRO',
    tagline: 'স্মার্ট ব্যাংকিং। আরও স্মার্ট ব্যবস্থাপনা।',
    disclaimer: 'স্বাধীন এজেন্ট ব্যাংকিং ম্যানেজমেন্ট প্ল্যাটফর্ম · এটি কোনো অফিসিয়াল DBBL অ্যাপ নয়',
    signInGoogle: 'গুগল দিয়ে সাইন ইন করুন',
    signInEmail: 'ইমেইল দিয়ে সাইন ইন করুন',
    resetPassword: 'পাসওয়ার্ড রিসেট',
    previewModeBtn: 'ইন্টারঅ্যাক্টিভ প্রিভিউ দেখুন',
    previewBanner: 'প্রিভিউ মোড চালু আছে — ক্লাউড ফায়ারস্টোরে সংরক্ষণ করতে গুগল দিয়ে সাইন ইন করুন',
    globalSearchPlaceholder: 'আউটলেট, কার্ড, কেওয়াইসি, গ্রাহক বা রেমিট্যান্স খুঁজুন...',
    allOutlets: 'সকল অনুমোদিত আউটলেট',
    logout: 'সাইন আউট',
    addRecord: 'নতুন যোগ করুন',
    save: 'সংরক্ষণ করুন',
    cancel: 'বাতিল',
    confirm: 'নিশ্চিত করুন',
    edit: 'সম্পাদনা',
    exportPdf: 'পিডিএফ ডাউনলোড',
    exportExcel: 'এক্সেল ডাউনলোড',
    loading: 'তথ্য লোড হচ্ছে...',
    emptyState: 'বর্তমান ফিল্টারে কোনো তথ্য পাওয়া যায়নি।',
    initWorkspace: 'প্রাথমিক আউটলেট ও ডেটা তৈরি করুন',
  },
} as const;

export function t(lang: Language, key: keyof typeof UI_TEXT.en): string {
  return UI_TEXT[lang][key];
}
