import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  MapPin,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  AssignOutletOwnerInput,
  AssignOutletStaffInput,
  AtmCard,
  AtmCardTransfer,
  AuditLogRecord,
  BrandingSetting,
  CreateOutletWithOwnerInput,
  Customer,
  Employee,
  KycRecord,
  Language,
  LeaveRequest,
  Outlet,
  RemittanceRecord,
  UserProfile,
} from '../types';
import {
  canManageOutlets,
  formatBDT,
  generateSecureTemporaryPassword,
  generateUniqueOutletCode,
  isGlobalRole,
  isOutletAdminRole,
  sanitizeCode,
  validateLoginPasswordStrength,
  validateOutletCreationPermission,
} from '../utils/domainRules';
import {
  BANGLADESH_DISTRICTS,
  getDistrictCodePrefix,
  getUpazilasForDistrict,
} from '../utils/bangladeshGeo';
import { computeOutletPerformanceMetrics } from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  EmptyStateCard,
  EnterpriseCard,
  ModalDialog,
  OutletPerformanceChart,
  StatusBadge,
  getStatusTone,
} from './EnterprisePrimitives';
import { OutletDetailPanel } from './OutletDetailPanel';

interface OutletsViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  users?: UserProfile[];
  employees?: Employee[];
  customers?: Customer[];
  kycRecords?: KycRecord[];
  remittances?: RemittanceRecord[];
  atmCards?: AtmCard[];
  atmCardTransfers?: AtmCardTransfer[];
  leaveRequests?: LeaveRequest[];
  auditLogs?: AuditLogRecord[];
  branding?: BrandingSetting;
  onSaveOutlet: (
    outlet: Omit<Outlet, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onCreateOutletWithOwner: (
    input: CreateOutletWithOwnerInput
  ) => Promise<{ outletId: string; ownerUid?: string; verificationEmailSent: boolean }>;
  onAssignOutletOwner: (
    input: AssignOutletOwnerInput
  ) => Promise<{ ownerUid?: string; verificationEmailSent: boolean }>;
  onAssignOutletStaff: (
    input: AssignOutletStaffInput
  ) => Promise<{ employeeId: string; userUid?: string; verificationEmailSent: boolean }>;
  onToggleStatus: (outlet: Outlet) => Promise<void>;
}

const DEFAULT_BRANDING: BrandingSetting = {
  authorizedLogoUrl: '/assets/aistudio/1797265963849_673a55b6.jpg',
  logoMode: 'attached',
  tagline: 'Smart Banking. Smarter Management.',
  updatedByUid: 'system',
};

function buildInitialForm(outlets: Outlet[]) {
  const defaultDistrict = 'Dhaka';
  const generated = generateUniqueOutletCode(getDistrictCodePrefix(defaultDistrict), outlets);
  return {
    outletId: generated.outletId,
    outletCode: generated.outletCode,
    name: '',
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    ownerUid: '',
    managerName: '',
    managerEmail: '',
    managerUid: '',
    district: defaultDistrict,
    upazila: 'Mirpur',
    customUpazila: '',
    address: '',
    contact: '',
    email: '',
    status: 'active' as 'active' | 'suspended',
  };
}

