import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, AlertTriangle, Banknote } from 'lucide-react';
import type { ExchangeChannel, Language, Outlet, RemittanceRecord, UserProfile } from '../types';
import { filterByOutletScope, formatBDT, sanitizeCode } from '../utils/domainRules';
import { t } from '../i18n/translations';
import { EmptyStateCard, EnterpriseCard, ModalDialog, StatusBadge, getStatusTone } from './EnterprisePrimitives';

interface RemittanceViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  remittances: RemittanceRecord[];
  selectedOutletId: string;
  onCreateRemittance: (
    rem: Omit<RemittanceRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateStatus: (rem: RemittanceRecord, status: RemittanceRecord['status']) => Promise<void>;
}

export const RemittanceView: React.FC<RemittanceViewProps> = ({
  lang,
  user,
  outlets,
  remittances,
  selectedOutletId,
  onCreateRemittance,
  onUpdateStatus,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RemittanceRecord['status']>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultOutlet =
    user.outletId !== 'ALL' && user.outletId !== 'UNASSIGNED' ? user.outletId : outlets[0]?.id || '';

  const [form, setForm] = useState({
    outletId: defaultOutlet,
    remittanceRef: `REM-${Date.now().toString().slice(-6)}`,
    senderName: '',
    senderCountry: 'Saudi Arabia',
    beneficiaryName: '',
    beneficiaryPhone: '',
    customerRef: '',
    amountBDT: '',
    exchangeChannel: 'Western Union' as ExchangeChannel,
    pinLast4: '',
    status: 'pending' as RemittanceRecord['status'],
  });

  const scoped = useMemo(() => {
    const base = filterByOutletScope(user, remittances, selectedOutletId);
    const q = search.trim().toLowerCase();
    return base.filter((r) => {
      const okStatus = statusFilter === 'all' || r.status === statusFilter;
      const okSearch =
        !q ||
        `${r.remittanceRef} ${r.senderName} ${r.beneficiaryName} ${r.senderCountry} ${r.exchangeChannel}`
          .toLowerCase()
          .includes(q);
      return okStatus && okSearch;
    });
  }, [user, remittances, selectedOutletId, search, statusFilter]);

  const metrics = useMemo(() => {
    const totalVolume = scoped.filter((r) => r.status !== 'flagged').reduce((sum, r) => sum + r.amountBDT, 0);
    const disbursed = scoped.filter((r) => r.status === 'disbursed').reduce((sum, r) => sum + r.amountBDT, 0);
    const pendingCount = scoped.filter((r) => r.status === 'pending').length;
    return { totalVolume, disbursed, pendingCount };
  }, [scoped]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const refCode = sanitizeCode(form.remittanceRef);
    const amount = Number(form.amountBDT);
    const pin4 = form.pinLast4.replace(/\D/g, '').slice(-4);
    if (!form.outletId || refCode.length < 3) {
      setError('Outlet and valid Remittance Reference ID are required.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid positive BDT amount.');
      return;
    }
    if (pin4.length < 2) {
      setError('Enter only last 4 digits of reference/MTCN (never store full secret PIN).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateRemittance({
        remittanceRef: refCode,
        outletId: form.outletId,
        senderName: form.senderName.trim(),
        senderCountry: form.senderCountry.trim(),
        beneficiaryName: form.beneficiaryName.trim(),
        beneficiaryPhone: form.beneficiaryPhone.trim(),
        customerRef: form.customerRef.trim().toUpperCase(),
        amountBDT: amount,
        exchangeChannel: form.exchangeChannel,
        pinRefMasked: `****${pin4}`,
        status: form.status,
        handledBy: user.displayName,
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record remittance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <EnterpriseCard className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Filtered Remittance Volume</div>
            <div className="text-xl font-bold font-mono-tabular text-[#003B70] mt-0.5">
              {formatBDT(metrics.totalVolume)}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-[#003B70]/8 text-[#003B70] flex items-center justify-center">
            <Banknote className="w-4 h-4" />
          </div>
        </EnterpriseCard>
        <EnterpriseCard className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Disbursed Volume</div>
            <div className="text-xl font-bold font-mono-tabular text-emerald-700 mt-0.5">
              {formatBDT(metrics.disbursed)}
            </div>
          </div>
          <StatusBadge label="Settled" tone="emerald" />
        </EnterpriseCard>
        <EnterpriseCard className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Pending Payouts</div>
            <div className="text-xl font-bold font-mono-tabular text-amber-700 mt-0.5">{metrics.pendingCount}</div>
          </div>
          <StatusBadge label="Queue" tone="amber" />
        </EnterpriseCard>
      </div>

      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[190px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Ref, sender, beneficiary, country..."
              className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-[#003B70]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'pending', 'disbursed', 'flagged'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${
                  statusFilter === st ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              outletId: defaultOutlet,
              remittanceRef: `REM-${Date.now().toString().slice(-6)}`,
              senderName: '',
              beneficiaryName: '',
              beneficiaryPhone: '',
              customerRef: '',
              amountBDT: '',
              pinLast4: '',
            }));
            setError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#003B70] hover:bg-[#00284d] text-white text-xs font-semibold rounded-lg min-h-[38px]"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'en' ? 'Log Remittance' : 'নতুন রেমিট্যান্স'}</span>
        </button>
      </EnterpriseCard>

      <EnterpriseCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Ref & Channel</th>
                <th className="py-3 px-3 font-semibold">Sender</th>
                <th className="py-3 px-3 font-semibold">Beneficiary</th>
                <th className="py-3 px-3 font-semibold">Outlet</th>
                <th className="py-3 px-3 font-semibold text-right">Amount (BDT)</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scoped.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyStateCard title="No Remittance Records" description={t(lang, 'emptyState')} />
                  </td>
                </tr>
              ) : (
                scoped.map((rem) => (
                  <tr key={rem.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-mono-tabular font-semibold text-[#003B70]">{rem.remittanceRef}</div>
                      <div className="text-[11px] text-slate-500">
                        {rem.exchangeChannel} · MTCN {rem.pinRefMasked}
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-slate-900">{rem.senderName}</div>
                      <div className="text-[11px] text-slate-500">{rem.senderCountry}</div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-slate-900">{rem.beneficiaryName}</div>
                      <div className="font-mono-tabular text-[11px] text-slate-500">{rem.beneficiaryPhone}</div>
                    </td>
                    <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{rem.outletId}</td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-bold text-slate-900">
                      {formatBDT(rem.amountBDT)}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge label={rem.status} tone={getStatusTone(rem.status)} />
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {rem.status !== 'disbursed' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(rem, 'disbursed')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-md font-semibold"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Disburse</span>
                        </button>
                      )}
                      {rem.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(rem, 'flagged')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 text-[#E31E24] hover:bg-red-100 rounded-md font-semibold"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>Flag</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </EnterpriseCard>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Foreign Remittance"
        subtitle="Store only the last 4 reference digits—full PINs and MTCNs are never saved."
      >
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label htmlFor="rem-outlet" className="block font-semibold text-slate-700 mb-1">
              Outlet *
            </label>
            <select
              id="rem-outlet"
              disabled={user.role !== 'super_admin'}
              value={form.outletId}
              onChange={(e) => setForm({ ...form, outletId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.outletCode} · {o.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rem-ref" className="block font-semibold text-slate-700 mb-1">
              Remittance Ref *
            </label>
            <input
              id="rem-ref"
              type="text"
              required
              value={form.remittanceRef}
              onChange={(e) => setForm({ ...form, remittanceRef: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="rem-sender" className="block font-semibold text-slate-700 mb-1">
              Sender Name *
            </label>
            <input
              id="rem-sender"
              type="text"
              required
              value={form.senderName}
              onChange={(e) => setForm({ ...form, senderName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="rem-country" className="block font-semibold text-slate-700 mb-1">
              Origin Country *
            </label>
            <input
              id="rem-country"
              type="text"
              required
              value={form.senderCountry}
              onChange={(e) => setForm({ ...form, senderCountry: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="rem-ben-name" className="block font-semibold text-slate-700 mb-1">
              Beneficiary Name *
            </label>
            <input
              id="rem-ben-name"
              type="text"
              required
              value={form.beneficiaryName}
              onChange={(e) => setForm({ ...form, beneficiaryName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="rem-ben-phone" className="block font-semibold text-slate-700 mb-1">
              Beneficiary Phone *
            </label>
            <input
              id="rem-ben-phone"
              type="text"
              required
              value={form.beneficiaryPhone}
              onChange={(e) => setForm({ ...form, beneficiaryPhone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="rem-channel" className="block font-semibold text-slate-700 mb-1">
              Exchange Channel *
            </label>
            <select
              id="rem-channel"
              value={form.exchangeChannel}
              onChange={(e) => setForm({ ...form, exchangeChannel: e.target.value as ExchangeChannel })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="Western Union">Western Union</option>
              <option value="MoneyGram">MoneyGram</option>
              <option value="Ria">Ria</option>
              <option value="SWIFT">SWIFT</option>
              <option value="bKash/Mobile">bKash/Mobile</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="rem-amount" className="block font-semibold text-slate-700 mb-1">
              Amount (BDT) *
            </label>
            <input
              id="rem-amount"
              type="number"
              min={1}
              required
              value={form.amountBDT}
              onChange={(e) => setForm({ ...form, amountBDT: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="rem-pin4" className="block font-semibold text-slate-700 mb-1">
              MTCN / Ref Last 4 Digits Only *
            </label>
            <input
              id="rem-pin4"
              type="text"
              maxLength={4}
              required
              value={form.pinLast4}
              onChange={(e) => setForm({ ...form, pinLast4: e.target.value.replace(/\D/g, '') })}
              placeholder="9421"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="rem-status" className="block font-semibold text-slate-700 mb-1">
              Initial Status
            </label>
            <select
              id="rem-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as RemittanceRecord['status'] })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="pending">Pending</option>
              <option value="disbursed">Disbursed</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[#003B70] text-white rounded-lg font-semibold"
            >
              {submitting ? 'Saving...' : t(lang, 'save')}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
