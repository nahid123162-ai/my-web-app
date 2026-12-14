import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, XCircle, UserCheck } from 'lucide-react';
import type { Customer, KycDocType, KycRecord, KycStatus, Language, Outlet, UserProfile } from '../types';
import { canApproveLeaveOrKyc, filterByOutletScope, sanitizeCode } from '../utils/domainRules';
import { t } from '../i18n/translations';
import { EmptyStateCard, EnterpriseCard, ModalDialog, StatusBadge, getStatusTone } from './EnterprisePrimitives';

interface KycCustomersViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  customers: Customer[];
  kycRecords: KycRecord[];
  selectedOutletId: string;
  onRegisterCustomerKyc: (
    customer: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    kyc: Omit<KycRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateKycStatus: (kyc: KycRecord, status: KycStatus, remarks: string) => Promise<void>;
}

export const KycCustomersView: React.FC<KycCustomersViewProps> = ({
  lang,
  user,
  outlets,
  customers,
  kycRecords,
  selectedOutletId,
  onRegisterCustomerKyc,
  onUpdateKycStatus,
}) => {
  const [subTab, setSubTab] = useState<'kyc' | 'customers'>('kyc');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | KycStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultOutlet =
    user.outletId !== 'ALL' && user.outletId !== 'UNASSIGNED' ? user.outletId : outlets[0]?.id || '';

  const [form, setForm] = useState({
    outletId: defaultOutlet,
    customerRef: `CUS-${Date.now().toString().slice(-5)}`,
    fullName: '',
    phone: '',
    nidLast4: '',
    accountRefMasked: '',
    address: '',
    documentType: 'NID' as KycDocType,
    riskLevel: 'low' as 'low' | 'medium' | 'high',
    remarks: '',
  });

  const scopedKyc = useMemo(() => {
    const base = filterByOutletScope(user, kycRecords, selectedOutletId);
    const q = search.trim().toLowerCase();
    return base.filter((k) => {
      const okStatus = statusFilter === 'all' || k.verificationStatus === statusFilter;
      const okSearch =
        !q || `${k.kycRef} ${k.customerRef} ${k.customerName} ${k.nidLast4}`.toLowerCase().includes(q);
      return okStatus && okSearch;
    });
  }, [user, kycRecords, selectedOutletId, search, statusFilter]);

  const scopedCustomers = useMemo(() => {
    const base = filterByOutletScope(user, customers, selectedOutletId);
    const q = search.trim().toLowerCase();
    return base.filter((c) => !q || `${c.customerRef} ${c.fullName} ${c.phone}`.toLowerCase().includes(q));
  }, [user, customers, selectedOutletId, search]);

  const kycStats = useMemo(() => {
    const base = filterByOutletScope(user, kycRecords, selectedOutletId);
    return {
      total: base.length,
      verified: base.filter((k) => k.verificationStatus === 'verified').length,
      pending: base.filter((k) => k.verificationStatus === 'pending' || k.verificationStatus === 'under_review').length,
    };
  }, [user, kycRecords, selectedOutletId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cusRef = sanitizeCode(form.customerRef);
    if (!/^[0-9]{4}$/.test(form.nidLast4.trim())) {
      setError('Enter exact last 4 digits of NID / Identity document (no full raw ID stored).');
      return;
    }
    if (!form.outletId || cusRef.length < 3) {
      setError('Outlet and valid Customer Reference ID are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const kycRef = `KYC-${Date.now().toString().slice(-6)}`;
      await onRegisterCustomerKyc(
        {
          customerRef: cusRef,
          outletId: form.outletId,
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          nidMasked: `******${form.nidLast4.trim()}`,
          accountRefMasked: form.accountRefMasked.trim() || `AC-XXXX-${form.nidLast4.trim()}`,
          address: form.address.trim(),
          status: 'active',
        },
        {
          kycRef,
          customerRef: cusRef,
          customerName: form.fullName.trim(),
          outletId: form.outletId,
          documentType: form.documentType,
          nidLast4: form.nidLast4.trim(),
          verificationStatus: 'pending',
          riskLevel: form.riskLevel,
          remarks: form.remarks.trim() || 'Submitted for verification',
        }
      );
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register KYC.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <EnterpriseCard className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Total KYC Records</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-0.5">{kycStats.total}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-[#003B70]/8 text-[#003B70] flex items-center justify-center">
            <UserCheck className="w-4 h-4" />
          </div>
        </EnterpriseCard>
        <EnterpriseCard className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Verified Accounts</div>
            <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-0.5">{kycStats.verified}</div>
          </div>
          <StatusBadge label="Compliant" tone="emerald" />
        </EnterpriseCard>
        <EnterpriseCard className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Pending Review</div>
            <div className="text-2xl font-bold font-mono-tabular text-amber-700 mt-0.5">{kycStats.pending}</div>
          </div>
          <StatusBadge label="Action Queue" tone="amber" />
        </EnterpriseCard>
      </div>

      {/* Toolbar */}
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('kyc')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                subTab === 'kyc' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'en' ? 'KYC Register' : 'কেওয়াইসি রেজিস্টার'}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('customers')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                subTab === 'customers' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'en' ? 'Customer Directory' : 'গ্রাহক তালিকা'}
            </button>
          </div>

          <div className="relative flex-1 min-w-[190px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search KYC Ref, Customer Ref, Name..."
              className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-[#003B70]"
            />
          </div>

          {subTab === 'kyc' && (
            <select
              aria-label="Filter KYC status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | KycStatus)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              outletId: defaultOutlet,
              customerRef: `CUS-${Date.now().toString().slice(-5)}`,
              fullName: '',
              phone: '',
              nidLast4: '',
              accountRefMasked: '',
              address: '',
              remarks: '',
            }));
            setError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#003B70] hover:bg-[#00284d] text-white text-xs font-semibold rounded-lg min-h-[38px]"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'en' ? 'New Customer & KYC' : 'নতুন গ্রাহক ও কেওয়াইসি'}</span>
        </button>
      </EnterpriseCard>

      {subTab === 'kyc' ? (
        <EnterpriseCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">KYC & Customer Ref</th>
                  <th className="py-3 px-3 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Outlet</th>
                  <th className="py-3 px-3 font-semibold">Document</th>
                  <th className="py-3 px-3 font-semibold">Risk</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedKyc.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyStateCard title="No KYC Records" description={t(lang, 'emptyState')} />
                    </td>
                  </tr>
                ) : (
                  scopedKyc.map((kyc) => (
                    <tr key={kyc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-mono-tabular font-semibold text-[#003B70]">{kyc.kycRef}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-500">{kyc.customerRef}</div>
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-slate-900">{kyc.customerName}</td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{kyc.outletId}</td>
                      <td className="py-3.5 px-3 text-slate-700">
                        {kyc.documentType} · <span className="font-mono-tabular">****{kyc.nidLast4}</span>
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge
                          label={kyc.riskLevel}
                          tone={kyc.riskLevel === 'high' ? 'red' : kyc.riskLevel === 'medium' ? 'amber' : 'slate'}
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge
                          label={kyc.verificationStatus.replace('_', ' ')}
                          tone={getStatusTone(kyc.verificationStatus)}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {canApproveLeaveOrKyc(user.role) && kyc.verificationStatus !== 'verified' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onUpdateKycStatus(kyc, 'verified', 'Verified by outlet authority')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-md font-semibold"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verify</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateKycStatus(kyc, 'rejected', 'Document mismatch; re-submit')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 text-[#E31E24] hover:bg-red-100 rounded-md font-semibold"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      ) : (
        <EnterpriseCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Customer Ref</th>
                  <th className="py-3 px-3 font-semibold">Full Name</th>
                  <th className="py-3 px-3 font-semibold">Outlet</th>
                  <th className="py-3 px-3 font-semibold">Phone</th>
                  <th className="py-3 px-3 font-semibold">Masked NID / Account</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyStateCard title="No Customers Found" description={t(lang, 'emptyState')} />
                    </td>
                  </tr>
                ) : (
                  scopedCustomers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono-tabular font-semibold text-[#003B70]">{c.customerRef}</td>
                      <td className="py-3.5 px-3 font-semibold text-slate-900">{c.fullName}</td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{c.outletId}</td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{c.phone}</td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-600">
                        {c.nidMasked} · {c.accountRefMasked || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge label={c.status} tone={getStatusTone(c.status)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Customer & KYC Record"
        subtitle="Masked identity digits only—full NID numbers are never stored in Firestore."
      >
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label htmlFor="kyc-outlet" className="block font-semibold text-slate-700 mb-1">
              Outlet *
            </label>
            <select
              id="kyc-outlet"
              required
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
            <label htmlFor="kyc-cusref" className="block font-semibold text-slate-700 mb-1">
              Customer Reference ID *
            </label>
            <input
              id="kyc-cusref"
              type="text"
              required
              value={form.customerRef}
              onChange={(e) => setForm({ ...form, customerRef: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="kyc-name" className="block font-semibold text-slate-700 mb-1">
              Customer Full Name *
            </label>
            <input
              id="kyc-name"
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="kyc-phone" className="block font-semibold text-slate-700 mb-1">
              Mobile Number *
            </label>
            <input
              id="kyc-phone"
              type="text"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+88017XXXXXXXX"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="kyc-doctype" className="block font-semibold text-slate-700 mb-1">
              Document Type *
            </label>
            <select
              id="kyc-doctype"
              value={form.documentType}
              onChange={(e) => setForm({ ...form, documentType: e.target.value as KycDocType })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="NID">NID</option>
              <option value="Passport">Passport</option>
              <option value="Birth Certificate">Birth Certificate</option>
              <option value="Trade License">Trade License</option>
            </select>
          </div>
          <div>
            <label htmlFor="kyc-nid4" className="block font-semibold text-slate-700 mb-1">
              Document Last 4 Digits *
            </label>
            <input
              id="kyc-nid4"
              type="text"
              required
              maxLength={4}
              value={form.nidLast4}
              onChange={(e) => setForm({ ...form, nidLast4: e.target.value.replace(/\D/g, '') })}
              placeholder="4821"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="kyc-risk" className="block font-semibold text-slate-700 mb-1">
              Risk Level
            </label>
            <select
              id="kyc-risk"
              value={form.riskLevel}
              onChange={(e) => setForm({ ...form, riskLevel: e.target.value as 'low' | 'medium' | 'high' })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div>
            <label htmlFor="kyc-remarks" className="block font-semibold text-slate-700 mb-1">
              Remarks
            </label>
            <input
              id="kyc-remarks"
              type="text"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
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
