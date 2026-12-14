import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  UserCheck,
  CalendarClock,
  Banknote,
  CreditCard,
  FolderKanban,
  TrendingUp,
  Bell,
  Settings,
  Search,
  Globe,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Calendar,
  ChevronDown,
} from 'lucide-react';
import type { BrandingSetting, Language, NavTab, Outlet, UserProfile, UserRole } from '../types';
import { NAV_LABELS, ROLE_LABELS, t } from '../i18n/translations';
import { isGlobalRole } from '../utils/domainRules';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallControls';

interface AppShellProps {
  lang: Language;
  onToggleLang: () => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: UserProfile;
  outlets: Outlet[];
  selectedOutletId: string;
  onChangeOutlet: (outletId: string) => void;
  unreadNotifications: number;
  branding: BrandingSetting;
  isPreviewMode: boolean;
  onSwitchPreviewRole?: (role: UserRole) => void;
  onOpenSearch: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'outlets', icon: Building2 },
  { id: 'employees', icon: Users },
  { id: 'kyc_customers', icon: UserCheck },
  { id: 'attendance_leave', icon: CalendarClock },
  { id: 'remittances', icon: Banknote },
  { id: 'atm_cards', icon: CreditCard },
  { id: 'documents_reports', icon: FolderKanban },
  { id: 'regional_panels', icon: TrendingUp },
  { id: 'audit_notifications', icon: Bell },
  { id: 'settings_guide', icon: Settings },
];