export const OutletsView: React.FC<OutletsViewProps> = ({
  lang,
  user,
  outlets,
  users = [],
  employees = [],
  customers = [],
  kycRecords = [],
  remittances = [],
  atmCards = [],
  atmCardTransfers = [],
  leaveRequests = [],
  auditLogs = [],
  branding = DEFAULT_BRANDING,
  onSaveOutlet,
  onCreateOutletWithOwner,
  onAssignOutletOwner,
  onAssignOutletStaff,
  onToggleStatus,
}) => {
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [upazilaFilter, setUpazilaFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [viewMode, setViewMode] = useState<'directory' | 'comparison'>('directory');
  const [selectedDetailOutletId, setSelectedDetailOutletId] = useState<string | null>(null);

  // Add / Edit Outlet Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [form, setForm] = useState(() => buildInitialForm(outlets));
  const [manualCodeOverride, setManualCodeOverride] = useState(false);
  const [ownerProvisionMode, setOwnerProvisionMode] = useState<'create_account' | 'link_existing' | 'metadata_only'>('create_account');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPw, setShowOwnerPw] = useState(false);
  const [createManagerEmployeeRecord, setCreateManagerEmployeeRecord] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Assign Owner Modal state (for existing outlets)
  const [ownerModalOutlet, setOwnerModalOutlet] = useState<Outlet | null>(null);
  const [assignOwnerMode, setAssignOwnerMode] = useState<'create_account' | 'link_existing' | 'metadata_only'>('create_account');
  const [assignOwnerName, setAssignOwnerName] = useState('');
  const [assignOwnerEmail, setAssignOwnerEmail] = useState('');
  const [assignOwnerPhone, setAssignOwnerPhone] = useState('');
  const [assignOwnerUid, setAssignOwnerUid] = useState('');
  const [assignOwnerPw, setAssignOwnerPw] = useState('');
  const [showAssignPw, setShowAssignPw] = useState(false);
  const [assignOwnerError, setAssignOwnerError] = useState<string | null>(null);
  const [assignOwnerSubmitting, setAssignOwnerSubmitting] = useState(false);

  // Activate / Deactivate Confirmation Modal state
  const [statusTargetOutlet, setStatusTargetOutlet] = useState<Outlet | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  // Page-level success toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isSuperAdmin = canManageOutlets(user.role);

  const authorizedOutlets = useMemo(
    () => (isGlobalRole(user.role) ? outlets : outlets.filter((o) => o.id === user.outletId)),
    [outlets, user]
  );

  const districtFilterOptions = useMemo(
    () => Array.from(new Set(authorizedOutlets.map((o) => o.district))).sort(),
    [authorizedOutlets]
  );

  const upazilaFilterOptions = useMemo(() => {
    const base =
      districtFilter === 'ALL'
        ? authorizedOutlets
        : authorizedOutlets.filter((o) => o.district === districtFilter);
    return Array.from(new Set(base.map((o) => o.upazila))).sort();
  }, [authorizedOutlets, districtFilter]);

  const visibleOutlets = useMemo(() => {
    return authorizedOutlets.filter((o) => {
      const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
      const matchesDistrict = districtFilter === 'ALL' || o.district === districtFilter;
      const matchesUpazila = upazilaFilter === 'ALL' || o.upazila === upazilaFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${o.id} ${o.outletCode} ${o.name} ${o.district} ${o.upazila} ${o.ownerName} ${o.ownerEmail || ''} ${o.managerName}`
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesDistrict && matchesUpazila && matchesSearch;
    });
  }, [authorizedOutlets, statusFilter, districtFilter, upazilaFilter, search]);

  const performanceMetrics = useMemo(
    () => computeOutletPerformanceMetrics(visibleOutlets, employees, kycRecords, remittances, atmCards),
    [visibleOutlets, employees, kycRecords, remittances, atmCards]
  );

  const activeCount = useMemo(
    () => authorizedOutlets.filter((o) => o.status === 'active').length,
    [authorizedOutlets]
  );
  const suspendedCount = useMemo(
    () => authorizedOutlets.filter((o) => o.status === 'suspended').length,
    [authorizedOutlets]
  );
  const districtsCount = useMemo(
    () => new Set(authorizedOutlets.map((o) => o.district)).size,
    [authorizedOutlets]
  );

  const selectedDetailOutlet = useMemo(
    () => (selectedDetailOutletId ? authorizedOutlets.find((o) => o.id === selectedDetailOutletId) || null : null),
    [authorizedOutlets, selectedDetailOutletId]
  );

  const linkableOwnerUsers = useMemo(
    () => users.filter((u) => u.role !== 'super_admin'),
    [users]
  );

  const upazilaSuggestions = useMemo(() => getUpazilasForDistrict(form.district), [form.district]);

  const openCreate = () => {
    const perm = validateOutletCreationPermission(user);
    if (!perm.ok) {
      setToastMessage(perm.error || 'Only Super Admin can add outlets.');
      return;
    }
    const fresh = buildInitialForm(outlets);
    setEditingOutlet(null);
    setForm(fresh);
    setManualCodeOverride(false);
    setOwnerProvisionMode('create_account');
    setOwnerPassword(generateSecureTemporaryPassword(12));
    setCreateManagerEmployeeRecord(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (outlet: Outlet) => {
    setEditingOutlet(outlet);
    const knownUpazilas = getUpazilasForDistrict(outlet.district);
    const isKnownUpazila = knownUpazilas.includes(outlet.upazila);
    setForm({
      outletId: outlet.id,
      outletCode: outlet.outletCode,
      name: outlet.name,
      ownerName: outlet.ownerName,
      ownerEmail: outlet.ownerEmail || '',
      ownerPhone: '',
      ownerUid: outlet.ownerUid || '',
      managerName: outlet.managerName,
      managerEmail: outlet.managerEmail || '',
      managerUid: outlet.managerUid || '',
      district: outlet.district,
      upazila: isKnownUpazila ? outlet.upazila : '__custom__',
      customUpazila: isKnownUpazila ? '' : outlet.upazila,
      address: outlet.address,
      contact: outlet.contact,
      email: outlet.email,
      status: outlet.status,
    });
    setOwnerPassword('');
    setError(null);
    setModalOpen(true);
  };

  const openAssignOwnerModal = (outlet: Outlet) => {
    setOwnerModalOutlet(outlet);
    setAssignOwnerMode('create_account');
    setAssignOwnerName(outlet.ownerName || '');
    setAssignOwnerEmail(outlet.ownerEmail || '');
    setAssignOwnerPhone(outlet.contact || '');
    setAssignOwnerUid(outlet.ownerUid || '');
    setAssignOwnerPw(generateSecureTemporaryPassword(12));
    setAssignOwnerError(null);
  };

  const handleDistrictChangeInModal = (nextDistrict: string) => {
    const list = getUpazilasForDistrict(nextDistrict);
    const nextUpazila = list[0] || '__custom__';
    if (!editingOutlet && !manualCodeOverride) {
      const nextCode = generateUniqueOutletCode(getDistrictCodePrefix(nextDistrict), outlets);
      setForm((prev) => ({
        ...prev,
        district: nextDistrict,
        upazila: nextUpazila,
        customUpazila: '',
        outletId: nextCode.outletId,
        outletCode: nextCode.outletCode,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        district: nextDistrict,
        upazila: nextUpazila,
        customUpazila: '',
      }));
    }
  };

  const handleRegenerateCode = () => {
    const nextCode = generateUniqueOutletCode(getDistrictCodePrefix(form.district || 'Dhaka'), outlets);
    setForm((prev) => ({
      ...prev,
      outletId: nextCode.outletId,
      outletCode: nextCode.outletCode,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = sanitizeCode(form.outletCode);
    const resolvedUpazila = (form.upazila === '__custom__' ? form.customUpazila : form.upazila).trim();

    if (cleanedCode.length < 3) {
      setError('Unique Outlet ID / Code must be at least 3 uppercase alphanumeric characters (e.g., DBBL-DHK-004).');
      return;
    }
    if (!form.name.trim() || !form.district.trim() || resolvedUpazila.length < 2) {
      setError('Outlet name, district, and upazila are required.');
      return;
    }
    if (!form.ownerName.trim() || !form.managerName.trim()) {
      setError('Both Outlet Owner name and Outlet Manager name are required.');
      return;
    }

    if (!editingOutlet) {
      const perm = validateOutletCreationPermission(user);
      if (!perm.ok) {
        setError(perm.error || 'Only Super Admin can create new outlets.');
        return;
      }
      if (ownerProvisionMode === 'create_account') {
        if (!form.ownerEmail.trim()) {
          setError('Outlet Owner email is required to create a login account.');
          return;
        }
        const pwCheck = validateLoginPasswordStrength(ownerPassword);
        if (!pwCheck.ok) {
          setError(pwCheck.error || 'Owner password is too weak.');
          return;
        }
      } else if (ownerProvisionMode === 'link_existing' && !form.ownerUid) {
        setError('Please select an existing platform user for the Outlet Owner.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload: Omit<Outlet, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> = {
        outletCode: cleanedCode,
        name: form.name.trim(),
        ownerName: form.ownerName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        ownerUid: form.ownerUid,
        managerName: form.managerName.trim(),
        managerEmail: form.managerEmail.trim(),
        managerUid: form.managerUid,
        district: form.district.trim(),
        upazila: resolvedUpazila,
        address: form.address.trim(),
        contact: form.contact.trim(),
        email: form.email.trim(),
        status: form.status,
      };

      if (editingOutlet) {
        await onSaveOutlet(payload, editingOutlet.id);
        setToastMessage(`Updated outlet ${payload.name} (${cleanedCode}).`);
      } else {
        const res = await onCreateOutletWithOwner({
          outletId: form.outletId || cleanedCode,
          outlet: payload,
          ownerProvisionMode,
          ownerPassword: ownerProvisionMode === 'create_account' ? ownerPassword : undefined,
          ownerPhone: form.ownerPhone.trim() || form.contact.trim(),
          existingOwnerUid: ownerProvisionMode === 'link_existing' ? form.ownerUid : undefined,
          createManagerEmployeeRecord,
        });
        setToastMessage(
          res.verificationEmailSent
            ? `Outlet ${cleanedCode} created and Outlet Owner login account provisioned (verification email sent to ${payload.ownerEmail}).`
            : `Outlet ${cleanedCode} (${payload.name}) created and recorded in audit log.`
        );
      }

      // Immediately clear ephemeral password from state
      setOwnerPassword('');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save outlet.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerModalOutlet) return;
    if (!assignOwnerName.trim() || !assignOwnerEmail.trim()) {
      setAssignOwnerError('Owner full name and email are required.');
      return;
    }
    if (assignOwnerMode === 'create_account') {
      const pwCheck = validateLoginPasswordStrength(assignOwnerPw);
      if (!pwCheck.ok) {
        setAssignOwnerError(pwCheck.error || 'Password does not meet security policy.');
        return;
      }
    } else if (assignOwnerMode === 'link_existing' && !assignOwnerUid) {
      setAssignOwnerError('Please select an existing user to assign as Outlet Owner.');
      return;
    }

    setAssignOwnerSubmitting(true);
    setAssignOwnerError(null);
    try {
      const res = await onAssignOutletOwner({
        outlet: ownerModalOutlet,
        ownerName: assignOwnerName.trim(),
        ownerEmail: assignOwnerEmail.trim(),
        ownerPhone: assignOwnerPhone.trim(),
        mode: assignOwnerMode,
        password: assignOwnerMode === 'create_account' ? assignOwnerPw : undefined,
        existingUserUid: assignOwnerMode === 'link_existing' ? assignOwnerUid : undefined,
      });
      setAssignOwnerPw('');
      setOwnerModalOutlet(null);
      setToastMessage(
        res.verificationEmailSent
          ? `Assigned ${assignOwnerName.trim()} as Outlet Owner of ${ownerModalOutlet.outletCode} and sent verification email.`
          : `Assigned ${assignOwnerName.trim()} as Outlet Owner of ${ownerModalOutlet.outletCode}.`
      );
    } catch (err) {
      setAssignOwnerError(err instanceof Error ? err.message : 'Failed to assign Outlet Owner.');
    } finally {
      setAssignOwnerSubmitting(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTargetOutlet) return;
    setStatusSubmitting(true);
    try {
      const wasActive = statusTargetOutlet.status === 'active';
      await onToggleStatus(statusTargetOutlet);
      setToastMessage(
        `${wasActive ? 'Deactivated' : 'Activated'} outlet ${statusTargetOutlet.name} (${statusTargetOutlet.outletCode}).`
      );
      setStatusTargetOutlet(null);
    } finally {
      setStatusSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header Banner */}
      <EnterpriseCard className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
              {lang === 'en' ? 'Outlet Management' : 'আউটলেট ব্যবস্থাপনা'}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Strict Outlet Isolation' : 'আউটলেট-ভিত্তিক নিরাপত্তা'}</span>
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {isSuperAdmin
              ? lang === 'en'
                ? 'Register unlimited DBBL Agent Banking outlets across all 64 Bangladesh districts, provision owner logins, assign managers, and audit every change.'
                : 'বাংলাদেশের ৬৪ জেলায় অসীম আউটলেট নিবন্ধন, মালিকের নিরাপদ অ্যাকাউন্ট তৈরি, ম্যানেজার নিয়োগ এবং অডিট ট্র্যাক করুন।'
              : lang === 'en'
              ? 'Authorized outlet workspace with isolated dashboard, staff directory, KYC, remittance, and ATM vault records.'
              : 'অনুমোদিত আউটলেটের ড্যাশবোর্ড, কর্মচারী, কেওয়াইসি ও এটিএম কার্ড ইনভেন্টরি পরিচালনা করুন।'}
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#003B70] hover:bg-[#00284d] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors whitespace-nowrap min-h-[42px] shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'en' ? 'Add New Outlet' : 'নতুন আউটলেট যোগ করুন'}</span>
          </button>
        )}
      </EnterpriseCard>

      {toastMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-800">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="font-semibold text-emerald-700 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* If an individual outlet is inspected, render the 360-degree isolated console */}
      {selectedDetailOutlet ? (
        <OutletDetailPanel
          lang={lang}
          user={user}
          outlet={selectedDetailOutlet}
          users={users}
          employees={employees}
          customers={customers}
          kycRecords={kycRecords}
          remittances={remittances}
          atmCards={atmCards}
          atmCardTransfers={atmCardTransfers}
          leaveRequests={leaveRequests}
          auditLogs={auditLogs}
          branding={branding}
          onBack={() => setSelectedDetailOutletId(null)}
          onEditOutlet={openEdit}
          onOpenAssignOwner={openAssignOwnerModal}
          onRequestToggleStatus={(o) => setStatusTargetOutlet(o)}
          onAssignOutletStaff={onAssignOutletStaff}
        />
      ) : (
        <>
          {/* Outlet Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <EnterpriseCard className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500">Total Outlets</div>
                <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-0.5">
                  {authorizedOutlets.length}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-[#003B70]/8 text-[#003B70] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
            </EnterpriseCard>

            <EnterpriseCard className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500">Active</div>
                <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-0.5">{activeCount}</div>
              </div>
              <StatusBadge label="Live" tone="emerald" />
            </EnterpriseCard>

            <EnterpriseCard className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500">Deactivated</div>
                <div className="text-2xl font-bold font-mono-tabular text-[#E31E24] mt-0.5">{suspendedCount}</div>
              </div>
              <StatusBadge label="Inactive" tone={suspendedCount > 0 ? 'red' : 'slate'} />
            </EnterpriseCard>

            <EnterpriseCard className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500">Districts Covered</div>
                <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-0.5">
                  {districtsCount} <span className="text-xs font-normal text-slate-400">/ 64</span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0A58CA] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
            </EnterpriseCard>
          </div>

          {/* Search & Multi-Filter Toolbar */}
          <EnterpriseCard className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('directory')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'directory' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'en' ? 'Outlet Directory' : 'আউটলেট তালিকা'}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('comparison')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'comparison' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Performance Comparison' : 'পারফরম্যান্স তুলনা'}</span>
                </button>
              </div>

              <div className="text-xs text-slate-500 font-medium">
                Showing <strong className="font-mono-tabular text-slate-900">{visibleOutlets.length}</strong> of{' '}
                <strong className="font-mono-tabular text-slate-900">{authorizedOutlets.length}</strong> outlets
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="relative lg:col-span-5">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  aria-label="Search outlets"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Outlet ID, name, owner, manager, district..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Filter by District"
                  value={districtFilter}
                  onChange={(e) => {
                    setDistrictFilter(e.target.value);
                    setUpazilaFilter('ALL');
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                >
                  <option value="ALL">All Districts ({districtFilterOptions.length})</option>
                  {districtFilterOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by Upazila"
                  value={upazilaFilter}
                  onChange={(e) => setUpazilaFilter(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                >
                  <option value="ALL">All Upazilas</option>
                  {upazilaFilterOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active Only</option>
                  <option value="suspended">Deactivated</option>
                </select>
              </div>
            </div>
          </EnterpriseCard>

          {viewMode === 'comparison' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <EnterpriseCard className="lg:col-span-5 p-5 sm:p-6 space-y-4">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                    Outlet Performance Benchmark
                  </h3>
                  <p className="text-xs text-slate-500">
                    Compare remittance volume, card custody, and verified KYC conversions across filtered outlets
                  </p>
                </div>
                <OutletPerformanceChart metrics={performanceMetrics} />
              </EnterpriseCard>

              <EnterpriseCard className="lg:col-span-7 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                    Branch Comparative Scorecard
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Outlet</th>
                        <th className="py-3 px-3 font-semibold text-right">Staff</th>
                        <th className="py-3 px-3 font-semibold text-right">KYC Conv.</th>
                        <th className="py-3 px-3 font-semibold text-right">Cards (Deliv.)</th>
                        <th className="py-3 px-4 font-semibold text-right">Remittance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {performanceMetrics.length === 0 ? (
                        <tr>
                          <td colSpan={5}>
                            <EmptyStateCard title="No Outlets" description={t(lang, 'emptyState')} />
                          </td>
                        </tr>
                      ) : (
                        performanceMetrics.map((m) => (
                          <tr key={m.outletId} className="hover:bg-slate-50/80">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">{m.outletName}</div>
                              <div className="font-mono-tabular text-[11px] text-[#003B70]">{m.outletCode}</div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono-tabular">{m.activeStaff}</td>
                            <td className="py-3 px-3 text-right font-mono-tabular">
                              <span className="font-semibold text-slate-900">{m.kycConversionPct}%</span>{' '}
                              <span className="text-slate-400">({m.kycVerified}/{m.kycTotal})</span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono-tabular">
                              {m.cardsHeld} <span className="text-emerald-700 font-semibold">({m.cardsDelivered})</span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900">
                              {formatBDT(m.remittanceVolumeBDT)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </EnterpriseCard>
            </div>
          )}

          {/* Desktop Outlet Directory Table */}
          <EnterpriseCard className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Outlet ID & Name</th>
                    <th className="py-3 px-3 font-semibold">District / Upazila</th>
                    <th className="py-3 px-3 font-semibold">Owner & Manager</th>
                    <th className="py-3 px-3 font-semibold">Contact & Email</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleOutlets.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <EmptyStateCard
                          title={lang === 'en' ? 'No Outlets Match Filter' : 'কোনো আউটলেট পাওয়া যায়নি'}
                          description={t(lang, 'emptyState')}
                        />
                      </td>
                    </tr>
                  ) : (
                    visibleOutlets.map((outlet) => {
                      const canEditThis =
                        isSuperAdmin || (isOutletAdminRole(user.role) && user.outletId === outlet.id);
                      return (
                        <tr key={outlet.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => setSelectedDetailOutletId(outlet.id)}
                              className="text-left group"
                            >
                              <div className="font-semibold text-slate-900 group-hover:text-[#003B70] transition-colors">
                                {outlet.name}
                              </div>
                              <div className="font-mono-tabular text-[11px] font-bold text-[#003B70]">
                                {outlet.outletCode}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-[230px]">
                                {outlet.address}
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-3 text-slate-700">
                            <div className="font-medium">{outlet.district}</div>
                            <div className="text-[11px] text-slate-500">{outlet.upazila}</div>
                          </td>
                          <td className="py-3.5 px-3 text-slate-700">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-slate-900">{outlet.ownerName}</span>
                              {outlet.ownerUid && (
                                <span
                                  title="Linked Firebase Auth Owner Account"
                                  className="text-emerald-600 shrink-0"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">Mgr: {outlet.managerName}</div>
                          </td>
                          <td className="py-3.5 px-3 text-slate-700">
                            <div className="font-mono-tabular">{outlet.contact}</div>
                            <div className="text-[11px] text-slate-500">{outlet.email}</div>
                          </td>
                          <td className="py-3.5 px-3">
                            <StatusBadge
                              label={outlet.status === 'active' ? 'Active' : 'Deactivated'}
                              tone={getStatusTone(outlet.status)}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedDetailOutletId(outlet.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#003B70]/8 hover:bg-[#003B70]/15 text-[#003B70] rounded-lg font-semibold transition-colors"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Manage</span>
                              </button>
                              {canEditThis && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(outlet)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 font-semibold transition-colors"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              )}
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => openAssignOwnerModal(outlet)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 font-semibold transition-colors"
                                  title="Assign or change Outlet Owner"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>Owner</span>
                                </button>
                              )}
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setStatusTargetOutlet(outlet)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${
                                    outlet.status === 'active'
                                      ? 'bg-red-50 text-[#E31E24] hover:bg-red-100'
                                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  }`}
                                >
                                  <Power className="w-3 h-3" />
                                  <span>{outlet.status === 'active' ? 'Deactivate' : 'Activate'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </EnterpriseCard>

          {/* Mobile Card Directory (zero horizontal overflow) */}
          <div className="md:hidden space-y-3">
            {visibleOutlets.length === 0 ? (
              <EnterpriseCard>
                <EmptyStateCard
                  title={lang === 'en' ? 'No Outlets Match Filter' : 'কোনো আউটলেট পাওয়া যায়নি'}
                  description={t(lang, 'emptyState')}
                />
              </EnterpriseCard>
            ) : (
              visibleOutlets.map((outlet) => {
                const canEditThis =
                  isSuperAdmin || (isOutletAdminRole(user.role) && user.outletId === outlet.id);
                return (
                  <EnterpriseCard key={outlet.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono-tabular text-[11px] font-bold text-[#003B70]">
                          {outlet.outletCode}
                        </div>
                        <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                          {outlet.name}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {outlet.district}, {outlet.upazila}
                        </p>
                      </div>
                      <StatusBadge
                        label={outlet.status === 'active' ? 'Active' : 'Deactivated'}
                        tone={getStatusTone(outlet.status)}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5">
                      <div className="min-w-0">
                        <span className="text-slate-400 block">Owner</span>
                        <span className="font-semibold text-slate-800 truncate block">{outlet.ownerName}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-slate-400 block">Manager</span>
                        <span className="font-semibold text-slate-800 truncate block">{outlet.managerName}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedDetailOutletId(outlet.id)}
                        className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#003B70] text-white rounded-lg text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Manage</span>
                      </button>
                      {canEditThis && (
                        <button
                          type="button"
                          onClick={() => openEdit(outlet)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => openAssignOwnerModal(outlet)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Owner</span>
                        </button>
                      )}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setStatusTargetOutlet(outlet)}
                          className={`inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold ${
                            outlet.status === 'active'
                              ? 'bg-red-50 text-[#E31E24]'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{outlet.status === 'active' ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      )}
                    </div>
                  </EnterpriseCard>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Add / Edit Outlet Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => {
          setOwnerPassword('');
          setModalOpen(false);
        }}
        title={
          editingOutlet
            ? `Edit Outlet · ${editingOutlet.outletCode}`
            : 'Add New DBBL Agent Banking Outlet'
        }
        subtitle={
          editingOutlet
            ? 'All operational records remain strictly isolated to this Outlet ID.'
            : 'Super Admin provisioning: auto-generates unique Outlet ID, assigns Outlet Owner login, and writes audit logs.'
        }
        maxWidthClass="max-w-3xl"
      >
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24] font-medium">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-5 text-xs">
          {/* Section 1: Outlet Location & Auto-Generated ID */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#003B70]">
              1. Outlet Identification & Bangladesh Location
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="outlet-district" className="block font-semibold text-slate-700 mb-1">
                  District (64 Districts) *
                </label>
                <select
                  id="outlet-district"
                  disabled={Boolean(editingOutlet && !isSuperAdmin)}
                  value={form.district}
                  onChange={(e) => handleDistrictChangeInModal(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                >
                  {BANGLADESH_DISTRICTS.map((d) => (
                    <option key={d.code} value={d.name}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="outlet-upazila" className="block font-semibold text-slate-700 mb-1">
                  Upazila / Thana *
                </label>
                <select
                  id="outlet-upazila"
                  disabled={Boolean(editingOutlet && !isSuperAdmin)}
                  value={form.upazila}
                  onChange={(e) => setForm({ ...form, upazila: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                >
                  {upazilaSuggestions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="__custom__">Other / Custom Upazila...</option>
                </select>
                {form.upazila === '__custom__' && (
                  <input
                    type="text"
                    required
                    value={form.customUpazila}
                    onChange={(e) => setForm({ ...form, customUpazila: e.target.value })}
                    placeholder="Enter Upazila or Thana name"
                    className="w-full mt-2 px-3 py-2 border border-slate-300 rounded-lg"
                  />
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="outlet-code" className="font-semibold text-slate-700">
                    Unique Outlet ID *
                  </label>
                  {!editingOutlet && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRegenerateCode}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#003B70] hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Auto-Generate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualCodeOverride((v) => !v)}
                        className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                      >
                        {manualCodeOverride ? 'Auto' : 'Edit'}
                      </button>
                    </div>
                  )}
                </div>
                <input
                  id="outlet-code"
                  type="text"
                  required
                  readOnly={Boolean(editingOutlet) || !manualCodeOverride}
                  value={form.outletCode}
                  onChange={(e) => {
                    const code = sanitizeCode(e.target.value);
                    setForm({ ...form, outletCode: code, outletId: code });
                  }}
                  placeholder="DBBL-DHK-004"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular font-semibold bg-slate-50 read-only:text-[#003B70]"
                />
              </div>

              <div>
                <label htmlFor="outlet-name" className="block font-semibold text-slate-700 mb-1">
                  Outlet Name *
                </label>
                <input
                  id="outlet-name"
                  type="text"
                  required
                  disabled={Boolean(editingOutlet && !isSuperAdmin)}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Kandirpar Agent Banking Point"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>

              <div>
                <label htmlFor="outlet-contact" className="block font-semibold text-slate-700 mb-1">
                  Outlet Contact Phone *
                </label>
                <input
                  id="outlet-contact"
                  type="text"
                  required
                  value={form.contact}
                  onChange={(e) => setForm({ ...form, contact: e.target.value })}
                  placeholder="+88017XXXXXXXX"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>

              <div>
                <label htmlFor="outlet-email" className="block font-semibold text-slate-700 mb-1">
                  Outlet Official Email *
                </label>
                <input
                  id="outlet-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="branch@example.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="outlet-address" className="block font-semibold text-slate-700 mb-1">
                  Full Street Address *
                </label>
                <input
                  id="outlet-address"
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Plot / Holding, Main Road, Bazar / Sector"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Outlet Owner & Secure Login Account (Super Admin) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#003B70]">
                2. Outlet Owner & Login Account {isSuperAdmin ? '(Super Admin Exclusive)' : '(Read-Only)'}
              </div>
              {!editingOutlet && isSuperAdmin && (
                <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                  {([
                    { id: 'create_account', label: 'Create Login Account' },
                    { id: 'link_existing', label: 'Existing User' },
                    { id: 'metadata_only', label: 'Info Only' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOwnerProvisionMode(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        ownerProvisionMode === opt.id
                          ? 'bg-[#003B70] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!editingOutlet && ownerProvisionMode === 'link_existing' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Existing User *</label>
                <select
                  value={form.ownerUid}
                  onChange={(e) => {
                    const uid = e.target.value;
                    const found = linkableOwnerUsers.find((u) => u.uid === uid);
                    setForm({
                      ...form,
                      ownerUid: uid,
                      ownerName: found ? found.displayName : form.ownerName,
                      ownerEmail: found ? found.email : form.ownerEmail,
                      ownerPhone: found?.phone || form.ownerPhone,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Choose user to promote to Outlet Owner --</option>
                  {linkableOwnerUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email}) — {u.outletId}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="outlet-owner" className="block font-semibold text-slate-700 mb-1">
                  Outlet Owner Name *
                </label>
                <input
                  id="outlet-owner"
                  type="text"
                  required
                  disabled={!isSuperAdmin}
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  placeholder="Md. Aminul Haque"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label htmlFor="outlet-owner-email" className="block font-semibold text-slate-700 mb-1">
                  Owner Login Email {ownerProvisionMode === 'create_account' && !editingOutlet ? '*' : ''}
                </label>
                <input
                  id="outlet-owner-email"
                  type="email"
                  required={Boolean(!editingOutlet && ownerProvisionMode === 'create_account')}
                  disabled={!isSuperAdmin}
                  value={form.ownerEmail}
                  onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                  placeholder="owner@example.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label htmlFor="outlet-owner-phone" className="block font-semibold text-slate-700 mb-1">
                  Owner Mobile
                </label>
                <input
                  id="outlet-owner-phone"
                  type="text"
                  disabled={!isSuperAdmin}
                  value={form.ownerPhone}
                  onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                  placeholder="+88018XXXXXXXX"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono-tabular disabled:bg-slate-100"
                />
              </div>
            </div>

            {!editingOutlet && isSuperAdmin && ownerProvisionMode === 'create_account' && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="owner-temp-pw" className="font-semibold text-slate-700">
                    Initial Temporary Login Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => setOwnerPassword(generateSecureTemporaryPassword(12))}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#003B70] hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Regenerate Secure Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="owner-temp-pw"
                    type={showOwnerPw ? 'text' : 'password'}
                    required
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-lg font-mono-tabular bg-white"
                  />
                  <button
                    type="button"
                    aria-label="Toggle owner password visibility"
                    onClick={() => setShowOwnerPw((v) => !v)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                  >
                    {showOwnerPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Sent directly to Firebase Authentication (`createUserWithEmailAndPassword` + email verification) and wiped from memory. Plaintext passwords are never stored in Firestore or audit logs.
                </p>
              </div>
            )}
          </div>

          {/* Section 3: Outlet Manager Assignment */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#003B70]">
              3. Outlet Manager & Status
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="outlet-manager" className="block font-semibold text-slate-700 mb-1">
                  Outlet Manager Name *
                </label>
                <input
                  id="outlet-manager"
                  type="text"
                  required
                  value={form.managerName}
                  onChange={(e) => setForm({ ...form, managerName: e.target.value })}
                  placeholder="Kamrul Hasan"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="outlet-manager-email" className="block font-semibold text-slate-700 mb-1">
                  Manager Email
                </label>
                <input
                  id="outlet-manager-email"
                  type="email"
                  value={form.managerEmail}
                  onChange={(e) => setForm({ ...form, managerEmail: e.target.value })}
                  placeholder="manager@example.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="outlet-status" className="block font-semibold text-slate-700 mb-1">
                  Outlet Status
                </label>
                <select
                  id="outlet-status"
                  disabled={!isSuperAdmin}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'suspended' })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                >
                  <option value="active">Active (Operational)</option>
                  <option value="suspended">Deactivated (Suspended)</option>
                </select>
              </div>
            </div>

            {!editingOutlet && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={createManagerEmployeeRecord}
                  onChange={(e) => setCreateManagerEmployeeRecord(e.target.checked)}
                  className="rounded border-slate-300 text-[#003B70]"
                />
                <span>Also register this Outlet Manager in the outlet&apos;s staff directory</span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setOwnerPassword('');
                setModalOpen(false);
              }}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[#003B70] hover:bg-[#00284d] text-white rounded-lg font-semibold disabled:opacity-60"
            >
              {submitting
                ? 'Provisioning...'
                : editingOutlet
                ? t(lang, 'save')
                : 'Create Outlet & Assign Owner'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Assign / Reassign Outlet Owner Modal (Super Admin Only) */}
      <ModalDialog
        open={Boolean(ownerModalOutlet)}
        onClose={() => {
          setAssignOwnerPw('');
          setOwnerModalOutlet(null);
        }}
        title={ownerModalOutlet ? `Assign Outlet Owner · ${ownerModalOutlet.outletCode}` : 'Assign Owner'}
        subtitle="Only Super Admin can assign or replace an Outlet Owner and provision login access."
        maxWidthClass="max-w-xl"
      >
        {assignOwnerError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24] font-medium">
            {assignOwnerError}
          </div>
        )}
        <form onSubmit={handleAssignOwnerSubmit} className="space-y-4 text-xs">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'create_account', label: 'Create Secure Login' },
              { id: 'link_existing', label: 'Link Existing User' },
              { id: 'metadata_only', label: 'Update Owner Info Only' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAssignOwnerMode(opt.id)}
                className={`px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                  assignOwnerMode === opt.id
                    ? 'bg-white text-[#003B70] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {assignOwnerMode === 'link_existing' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Existing User *</label>
              <select
                value={assignOwnerUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setAssignOwnerUid(uid);
                  const found = linkableOwnerUsers.find((u) => u.uid === uid);
                  if (found) {
                    setAssignOwnerName(found.displayName);
                    setAssignOwnerEmail(found.email);
                    setAssignOwnerPhone(found.phone || '');
                  }
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Choose platform user --</option>
                {linkableOwnerUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Owner Full Name *</label>
              <input
                type="text"
                required
                value={assignOwnerName}
                onChange={(e) => setAssignOwnerName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Owner Email *</label>
              <input
                type="email"
                required
                value={assignOwnerEmail}
                onChange={(e) => setAssignOwnerEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Owner Contact Phone</label>
              <input
                type="text"
                value={assignOwnerPhone}
                onChange={(e) => setAssignOwnerPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
          </div>

          {assignOwnerMode === 'create_account' && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-700">Temporary Login Password *</label>
                <button
                  type="button"
                  onClick={() => setAssignOwnerPw(generateSecureTemporaryPassword(12))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#003B70] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate Password</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showAssignPw ? 'text' : 'password'}
                  required
                  value={assignOwnerPw}
                  onChange={(e) => setAssignOwnerPw(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-lg font-mono-tabular bg-white"
                />
                <button
                  type="button"
                  aria-label="Toggle assign password visibility"
                  onClick={() => setShowAssignPw((v) => !v)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                >
                  {showAssignPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Creates an isolated `outlet_owner` Firebase Auth login and clears the password immediately.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setAssignOwnerPw('');
                setOwnerModalOutlet(null);
              }}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assignOwnerSubmitting}
              className="px-5 py-2 bg-[#003B70] hover:bg-[#00284d] text-white rounded-lg font-semibold disabled:opacity-60"
            >
              {assignOwnerSubmitting ? 'Assigning...' : 'Save Owner Assignment'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Activate / Deactivate Outlet Confirmation Dialog */}
      <ModalDialog
        open={Boolean(statusTargetOutlet)}
        onClose={() => setStatusTargetOutlet(null)}
        title={
          statusTargetOutlet?.status === 'active'
            ? `Deactivate Outlet · ${statusTargetOutlet.outletCode}`
            : `Activate Outlet · ${statusTargetOutlet?.outletCode || ''}`
        }
        subtitle="Status changes are immediately recorded in the immutable audit trail."
        maxWidthClass="max-w-md"
      >
        {statusTargetOutlet && (
          <div className="space-y-4 text-xs">
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                statusTargetOutlet.status === 'active'
                  ? 'bg-red-50 border-red-200 text-[#E31E24]'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {statusTargetOutlet.status === 'active'
                    ? `Confirm deactivation of ${statusTargetOutlet.name}?`
                    : `Confirm re-activation of ${statusTargetOutlet.name}?`}
                </div>
                <p className="mt-1 opacity-90">
                  {statusTargetOutlet.status === 'active'
                    ? 'The outlet will be marked Deactivated across Super Admin directories and reporting.'
                    : 'The outlet will return to Active operational standing.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStatusTargetOutlet(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusSubmitting}
                onClick={handleConfirmToggleStatus}
                className={`px-4 py-2 rounded-lg font-semibold text-white disabled:opacity-60 ${
                  statusTargetOutlet.status === 'active'
                    ? 'bg-[#E31E24] hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {statusSubmitting
                  ? 'Updating...'
                  : statusTargetOutlet.status === 'active'
                  ? 'Confirm Deactivate'
                  : 'Confirm Activate'}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
