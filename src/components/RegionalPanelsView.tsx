import React, { useMemo, useState } from 'react';
import { TrendingUp, Map as MapIcon, Banknote, ShieldCheck, CreditCard, Users } from 'lucide-react';
import type { Language, UserProfile, WorkspaceData } from '../types';
import { formatBDT } from '../utils/domainRules';
import { computeOutletPerformanceMetrics } from '../utils/analytics';
import {
  EmptyStateCard,
  EnterpriseCard,
  OutletPerformanceChart,
  StatusBadge,
  getStatusTone,
} from './EnterprisePrimitives';

interface RegionalPanelsViewProps {
  lang: Language;
  user: UserProfile;
  data: WorkspaceData;
}

export const RegionalPanelsView: React.FC<RegionalPanelsViewProps> = ({ lang, user, data }) => {
  const [panelMode, setPanelMode] = useState<'sales' | 'area'>(
    user.role === 'area_manager' ? 'area' : 'sales'
  );
  const [districtFilter, setDistrictFilter] = useState('ALL');

  const districts = useMemo(
    () => Array.from(new Set(data.outlets.map((o) => o.district))).sort(),
    [data.outlets]
  );

  const filteredOutlets = useMemo(
    () => data.outlets.filter((o) => districtFilter === 'ALL' || o.district === districtFilter),
    [data.outlets, districtFilter]
  );

  const outletPerformance = useMemo(
    () =>
      computeOutletPerformanceMetrics(
        filteredOutlets,
        data.employees,
        data.kycRecords,
        data.remittances,
        data.atmCards
      ),
    [filteredOutlets, data.employees, data.kycRecords, data.remittances, data.atmCards]
  );

  const outletManagerById = useMemo(() => {
    const map = new Map<string, string>();
    data.outlets.forEach((o) => map.set(o.id, o.managerName));
    return map;
  }, [data.outlets]);

  const regionalSummary = useMemo(() => {
    const totalRemittance = outletPerformance.reduce((s, m) => s + m.remittanceVolumeBDT, 0);
    const totalKycVerified = outletPerformance.reduce((s, m) => s + m.kycVerified, 0);
    const totalKyc = outletPerformance.reduce((s, m) => s + m.kycTotal, 0);
    const totalDeliveredCards = outletPerformance.reduce((s, m) => s + m.cardsDelivered, 0);
    const totalPendingCards = outletPerformance.reduce((s, m) => s + m.cardsPendingDelivery, 0);
    const totalActiveStaff = outletPerformance.reduce((s, m) => s + m.activeStaff, 0);
    return {
      totalRemittance,
      totalKycVerified,
      totalKyc,
      totalDeliveredCards,
      totalPendingCards,
      totalActiveStaff,
    };
  }, [outletPerformance]);

  return (
    <div className="space-y-6">
      {/* Control Strip */}
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setPanelMode('sales')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              panelMode === 'sales'
                ? 'bg-white text-[#003B70] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Sales Manager Panel' : 'সেলস ম্যানেজার প্যানেল'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPanelMode('area')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              panelMode === 'area'
                ? 'bg-white text-[#003B70] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Area Manager Panel' : 'এরিয়া ম্যানেজার প্যানেল'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium text-slate-500 hidden sm:inline">
            {lang === 'en' ? 'Territory Scope:' : 'অঞ্চল:'}
          </span>
          <select
            aria-label="Filter by district"
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="text-xs font-medium border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 focus:outline-none focus:border-[#003B70]"
          >
            <option value="ALL">All Districts ({data.outlets.length} Outlets)</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </EnterpriseCard>

      {/* Regional Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <EnterpriseCard className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Regional Remittance</span>
            <Banknote className="w-4 h-4 text-[#003B70]" />
          </div>
          <div className="mt-2 font-mono-tabular text-xl font-bold text-slate-900">
            {formatBDT(regionalSummary.totalRemittance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Across {outletPerformance.length} filtered outlets
          </div>
        </EnterpriseCard>

        <EnterpriseCard className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>KYC Verification</span>
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-mono-tabular text-xl font-bold text-slate-900">
            {regionalSummary.totalKycVerified}{' '}
            <span className="text-sm font-normal text-slate-400">/ {regionalSummary.totalKyc}</span>
          </div>
          <div className="mt-1 text-[11px] text-emerald-700 font-medium">
            {regionalSummary.totalKyc > 0
              ? `${Math.round((regionalSummary.totalKycVerified / regionalSummary.totalKyc) * 100)}% conversion`
              : 'No KYC submissions'}
          </div>
        </EnterpriseCard>

        <EnterpriseCard className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Card Issuance vs Backlog</span>
            <CreditCard className="w-4 h-4 text-[#0A58CA]" />
          </div>
          <div className="mt-2 font-mono-tabular text-xl font-bold text-slate-900">
            {regionalSummary.totalDeliveredCards}{' '}
            <span className="text-xs font-semibold text-amber-700">
              ({regionalSummary.totalPendingCards} pending)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Delivered vs awaiting customer handover</div>
        </EnterpriseCard>

        <EnterpriseCard className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Active Outlet Workforce</span>
            <Users className="w-4 h-4 text-[#003B70]" />
          </div>
          <div className="mt-2 font-mono-tabular text-xl font-bold text-slate-900">
            {regionalSummary.totalActiveStaff}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Assigned branch personnel</div>
        </EnterpriseCard>
      </div>

      {/* Comparative Analytics Chart */}
      <EnterpriseCard className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              {panelMode === 'sales'
                ? 'Territory Sales & Issuance Benchmark'
                : 'District Coverage & Outlet Allocation Benchmark'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Switch metrics to compare remittance volume, card holdings, or verified KYC performance.
            </p>
          </div>
        </div>
        <OutletPerformanceChart
          metrics={outletPerformance}
          mode={panelMode === 'sales' ? 'remittance' : 'cards'}
        />
      </EnterpriseCard>

      {/* Panel Table */}
      {outletPerformance.length === 0 ? (
        <EnterpriseCard>
          <EmptyStateCard
            title="No Outlets Match Territory Filter"
            description="Adjust the district filter above or register new agent banking outlets."
          />
        </EnterpriseCard>
      ) : panelMode === 'sales' ? (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Sales Manager · Remittance Volume, KYC Conversion & Card Issuance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live sales & customer acquisition telemetry from verified outlet records
              </p>
            </div>
            <StatusBadge label="Sales Oversight" tone="navy" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5 font-semibold">Outlet</th>
                  <th className="py-3 px-4 font-semibold">District & Upazila</th>
                  <th className="py-3 px-4 font-semibold text-right">Remittance Volume</th>
                  <th className="py-3 px-4 font-semibold text-right">KYC Verified / Total</th>
                  <th className="py-3 px-4 font-semibold text-right">Conversion</th>
                  <th className="py-3 px-5 font-semibold text-right">Cards Delivered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletPerformance.map((m) => (
                  <tr key={m.outletId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{m.outletName}</div>
                      <div className="font-mono-tabular text-[11px] text-[#003B70]">{m.outletCode}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {m.district}, {m.upazila}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-slate-900">
                      {formatBDT(m.remittanceVolumeBDT)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-700">
                      {m.kycVerified} / {m.kycTotal}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <StatusBadge
                        label={`${m.kycConversionPct}%`}
                        tone={m.kycConversionPct >= 75 ? 'emerald' : m.kycConversionPct >= 40 ? 'royal' : 'amber'}
                      />
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono-tabular font-semibold text-emerald-700">
                      {m.cardsDelivered}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      ) : (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Area Manager · District Coverage, Staffing & Pending Card Delivery Backlog
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Branch readiness, staffing compliance, and pending card dispatch oversight
              </p>
            </div>
            <StatusBadge label="Area Oversight" tone="royal" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5 font-semibold">District & Upazila</th>
                  <th className="py-3 px-4 font-semibold">Outlet & Manager</th>
                  <th className="py-3 px-4 font-semibold text-right">Active Staff</th>
                  <th className="py-3 px-4 font-semibold text-right">In Stock</th>
                  <th className="py-3 px-4 font-semibold text-right">Pending Card Delivery</th>
                  <th className="py-3 px-5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletPerformance.map((m) => (
                  <tr key={m.outletId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5 font-medium text-slate-900">
                      {m.district} · {m.upazila}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{m.outletName}</div>
                      <div className="text-[11px] text-slate-500">
                        Mgr: {outletManagerById.get(m.outletId) || 'Assigned Manager'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                      {m.activeStaff}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-[#0A58CA] font-semibold">
                      {m.cardsAvailable}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-amber-700">
                      {m.cardsPendingDelivery}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusBadge label={m.status} tone={getStatusTone(m.status)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}
    </div>
  );
};
