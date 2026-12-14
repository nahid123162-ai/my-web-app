import React, { useState } from 'react';
import {
  Globe,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  Building2,
  CreditCard,
  FileCheck2,
  KeyRound,
} from 'lucide-react';
import type { BrandingSetting, Language, UserRole } from '../types';
import { ROLE_LABELS, t } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallControls';

interface LoginPortalProps {
  lang: Language;
  onToggleLang: () => void;
  branding: BrandingSetting;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onStartPreview: (role?: UserRole) => void;
  authError: string | null;
  authNotice: string | null;
  isAuthenticating: boolean;
}

export const LoginPortal: React.FC<LoginPortalProps> = ({
  lang,
  onToggleLang,
  branding,
  onGoogleSignIn,
  onEmailSignIn,
  onPasswordReset,
  onStartPreview,
  authError,
  authNotice,
  isAuthenticating,
}) => {
  const [authTab, setAuthTab] = useState<'google' | 'email' | 'reset'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    await onEmailSignIn(email.trim(), password);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    await onPasswordReset(email.trim());
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Executive Header Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <BrandMark branding={branding} size="md" surface="light" />
          <div className="h-7 w-px bg-slate-200 hidden sm:block shrink-0" />
          <div className="min-w-0">
            <span className="font-display font-bold text-base sm:text-lg text-[#003B70] whitespace-nowrap block leading-tight">
              {t(lang, 'brandName')}
            </span>
            <span className="text-[11px] font-medium text-slate-500 hidden sm:block truncate">
              {branding.tagline || t(lang, 'tagline')}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton lang={lang} />
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#003B70] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-[#003B70]" />
            <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Institutional View */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Corporate Narrative & Governance Architecture */}
        <section className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#E31E24] tracking-wide uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E31E24]" />
            <span>{t(lang, 'disclaimer')}</span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 leading-[1.12] tracking-tight">
              {t(lang, 'tagline')}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              {lang === 'en'
                ? 'Enterprise multi-outlet Agent Banking command platform built for Bangladesh operations—enforcing strict outlet-level data isolation, atomic ATM card lifecycle transfers, KYC verification, attendance governance, and remittance compliance.'
                : 'বাংলাদেশব্যাপী এজেন্ট ব্যাংকিং আউটলেটগুলোর জন্য আধুনিক এন্টারপ্রাইজ পরিচালনা প্ল্যাটফর্ম — আউটলেট-ভিত্তিক ডেটা সুরক্ষা, এটিএম কার্ড ট্র্যাকিং ও ট্রান্সফার কনফার্মেশন, কেওয়াইসি, হাজিরা ও রেমিট্যান্স রিপোর্টিং।'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2">
              <div className="w-8 h-8 rounded-lg bg-[#003B70]/8 text-[#003B70] flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'en' ? 'Outlet Isolation' : 'আউটলেট ডেটা সুরক্ষা'}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {lang === 'en'
                  ? 'Every record enforces a validated outletId inside Firestore security rules.'
                  : 'প্রতিটি তথ্যে ফায়ারস্টোর রুলস দ্বারা আউটলেট আইডি যাচাইকৃত।'}
              </p>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2">
              <div className="w-8 h-8 rounded-lg bg-[#E31E24]/8 text-[#E31E24] flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'en' ? 'ATM Card Control' : 'এটিএম কার্ড ট্র্যাকিং'}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {lang === 'en'
                  ? 'Masked references only, dual-step transfer receipts, and single-delivery lock.'
                  : 'মাস্কড রেফারেন্স, ট্রান্সফার কনফার্মেশন এবং ডবল ডেলিভারি প্রতিরোধ।'}
              </p>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0A58CA] flex items-center justify-center">
                <FileCheck2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'en' ? '6 Role Tiers' : '৬টি রোল ও অডিট'}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {lang === 'en'
                  ? 'Super Admin, Owner, Manager, Employee, Sales & Area Managers.'
                  : 'সুপার অ্যাডমিন, মালিক, ম্যানেজার, কর্মচারী, সেলস ও এরিয়া ম্যানেজার।'}
              </p>
            </div>
          </div>
        </section>

        {/* Right: Enterprise Authentication Panel */}
        <section className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-[0_10px_30px_-12px_rgba(0,59,112,0.12)] space-y-6">
            {/* Official Logo + Product Identity */}
            <div className="flex flex-col items-center text-center gap-3 pb-5 border-b border-slate-100">
              <BrandMark branding={branding} size="lg" surface="light" />
              <div>
                <div className="font-display text-lg font-extrabold text-[#003B70] tracking-tight">
                  {t(lang, 'brandName')}
                </div>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  {branding.tagline || t(lang, 'tagline')}
                </p>
              </div>
            </div>

            {/* Method Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'google'}
                onClick={() => setAuthTab('google')}
                className={`py-2 px-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  authTab === 'google'
                    ? 'bg-white text-[#003B70] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Google SSO
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'email'}
                onClick={() => setAuthTab('email')}
                className={`py-2 px-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  authTab === 'email'
                    ? 'bg-white text-[#003B70] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'en' ? 'Email Login' : 'ইমেইল লগইন'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'reset'}
                onClick={() => setAuthTab('reset')}
                className={`py-2 px-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  authTab === 'reset'
                    ? 'bg-white text-[#003B70] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'en' ? 'Reset' : 'রিসেট'}
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#E31E24] font-medium">
                {authError}
              </div>
            )}

            {authNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                {authNotice}
              </div>
            )}

            {authTab === 'google' && (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={isAuthenticating}
                  onClick={onGoogleSignIn}
                  className="w-full py-3 px-4 bg-[#003B70] hover:bg-[#00284d] disabled:opacity-60 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2.5 transition-colors shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isAuthenticating ? 'Authenticating...' : t(lang, 'signInGoogle')}</span>
                </button>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {lang === 'en'
                    ? 'Authenticated via Firebase Authentication & Cloud Firestore. Primary Super Admin activates central controls automatically; new staff remain pending until outlet assignment.'
                    : 'ফায়ারবেস অথেন্টিকেশন ও ক্লাউড ফায়ারস্টোর দ্বারা সুরক্ষিত। নতুন কর্মীদের আউটলেট নির্ধারণ না করা পর্যন্ত পেন্ডিং অবস্থায় থাকে।'}
                </p>
              </div>
            )}

            {authTab === 'email' && (
              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="operator@outlet.com"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="w-full py-2.5 px-4 bg-[#003B70] hover:bg-[#00284d] text-white font-semibold text-sm rounded-xl transition-colors"
                >
                  {t(lang, 'signInEmail')}
                </button>
                <p className="text-[11px] text-slate-500">
                  Requires Email/Password enabled in Firebase Authentication &gt; Sign-in method.
                </p>
              </form>
            )}

            {authTab === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Registered Email
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="operator@outlet.com"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="w-full py-2.5 px-4 bg-[#E31E24] hover:bg-[#c3181e] text-white font-semibold text-sm rounded-xl transition-colors"
                >
                  {t(lang, 'resetPassword')}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <button
                type="button"
                onClick={() => onStartPreview('super_admin')}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl flex items-center justify-between transition-colors"
              >
                <span>{t(lang, 'previewModeBtn')}</span>
                <ArrowRight className="w-4 h-4 text-[#003B70]" />
              </button>
              <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-500 justify-center">
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((r, i) => (
                  <span key={r}>
                    {ROLE_LABELS[r][lang]}
                    {i < 5 ? ' · ' : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