export const AppShell: React.FC<AppShellProps> = ({
  lang,
  onToggleLang,
  activeTab,
  onSelectTab,
  user,
  outlets,
  selectedOutletId,
  onChangeOutlet,
  unreadNotifications,
  branding,
  isPreviewMode,
  onSwitchPreviewRole,
  onOpenSearch,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.id === 'regional_panels') {
      return user.role === 'super_admin' || user.role === 'sales_manager' || user.role === 'area_manager';
    }
    return true;
  });

  const formattedDate = useMemo(() => {
    return new Date().toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [lang]);

  const initials = useMemo(() => {
    const parts = (user.displayName || 'User').trim().split(/\s+/);
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'U';
  }, [user.displayName]);

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Deep Navy Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col bg-gradient-to-b from-[#00284D] to-[#003B70] text-white shrink-0 border-r border-[#001F3D] transition-all duration-200 print:hidden ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[272px]'
        }`}
      >
        {/* Sidebar Brand Zone */}
        <div className="px-3.5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'justify-center w-full' : ''}`}>
            <BrandMark branding={branding} size="xs" surface="dark" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-display font-bold text-[13px] tracking-tight text-white leading-tight whitespace-nowrap">
                  {t(lang, 'brandName')}
                </div>
                <div className="text-[11px] text-blue-200/80 truncate mt-0.5">
                  {ROLE_LABELS[user.role][lang]}
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              aria-label="Collapse sidebar"
              onClick={() => setSidebarCollapsed(true)}
              className="p-1.5 rounded-lg text-blue-200/80 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              title="Collapse navigation"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="px-2 pt-3 flex justify-center">
            <button
              type="button"
              aria-label="Expand sidebar"
              onClick={() => setSidebarCollapsed(false)}
              className="p-2 rounded-lg text-blue-200/80 hover:text-white hover:bg-white/10 transition-colors"
              title="Expand navigation"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Links with Subtle Red Active Indicator */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1" aria-label="Main navigation">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={sidebarCollapsed ? NAV_LABELS[item.id][lang] : undefined}
                className={`relative w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-lg text-[13px] font-medium transition-colors text-left group ${
                  active
                    ? 'bg-white/14 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'text-blue-100/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#E31E24]"
                  />
                )}
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      active ? 'text-[#FF6B6F]' : 'text-blue-200/80 group-hover:text-white'
                    }`}
                  />
                  {!sidebarCollapsed && <span className="truncate">{NAV_LABELS[item.id][lang]}</span>}
                </span>
                {!sidebarCollapsed && item.id === 'audit_notifications' && unreadNotifications > 0 && (
                  <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#E31E24] text-white">
                    {unreadNotifications}
                  </span>
                )}
                {sidebarCollapsed && item.id === 'audit_notifications' && unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E31E24]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Profile & Logout */}
        <div className="p-3 border-t border-white/10 space-y-2.5">
          {!sidebarCollapsed ? (
            <div className="px-1.5 space-y-0.5">
              <div className="text-xs font-semibold text-white truncate">{user.displayName}</div>
              <div className="text-[11px] text-blue-200/70 truncate">{user.email}</div>
            </div>
          ) : (
            <div
              className="w-9 h-9 mx-auto rounded-lg bg-white/12 text-white text-xs font-bold flex items-center justify-center"
              title={user.displayName}
            >
              {initials}
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={sidebarCollapsed ? t(lang, 'logout') : undefined}
            className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-[#E31E24] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>{t(lang, 'logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Touch-Friendly Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-gradient-to-b from-[#00284D] to-[#003B70] text-white flex flex-col z-10 h-full shadow-2xl">
            <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandMark branding={branding} size="sm" surface="dark" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm truncate">{t(lang, 'brandName')}</div>
                  <div className="text-[11px] text-blue-200/80 truncate">{ROLE_LABELS[user.role][lang]}</div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10 min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`relative w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                      active ? 'bg-white/15 text-white font-semibold' : 'text-blue-100/85 hover:bg-white/10'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#E31E24]"
                      />
                    )}
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF6B6F]' : 'text-blue-200'}`} />
                      <span className="truncate">{NAV_LABELS[item.id][lang]}</span>
                    </span>
                    {item.id === 'audit_notifications' && unreadNotifications > 0 && (
                      <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#E31E24] text-white">
                        {unreadNotifications}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-3">
              {isGlobalRole(user.role) && outlets.length > 0 && (
                <div>
                  <label htmlFor="mobile-outlet-select" className="block text-[11px] text-blue-200 mb-1">
                    Authorized Outlet Scope
                  </label>
                  <select
                    id="mobile-outlet-select"
                    value={selectedOutletId}
                    onChange={(e) => onChangeOutlet(e.target.value)}
                    className="w-full text-xs font-medium rounded-lg px-3 py-2 bg-white text-slate-900"
                  >
                    <option value="ALL">{t(lang, 'allOutlets')}</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.outletCode} · {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2.5 px-3 rounded-lg bg-[#E31E24] text-white text-xs font-semibold flex items-center justify-center gap-2 min-h-[44px]"
              >
                <LogOut className="w-4 h-4" />
                <span>{t(lang, 'logout')}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {isPreviewMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 print:hidden">
            <span className="font-medium">{t(lang, 'previewBanner')}</span>
            {onSwitchPreviewRole && (
              <div className="flex items-center gap-2">
                <label htmlFor="preview-role-select" className="font-semibold whitespace-nowrap">
                  Role Preview:
                </label>
                <select
                  id="preview-role-select"
                  value={user.role}
                  onChange={(e) => onSwitchPreviewRole(e.target.value as UserRole)}
                  className="bg-white border border-amber-300 rounded-md px-2.5 py-1 text-xs font-semibold text-slate-900"
                >
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role][lang]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Executive Top Application Header */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
          <div className="px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <Menu className="w-5 h-5" />
              </button>

              <BrandMark branding={branding} size="sm" surface="light" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#003B70] truncate sm:hidden">
                  {t(lang, 'brandName')}
                </div>
                <div className="text-[11px] font-semibold text-[#003B70] truncate hidden sm:block">
                  {t(lang, 'brandName')} · {NAV_LABELS[activeTab][lang]}
                </div>
                <h1 className="hidden sm:block font-display text-lg font-bold text-slate-900 truncate">
                  {NAV_LABELS[activeTab][lang]}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Live Date Display */}
              <div className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-600 font-mono-tabular whitespace-nowrap">
                <Calendar className="w-3.5 h-3.5 text-[#003B70]" />
                <span>{formattedDate}</span>
              </div>

              {/* Authorized Outlet Selector */}
              {isGlobalRole(user.role) && outlets.length > 0 ? (
                <select
                  aria-label="Filter by outlet"
                  value={selectedOutletId}
                  onChange={(e) => onChangeOutlet(e.target.value)}
                  className="hidden sm:block text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-800 max-w-[195px] focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                >
                  <option value="ALL">{t(lang, 'allOutlets')}</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.outletCode} · {o.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-lg bg-[#003B70]/8 text-[#003B70] text-xs font-mono-tabular font-semibold whitespace-nowrap">
                  {user.outletId}
                </div>
              )}

              {/* Global Search Trigger */}
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Global Search"
                className="inline-flex items-center justify-center gap-2 px-2.5 md:px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap min-w-[36px] min-h-[36px]"
              >
                <Search className="w-3.5 h-3.5 text-[#003B70]" />
                <span className="hidden md:inline">Search</span>
              </button>

              {/* In-App PWA Install Button (Android / Desktop / iOS) */}
              <PWAInstallButton lang={lang} compact />

              {/* Language Switcher */}
              <button
                type="button"
                onClick={onToggleLang}
                aria-label="Switch language"
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 text-xs font-semibold text-[#003B70] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap min-h-[36px]"
              >
                <Globe className="w-3.5 h-3.5 hidden sm:inline" />
                <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
              </button>

              {/* Notifications Bell */}
              <button
                type="button"
                onClick={() => onSelectTab('audit_notifications')}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 text-[10px] font-mono-tabular font-bold bg-[#E31E24] text-white rounded flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {/* Profile Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-label="Operator profile"
                  className="inline-flex items-center gap-2 pl-1.5 pr-1.5 xl:pr-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors min-h-[36px]"
                >
                  <span className="w-6 h-6 rounded-md bg-[#003B70] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <span className="hidden xl:block text-xs font-semibold text-slate-800 max-w-[165px] truncate">
                    {user.displayName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3.5 z-40 space-y-3 text-xs">
                    <div className="space-y-0.5 border-b border-slate-100 pb-2.5">
                      <div className="font-bold text-slate-900 truncate">{user.displayName}</div>
                      <div className="text-slate-500 truncate">{user.email}</div>
                      <div className="pt-1 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#003B70]/10 text-[#003B70] font-semibold text-[11px]">
                          {ROLE_LABELS[user.role][lang]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono-tabular text-[11px]">
                          {user.outletId}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onSelectTab('settings_guide');
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 text-slate-700 font-medium flex items-center gap-2"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#003B70]" />
                      <span>{NAV_LABELS.settings_guide[lang]}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-red-50 text-[#E31E24] font-semibold flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t(lang, 'logout')}</span>
                    </button>
                  </div>
                </>
              )}
              </div>
            </div>
          </div>

          <div className="sm:hidden border-t border-slate-100 px-3.5 py-1.5 bg-slate-50/70 flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold text-slate-900 truncate">
              {NAV_LABELS[activeTab][lang]}
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
              {formattedDate}
            </span>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto print:p-0">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span>{t(lang, 'disclaimer')}</span>
          <span className="font-medium text-[#003B70]">{branding.tagline || t(lang, 'tagline')}</span>
        </footer>
      </div>
    </div>
  );
};
