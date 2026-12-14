import React, { useMemo } from 'react';
import {
  Building2,
  Users,
  UserCheck,
  CreditCard,
  Banknote,
  ArrowRight,
  Database,
  Activity,
  CheckSquare,
  ShieldAlert,
} from 'lucide-react';
import type { Language, NavTab, UserProfile, WorkspaceData } from '../types';
import {
  computeDashboardSummary,
  filterByOutletScope,
  formatBDT,
  isGlobalRole,
} from '../utils/domainRules';
import {
  buildPendingTasksQueue,
  buildRecentActivitiesFeed,
  computeCardInventorySummaryExtended,
  computeMonthlyPerformance,
  computeOutletPerformanceMetrics,
  getGlobalScopedOutlets,
} from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  AtmLifecycleDonutChart,
  EmptyStateCard,
  EnterpriseCard,
  MonthlyPerformanceChart,
  OutletPerformanceChart,
  StatusBadge,
  getStatusTone,
} from './EnterprisePrimitives';

interface DashboardViewProps {
  lang: Language;
  user: UserProfile;
  data: WorkspaceData;
  selectedOutletId: string;
  isPreviewMode: boolean;
  onNavigate: (tab: NavTab) => void;
  onSeedFirestore?: () => Promise<void>;
  isSeeding?: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  user,
  data,
  selectedOutletId,
  isPreviewMode,
  onNavigate,
  onSeedFirestore,
  isSeeding,
}) => {
  const scopedOutlets = useMemo(
    () => getGlobalScopedOutlets(user, data, selectedOutletId),
    [user, data, selectedOutletId]
  );

  const scopedEmployees = useMemo(
    () => filterByOutletScope(user, data.employees, selectedOutletId),
    [user, data.employees, selectedOutletId]
  );
  const scopedCustomers = useMemo(
    () => filterByOutletScope(user, data.customers, selectedOutletId),
    [user, data.customers, selectedOutletId]
  );
  const scopedKyc = useMemo(
    () => filterByOutletScope(user, data.kycRecords, selectedOutletId),
    [user, data.kycRecords, selectedOutletId]
  );
  const scopedRemittances = useMemo(
    () => filterByOutletScope(user, data.remittances, selectedOutletId),
    [user, data.remittances, selectedOutletId]
  );
  const scopedCards = useMemo(
    () => filterByOutletScope(user, data.atmCards, selectedOutletId),
    [user, data.atmCards, selectedOutletId]
  );
  const scopedLeaves = useMemo(
    () => filterByOutletScope(user, data.leaveRequests, selectedOutletId),
    [user, data.leaveRequests, selectedOutletId]
  );

  const summary = useMemo(
    () =>
      computeDashboardSummary({
        outlets: scopedOutlets,
        employees: scopedEmployees,
        customers: scopedCustomers,
        kycRecords: scopedKyc,
        remittances: scopedRemittances,
        atmCards: scopedCards,
        leaveRequests: scopedLeaves,
      }),
    [scopedOutlets, scopedEmployees, scopedCustomers, scopedKyc, scopedRemittances, scopedCards, scopedLeaves]
  );

  const extendedCards = useMemo(
    () => computeCardInventorySummaryExtended(scopedCards, data.atmCardTransfers),
    [scopedCards, data.atmCardTransfers]
  );

  const outletMetrics = useMemo(
    () =>
      computeOutletPerformanceMetrics(
        scopedOutlets,
        data.employees,
        data.kycRecords,
        data.remittances,
        data.atmCards
      ),
    [scopedOutlets, data.employees, data.kycRecords, data.remittances, data.atmCards]
  );

  const monthlyPerformance = useMemo(
    () =>
      computeMonthlyPerformance({
        remittances: scopedRemittances,
        kycRecords: scopedKyc,
        atmCards: scopedCards,
        monthsBack: 6,
      }),
    [scopedRemittances, scopedKyc, scopedCards]
  );

  const recentActivities = useMemo(
    () =>
      buildRecentActivitiesFeed({
        user,
        auditLogs: data.auditLogs,
        cardMovements: data.atmCardMovements,
        selectedOutletId,
        limit: 7,
      }),
    [user, data.auditLogs, data.atmCardMovements, selectedOutletId]
  );

  const pendingTasks = useMemo(
    () =>
      buildPendingTasksQueue({
        user,
        transfers: data.atmCardTransfers,
        kycRecords: data.kycRecords,
        leaveRequests: data.leaveRequests,
        remittances: data.remittances,
        selectedOutletId,
      }),
    [user, data.atmCardTransfers, data.kycRecords, data.leaveRequests, data.remittances, selectedOutletId]
  );

  if (user.status === 'pending' && !isPreviewMode) {
    return (
      <EnterpriseCard className="p-8 max-w-2xl mx-auto space-y-4">
        <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          {lang === 'en' ? 'Account Awaiting Outlet Assignment' : 'অ্যাকাউন্ট অনুমোদনের অপেক্ষায়'}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {lang === 'en'
            ? `Your account (${user.email}) is registered in Firebase Authentication. Ask your Super Admin or Outlet Owner to assign your outlet ID and activate your role.`
            : `আপনার অ্যাকাউন্ট (${user.email}) নিবন্ধিত হয়েছে। অনুগ্রহ করে সুপার অ্যাডমিন বা আউটলেট মালিকের মাধ্যমে আপনার আউটলেট ও রোল সক্রিয় করুন।`}
        </p>
      </EnterpriseCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Empty Firestore Onboarding Banner */}
      {!isPreviewMode && user.role === 'super_admin' && data.outlets.length === 0 && onSeedFirestore && (
        <EnterpriseCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'en'
                ? 'Cloud Firestore Ready — No Outlets Registered Yet'
                : 'ক্লাউড ফায়ারস্টোর প্রস্তুত — এখনো কোনো আউটলেট যোগ করা হয়নি'}
            </h2>
            <p className="text-xs text-slate-600">
              {lang === 'en'
                ? 'Create starter Bangladesh outlets, employees, KYC register, remittance, and ATM card inventory with one click, or register outlets manually.'
                : 'এক ক্লিকে বাংলাদেশের আউটলেট, কর্মচারী, কেওয়াইসি, রেমিট্যান্স ও এটিএম কার্ড ডেটা তৈরি করুন অথবা ম্যানুয়ালি যোগ করুন।'}
            </p>
          </div>
          <button
            type="button"
            disabled={isSeeding}
            onClick={onSeedFirestore}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#003B70] hover:bg-[#00284d] text-white text-xs font-semibold rounded-xl shrink-0 transition-colors"
          >
            <Database className="w-4 h-4" />
            <span>{isSeeding ? 'Initializing...' : t(lang, 'initWorkspace')}</span>
          </button>
        </EnterpriseCard>
      )}

      {/* Executive KPI Summary Strip */}
      <section aria-label="Key operational metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <EnterpriseCard className="p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'en' ? 'Active Outlets' : 'সক্রিয় আউটলেট'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#003B70]/8 text-[#003B70] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 font-mono-tabular">
              {summary.activeOutlets}{' '}
              <span className="text-sm font-medium text-slate-400">/ {summary.totalOutlets}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {lang === 'en' ? 'Operational banking points' : 'পরিচালনাধীন এজেন্ট পয়েন্ট'}
            </div>
          </div>
        </EnterpriseCard>

        <EnterpriseCard className="p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'en' ? 'Active Staff' : 'সক্রিয় কর্মচারী'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0A58CA] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 font-mono-tabular">{summary.totalEmployees}</div>
            <div className="text-[11px] text-slate-500 mt-1">
              <span className="font-mono-tabular font-semibold text-amber-700">{summary.pendingLeaves}</span>{' '}
              {lang === 'en' ? 'pending leave requests' : 'টি ছুটির আবেদন অপেক্ষমাণ'}
            </div>
          </div>
        </EnterpriseCard>

        <EnterpriseCard className="p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'en' ? 'Customers & KYC' : 'গ্রাহক ও কেওয়াইসি'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 font-mono-tabular">{summary.totalCustomers}</div>
            <div className="text-[11px] text-slate-500 mt-1">
              <span className="text-emerald-700 font-semibold font-mono-tabular">{summary.kycVerified} verified</span> ·{' '}
              <span className="text-amber-700 font-semibold font-mono-tabular">{summary.kycPending} pending</span>
            </div>
          </div>
        </EnterpriseCard>

        <EnterpriseCard className="p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'en' ? 'ATM Card Inventory' : 'এটিএম কার্ড মজুত'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-red-50 text-[#E31E24] flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 font-mono-tabular">
              {extendedCards.available + extendedCards.pendingDelivery}
              <span className="text-sm font-medium text-slate-400"> / {extendedCards.totalReceived}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              <span className="font-mono-tabular font-semibold text-emerald-700">{extendedCards.delivered} delivered</span> ·{' '}
              <span className="font-mono-tabular">{extendedCards.pendingTransfer} transit</span>
            </div>
          </div>
        </EnterpriseCard>

        <EnterpriseCard className="p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'en' ? 'Remittance Volume' : 'মোট রেমিট্যান্স'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#003B70]/8 text-[#003B70] flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-xl font-bold text-slate-900 font-mono-tabular truncate">
              {formatBDT(summary.remittanceTotalBDT)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              <span className="font-mono-tabular font-semibold">{summary.remittanceCount}</span>{' '}
              {lang === 'en' ? 'registered transfers' : 'টি রেমিট্যান্স এন্ট্রি'}
            </div>
          </div>
        </EnterpriseCard>
      </section>

      {/* Analytics & Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Financial & Operations Performance Chart */}
        <EnterpriseCard className="lg:col-span-7 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'en' ? 'Monthly Performance & Remittance Trend' : 'মাসিক কার্যক্রম ও রেমিট্যান্স প্রবাহ'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'en'
                  ? 'Click or hover any month bar to inspect disbursement volume, KYC onboarding, and card volume'
                  : 'যেকোনো মাসের বিবরণ দেখতে বারের ওপর ক্লিক বা মাউস রাখুন'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('documents_reports')}
              className="text-xs font-semibold text-[#003B70] hover:text-[#E31E24] inline-flex items-center gap-1 transition-colors"
            >
              <span>{lang === 'en' ? 'Full Reports' : 'রিপোর্ট দেখুন'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <MonthlyPerformanceChart points={monthlyPerformance} />
        </EnterpriseCard>

        {/* ATM Card Inventory Distribution Chart */}
        <EnterpriseCard className="lg:col-span-5 p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'en' ? 'ATM Card Lifecycle' : 'এটিএম কার্ড ইনভেন্টরি'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'en' ? 'Real-time custody across outlet vaults' : 'আউটলেট ভল্ট অনুযায়ী কার্ডের অবস্থান'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('atm_cards')}
              className="text-xs font-semibold text-[#003B70] hover:text-[#E31E24] inline-flex items-center gap-1 transition-colors shrink-0"
            >
              <span>{lang === 'en' ? 'Manage Cards' : 'কার্ড দেখুন'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <AtmLifecycleDonutChart
            available={extendedCards.available}
            pendingDelivery={extendedCards.pendingDelivery}
            delivered={extendedCards.delivered}
            inTransit={extendedCards.pendingTransfer}
            issuesOrReturned={extendedCards.returned + extendedCards.damaged + extendedCards.lost}
          />
        </EnterpriseCard>
      </section>

      {/* Outlet Analytics & Operational Standing */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <EnterpriseCard className="lg:col-span-5 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'en' ? 'Outlet Analytics Comparison' : 'আউটলেট তুলনামূলক বিশ্লেষণ'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'en'
                  ? 'Toggle metric to benchmark active agent points'
                  : 'আউটলেট অনুযায়ী তুলনামূলক পরিসংখ্যান'}
              </p>
            </div>
          </div>
          <OutletPerformanceChart metrics={outletMetrics} />
        </EnterpriseCard>

        {/* Outlet Operational Standing Matrix */}
        <EnterpriseCard className="lg:col-span-7 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'en' ? 'Outlet Operational Standing' : 'আউটলেট ভিত্তিক অবস্থান'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'en' ? 'Live branch remittance, KYC, and vault stock' : 'আউটলেট-ভিত্তিক রেমিট্যান্স ও কার্ড স্টক'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('outlets')}
              className="text-xs font-semibold text-[#003B70] hover:underline shrink-0"
            >
              {lang === 'en' ? 'View All Outlets' : 'সব আউটলেট'}
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Outlet</th>
                  <th className="py-3 px-3 font-semibold">District</th>
                  <th className="py-3 px-3 font-semibold text-right">Cards</th>
                  <th className="py-3 px-3 font-semibold text-right">Remittance</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyStateCard
                        title={lang === 'en' ? 'No Outlets Found' : 'কোনো আউটলেট নেই'}
                        description={t(lang, 'emptyState')}
                      />
                    </td>
                  </tr>
                ) : (
                  outletMetrics.map((m) => (
                    <tr key={m.outletId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{m.outletName}</div>
                        <div className="text-[11px] font-mono-tabular text-[#003B70]">{m.outletCode}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {m.district} · {m.upazila}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                        {m.cardsHeld}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                        {formatBDT(m.remittanceVolumeBDT)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={m.status === 'active' ? 'Active' : 'Suspended'}
                          tone={getStatusTone(m.status)}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      </section>

      {/* Recent Activities & Pending Tasks Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Activities Timeline */}
        <EnterpriseCard className="lg:col-span-6 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#003B70]" />
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'en' ? 'Recent Activities' : 'সাম্প্রতিক কার্যক্রম'}
              </h2>
            </div>
            {(isGlobalRole(user.role) || user.role === 'outlet_owner' || user.role === 'outlet_manager') && (
              <button
                type="button"
                onClick={() => onNavigate('audit_notifications')}
                className="text-xs font-semibold text-[#003B70] hover:underline"
              >
                {lang === 'en' ? 'Audit Trail' : 'অডিট লগ'}
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {recentActivities.length === 0 ? (
              <EmptyStateCard
                title={lang === 'en' ? 'No Recent Events' : 'কোনো সাম্প্রতিক তথ্য নেই'}
                description={lang === 'en' ? 'Card movements and operational actions will appear here.' : 'কার্যক্রম শুরু হলে এখানে দেখাবে।'}
              />
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 truncate">{act.title}</div>
                    <div className="text-[11px] text-slate-600 truncate">{act.description}</div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular">
                      {act.actor} · {act.outletId}
                    </div>
                  </div>
                  <StatusBadge label={act.category} tone={act.category === 'delivery' ? 'emerald' : 'navy'} />
                </div>
              ))
            )}
          </div>
        </EnterpriseCard>

        {/* Pending Tasks Queue */}
        <EnterpriseCard className="lg:col-span-6 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-[#E31E24]" />
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'en' ? 'Pending Tasks & Approvals' : 'অপেক্ষমাণ কাজ ও অনুমোদন'}
              </h2>
            </div>
            <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
              {pendingTasks.length}
            </span>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {pendingTasks.length === 0 ? (
              <EmptyStateCard
                title={lang === 'en' ? 'All Clear' : 'সব কাজ সম্পন্ন'}
                description={
                  lang === 'en'
                    ? 'All pending card transfers, KYC reviews, leave requests, and disbursements are resolved.'
                    : 'কোনো পেন্ডিং অনুমোদন বাকি নেই।'
                }
              />
            ) : (
              pendingTasks.slice(0, 7).map((task) => (
                <div key={task.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={task.badge}
                        tone={task.priority === 'high' ? 'red' : 'amber'}
                      />
                      <span className="text-xs font-semibold text-slate-900 truncate">{task.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{task.subtitle}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(task.targetTab)}
                    className="px-3 py-1.5 text-[11px] font-semibold bg-[#003B70] hover:bg-[#00284d] text-white rounded-lg shrink-0 transition-colors"
                  >
                    {lang === 'en' ? 'Review' : 'দেখুন'}
                  </button>
                </div>
              ))
            )}
          </div>
        </EnterpriseCard>
      </section>
    </div>
  );
};
