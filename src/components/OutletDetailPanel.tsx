import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Building2,
  CreditCard,
  Edit2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AssignOutletStaffInput,
  AtmCard,
  AtmCardTransfer,
  AuditLogRecord,
  BrandingSetting,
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
  canAccessOutletRecord,
  canManageOutlets,
  computeAtmInventoryBreakdown,
  computeDashboardSummary,
  formatBDT,
  generateSecureTemporaryPassword,
  isOutletAdminRole,
  validateLoginPasswordStrength,
} from '../utils/domainRules';
import { computeCardInventorySummaryExtended, computeMonthlyPerformance } from '../utils/analytics';
import { exportTableToExcel, exportTableToPdf } from '../utils/exportReports';
import { ROLE_LABELS } from '../i18n/translations';
import {
  AtmLifecycleDonutChart,
  EmptyStateCard,
  EnterpriseCard,
  ModalDialog,
  MonthlyPerformanceChart,
  StatusBadge,
  getStatusTone,
} from './EnterprisePrimitives';

type DetailTab = 'dashboard' | 'employees' | 'kyc' | 'transactions' | 'atm_cards' | 'reports';

interface OutletDetailPanelProps {
  lang: Language;
  user: UserProfile;
  outlet: Outlet;
  users: UserProfile[];
  employees: Employee[];
  customers: Customer[];
  kycRecords: KycRecord[];
  remittances: RemittanceRecord[];
  atmCards: AtmCard[];
  atmCardTransfers: AtmCardTransfer[];
  leaveRequests: LeaveRequest[];
  auditLogs: AuditLogRecord[];
  branding: BrandingSetting;
  onBack: () => void;
  onEditOutlet: (outlet: Outlet) => void;
  onOpenAssignOwner: (outlet: Outlet) => void;
  onRequestToggleStatus: (outlet: Outlet) => void;
  onAssignOutletStaff: (
    input: AssignOutletStaffInput
  ) => Promise<{ employeeId: string; userUid?: string; verificationEmailSent: boolean }>;
}

export const OutletDetailPanel: React.FC<OutletDetailPanelProps> = ({
  lang,
  user,
  outlet,
  users,
  employees,
  customers,
  kycRecords,
  remittances,
  atmCards,
  atmCardTransfers,
  leaveRequests,
  auditLogs,
  branding,
  onBack,
  onEditOutlet,
  onOpenAssignOwner,
  onRequestToggleStatus,
  onAssignOutletStaff,
}) => {
  const [subTab, setSubTab] = useState<DetailTab>('dashboard');
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffMode, setStaffMode] = useState<'create_account' | 'link_existing' | 'directory_only'>('directory_only');
  const [staffRole, setStaffRole] = useState<'outlet_manager' | 'employee'>('outlet_manager');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffDesignation, setStaffDesignation] = useState('Outlet Manager');
  const [staffNidLast4, setStaffNidLast4] = useState('');
  const [staffJoiningDate, setStaffJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [staffExistingUid, setStaffExistingUid] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPw, setShowStaffPw] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffNotice, setStaffNotice] = useState<string | null>(null);
  const [staffSubmitting, setStaffSubmitting] = useState(false);

  const isSuperAdmin = canManageOutlets(user.role);
  const canEditThisOutlet =
    isSuperAdmin || (isOutletAdminRole(user.role) && user.outletId === outlet.id);
  const canAssignStaff =
    isSuperAdmin || (isOutletAdminRole(user.role) && user.outletId === outlet.id);
  const isAuthorized = canAccessOutletRecord(user, outlet.id);

  // Strict outlet isolation across every collection
  const outletEmployees = useMemo(
    () => employees.filter((e) => e.outletId === outlet.id),
    [employees, outlet.id]
  );
  const outletCustomers = useMemo(
    () => customers.filter((c) => c.outletId === outlet.id),
    [customers, outlet.id]
  );
  const outletKyc = useMemo(
    () => kycRecords.filter((k) => k.outletId === outlet.id),
    [kycRecords, outlet.id]
  );
  const outletRemittances = useMemo(
    () => remittances.filter((r) => r.outletId === outlet.id),
    [remittances, outlet.id]
  );
  const outletCards = useMemo(
    () => atmCards.filter((c) => c.currentOutletId === outlet.id),
    [atmCards, outlet.id]
  );
  const outletLeaves = useMemo(
    () => leaveRequests.filter((l) => l.outletId === outlet.id),
    [leaveRequests, outlet.id]
  );
  const outletAuditLogs = useMemo(
    () => auditLogs.filter((a) => a.outletId === outlet.id),
    [auditLogs, outlet.id]
  );

  const summary = useMemo(
    () =>
      computeDashboardSummary({
        outlets: [outlet],
        employees: outletEmployees,
        customers: outletCustomers,
        kycRecords: outletKyc,
        remittances: outletRemittances,
        atmCards: outletCards,
        leaveRequests: outletLeaves,
      }),
    [outlet, outletEmployees, outletCustomers, outletKyc, outletRemittances, outletCards, outletLeaves]
  );

  const cardBreakdown = useMemo(() => computeAtmInventoryBreakdown(outletCards), [outletCards]);
  const cardExtended = useMemo(
    () => computeCardInventorySummaryExtended(outletCards, atmCardTransfers),
    [outletCards, atmCardTransfers]
  );
  const monthlyPoints = useMemo(
    () =>
      computeMonthlyPerformance({
        remittances: outletRemittances,
        kycRecords: outletKyc,
        atmCards: outletCards,
        monthsBack: 6,
      }),
    [outletRemittances, outletKyc, outletCards]
  );

  const linkableUsers = useMemo(
    () =>
      users.filter(
        (u) => u.role !== 'super_admin' && (u.outletId === 'UNASSIGNED' || u.outletId === outlet.id)
      ),
    [users, outlet.id]
  );

  if (!isAuthorized) {
    return (
      <EnterpriseCard className="p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-[#E31E24] mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-display text-base font-bold text-slate-900">
          Outlet Isolation Policy · Access Restricted
        </h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Your role is strictly isolated to your assigned outlet. You cannot inspect records belonging to{' '}
          <strong className="text-slate-900">{outlet.outletCode}</strong>.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#003B70] text-white text-xs font-semibold rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Outlet Management</span>
        </button>
      </EnterpriseCard>
    );
  }

  const openStaffModal = (presetRole: 'outlet_manager' | 'employee') => {
    setStaffRole(presetRole);
    setStaffDesignation(presetRole === 'outlet_manager' ? 'Outlet Manager' : 'Banking Operations Officer');
    setStaffMode(isSuperAdmin ? 'create_account' : 'directory_only');
    setStaffName('');
    setStaffEmail('');
    setStaffPhone('');
    setStaffNidLast4('');
    setStaffExistingUid('');
    setStaffPassword(isSuperAdmin ? generateSecureTemporaryPassword(12) : '');
    setStaffError(null);
    setStaffModalOpen(true);
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !staffEmail.trim() || !staffPhone.trim()) {
      setStaffError('Full name, email, and contact phone are required.');
      return;
    }
    if (staffMode === 'create_account') {
      const pwCheck = validateLoginPasswordStrength(staffPassword);
      if (!pwCheck.ok) {
        setStaffError(pwCheck.error || 'Password does not meet security policy.');
        return;
      }
    }
    if (staffMode === 'link_existing' && !staffExistingUid) {
      setStaffError('Select an existing user to assign to this outlet.');
      return;
    }

    setStaffSubmitting(true);
    setStaffError(null);
    try {
      const res = await onAssignOutletStaff({
        outlet,
        fullName: staffName.trim(),
        email: staffEmail.trim(),
        phone: staffPhone.trim(),
        role: staffRole,
        designation: staffDesignation.trim() || (staffRole === 'outlet_manager' ? 'Outlet Manager' : 'Officer'),
        nidMasked: staffNidLast4.trim() ? `******${staffNidLast4.trim().slice(-4)}` : '',
        joiningDate: staffJoiningDate,
        existingUserUid: staffMode === 'link_existing' ? staffExistingUid : undefined,
        createAuthAccount: staffMode === 'create_account',
        password: staffMode === 'create_account' ? staffPassword : undefined,
      });
      // Immediately scrub ephemeral password from component memory
      setStaffPassword('');
      setStaffModalOpen(false);
      setStaffNotice(
        res.verificationEmailSent
          ? `${staffName} assigned as ${ROLE_LABELS[staffRole].en}. Verification email dispatched to ${staffEmail}.`
          : `${staffName} assigned as ${ROLE_LABELS[staffRole].en} for ${outlet.outletCode}.`
      );
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to assign outlet staff.');
    } finally {
      setStaffSubmitting(false);
    }
  };

  const handleExportOutletSummaryPdf = async () => {
    await exportTableToPdf({
      title: `${outlet.name} (${outlet.outletCode}) · Outlet Operational Statement`,
      subtitle: `${outlet.district}, ${outlet.upazila} · Status: ${outlet.status.toUpperCase()}`,
      headers: ['Metric / Module', 'Count / Summary', 'Detail'],
      rows: [
        ['Outlet ID & Code', outlet.outletCode, `${outlet.name} (${outlet.address})`],
        ['Owner & Manager', outlet.ownerName, `Manager: ${outlet.managerName} · ${outlet.contact}`],
        ['Active Staff', outletEmployees.filter((e) => e.status === 'active').length, `${outletEmployees.length} total registered`],
        ['Customers & KYC', outletCustomers.length, `${summary.kycVerified} verified · ${summary.kycPending} pending`],
        ['Foreign Remittance', formatBDT(summary.remittanceTotalBDT), `${summary.remittanceCount} transactions`],
        ['ATM Card Vault', cardBreakdown.totalReceived, `In Stock: ${cardBreakdown.inStock} · Ready: ${cardBreakdown.readyForDelivery} · Delivered: ${cardBreakdown.delivered}`],
      ],
      fileName: `${outlet.outletCode}-statement.pdf`,
      logoUrl: branding.authorizedLogoUrl,
    });
  };

  const handleExportOutletSummaryExcel = () => {
    exportTableToExcel({
      sheetName: outlet.outletCode,
      headers: ['Module', 'Reference', 'Party / Name', 'Status', 'Detail'],
      rows: [
        ...outletEmployees.map((e) => ['Employee', e.employeeCode, e.fullName, e.status, `${e.role} · ${e.designation}`]),
        ...outletKyc.map((k) => ['KYC', k.kycRef, k.customerName, k.verificationStatus, `${k.documentType} · Risk: ${k.riskLevel}`]),
        ...outletRemittances.map((r) => ['Remittance', r.remittanceRef, r.beneficiaryName, r.status, `${formatBDT(r.amountBDT)} · ${r.exchangeChannel}`]),
        ...outletCards.map((c) => ['ATM Card', c.cardRef, c.customerName || 'Vault Unassigned', c.status, c.maskedCardRef]),
      ],
      fileName: `${outlet.outletCode}-records.xlsx`,
    });
  };

  const subTabs: { id: DetailTab; label: string; count?: number }[] = [
    { id: 'dashboard', label: lang === 'en' ? 'Outlet Dashboard' : 'ড্যাশবোর্ড' },
    { id: 'employees', label: lang === 'en' ? 'Employees & Roles' : 'কর্মচারী', count: outletEmployees.length },
    { id: 'kyc', label: lang === 'en' ? 'KYC Records' : 'কেওয়াইসি', count: outletKyc.length },
    { id: 'transactions', label: lang === 'en' ? 'Transactions' : 'লেনদেন', count: outletRemittances.length },
    { id: 'atm_cards', label: lang === 'en' ? 'ATM Inventory' : 'এটিএম কার্ড', count: outletCards.length },
    { id: 'reports', label: lang === 'en' ? 'Reports & Audit' : 'রিপোর্ট ও অডিট', count: outletAuditLogs.length },
  ];

  return (
    <div className="space-y-5">
      {staffNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-800">
          <div className="flex items-center gap-2 font-medium">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{staffNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStaffNotice(null)}
            className="text-emerald-700 font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Outlet Header Card */}
      <EnterpriseCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003B70] hover:text-[#E31E24] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'en' ? 'Back to Outlet Management' : 'আউটলেট তালিকায় ফিরুন'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {canEditThisOutlet && (
              <button
                type="button"
                onClick={() => onEditOutlet(outlet)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Outlet</span>
              </button>
            )}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => onOpenAssignOwner(outlet)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#003B70]/30 bg-[#003B70]/5 text-[#003B70] rounded-lg text-xs font-semibold hover:bg-[#003B70]/10 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Assign Owner</span>
              </button>
            )}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => onRequestToggleStatus(outlet)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  outlet.status === 'active'
                    ? 'bg-red-50 text-[#E31E24] hover:bg-red-100'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{outlet.status === 'active' ? 'Deactivate' : 'Activate'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-md bg-[#003B70] text-white">
                {outlet.outletCode}
              </span>
              <StatusBadge
                label={outlet.status === 'active' ? 'Active' : 'Deactivated'}
                tone={getStatusTone(outlet.status)}
              />
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                <ShieldCheck className="w-3 h-3" />
                <span>Strict Outlet Data Isolation</span>
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
              {outlet.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {outlet.district}, {outlet.upazila} — {outlet.address}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tabular">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                {outlet.contact}
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {outlet.email}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Outlet Owner
              </div>
              <div className="font-bold text-slate-900 mt-0.5">{outlet.ownerName}</div>
              <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                {outlet.ownerEmail || 'No email linked'}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Outlet Manager
              </div>
              <div className="font-bold text-slate-900 mt-0.5">{outlet.managerName}</div>
              <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                {outlet.managerEmail || 'No email linked'}
              </div>
            </div>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-t border-slate-100 pt-3">
          {subTabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#003B70] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </EnterpriseCard>

      {/* Sub-tab 1: Scoped Outlet Dashboard */}
      {subTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <EnterpriseCard className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                <span>Outlet Staff</span>
                <Users className="w-4 h-4 text-[#0A58CA]" />
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900">{summary.totalEmployees}</div>
              <div className="text-[11px] text-slate-500">
                {outletEmployees.length} total · {summary.pendingLeaves} pending leave
              </div>
            </EnterpriseCard>

            <EnterpriseCard className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                <span>Customers & KYC</span>
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900">{summary.totalCustomers}</div>
              <div className="text-[11px] text-slate-500">
                <span className="text-emerald-700 font-semibold">{summary.kycVerified} verified</span> ·{' '}
                <span className="text-amber-700 font-semibold">{summary.kycPending} pending</span>
              </div>
            </EnterpriseCard>

            <EnterpriseCard className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                <span>Remittance Volume</span>
                <Banknote className="w-4 h-4 text-[#003B70]" />
              </div>
              <div className="text-xl font-bold font-mono-tabular text-slate-900 truncate">
                {formatBDT(summary.remittanceTotalBDT)}
              </div>
              <div className="text-[11px] text-slate-500">{summary.remittanceCount} outlet transactions</div>
            </EnterpriseCard>

            <EnterpriseCard className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                <span>ATM Card Custody</span>
                <CreditCard className="w-4 h-4 text-[#E31E24]" />
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900">
                {cardExtended.totalReceived}
              </div>
              <div className="text-[11px] text-slate-500">
                {cardExtended.available} stock · {cardExtended.delivered} delivered
              </div>
            </EnterpriseCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <EnterpriseCard className="lg:col-span-7 p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Outlet Monthly Performance
                </h3>
                <p className="text-xs text-slate-500">
                  Remittance disbursement, KYC onboarding, and card intake isolated to {outlet.outletCode}
                </p>
              </div>
              <MonthlyPerformanceChart points={monthlyPoints} />
            </EnterpriseCard>

            <EnterpriseCard className="lg:col-span-5 p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Outlet ATM Vault Distribution
                </h3>
                <p className="text-xs text-slate-500">Current physical card lifecycle at this branch</p>
              </div>
              <AtmLifecycleDonutChart
                available={cardExtended.available}
                pendingDelivery={cardExtended.pendingDelivery}
                delivered={cardExtended.delivered}
                inTransit={cardExtended.pendingTransfer}
                issuesOrReturned={cardExtended.returned + cardExtended.damaged + cardExtended.lost}
              />
            </EnterpriseCard>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Employees & Manager Assignment */}
      {subTab === 'employees' && (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Outlet Leadership & Staff Directory
              </h3>
              <p className="text-xs text-slate-500">
                Assign Outlet Manager and employees strictly isolated to {outlet.outletCode}
              </p>
            </div>
            {canAssignStaff && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openStaffModal('outlet_manager')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#003B70]/30 text-[#003B70] hover:bg-[#003B70]/5 rounded-lg text-xs font-semibold transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Assign Manager</span>
                </button>
                <button
                  type="button"
                  onClick={() => openStaffModal('employee')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#003B70] hover:bg-[#00284d] text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Employee</span>
                </button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-3 font-semibold">Role</th>
                  <th className="py-3 px-3 font-semibold">Designation</th>
                  <th className="py-3 px-3 font-semibold">Contact</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyStateCard
                        title="No Staff Assigned Yet"
                        description="Assign an Outlet Manager or add staff members for this outlet."
                      />
                    </td>
                  </tr>
                ) : (
                  outletEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{emp.fullName}</div>
                        <div className="font-mono-tabular text-[11px] text-[#003B70]">{emp.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge
                          label={ROLE_LABELS[emp.role]?.en || emp.role}
                          tone={emp.role === 'outlet_owner' ? 'navy' : emp.role === 'outlet_manager' ? 'royal' : 'slate'}
                        />
                      </td>
                      <td className="py-3 px-3 text-slate-700">{emp.designation}</td>
                      <td className="py-3 px-3 text-slate-600">
                        <div className="font-mono-tabular">{emp.phone}</div>
                        <div className="text-[11px] text-slate-400">{emp.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge label={emp.status} tone={getStatusTone(emp.status)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      {/* Sub-tab 3: KYC Records */}
      {subTab === 'kyc' && (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Outlet KYC Verification Register
            </h3>
            <p className="text-xs text-slate-500">Customer identity verification entries scoped to {outlet.outletCode}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">KYC Ref</th>
                  <th className="py-3 px-3 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Document (Last 4)</th>
                  <th className="py-3 px-3 font-semibold">Risk</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletKyc.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyStateCard title="No KYC Records" description="No KYC entries recorded for this outlet yet." />
                    </td>
                  </tr>
                ) : (
                  outletKyc.map((k) => (
                    <tr key={k.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-[#003B70]">{k.kycRef}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{k.customerName}</div>
                        <div className="text-[11px] font-mono-tabular text-slate-400">{k.customerRef}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {k.documentType} · ****{k.nidLast4}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge
                          label={k.riskLevel}
                          tone={k.riskLevel === 'high' ? 'red' : k.riskLevel === 'medium' ? 'amber' : 'emerald'}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge label={k.verificationStatus.replace('_', ' ')} tone={getStatusTone(k.verificationStatus)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      {/* Sub-tab 4: Transactions (Remittances) */}
      {subTab === 'transactions' && (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Outlet Remittance Transactions
              </h3>
              <p className="text-xs text-slate-500">Foreign remittance disbursements handled at {outlet.outletCode}</p>
            </div>
            <div className="font-mono-tabular text-xs font-bold text-[#003B70]">
              Total: {formatBDT(summary.remittanceTotalBDT)}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reference</th>
                  <th className="py-3 px-3 font-semibold">Sender & Country</th>
                  <th className="py-3 px-3 font-semibold">Beneficiary</th>
                  <th className="py-3 px-3 font-semibold">Channel</th>
                  <th className="py-3 px-3 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletRemittances.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyStateCard
                        title="No Remittance Transactions"
                        description="No remittance disbursements recorded for this outlet yet."
                      />
                    </td>
                  </tr>
                ) : (
                  outletRemittances.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-[#003B70]">{r.remittanceRef}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{r.senderName}</div>
                        <div className="text-[11px] text-slate-500">{r.senderCountry}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">{r.beneficiaryName}</div>
                        <div className="text-[11px] font-mono-tabular text-slate-400">{r.beneficiaryPhone}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">{r.exchangeChannel}</td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                        {formatBDT(r.amountBDT)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge label={r.status} tone={getStatusTone(r.status)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      {/* Sub-tab 5: ATM Card Inventory */}
      {subTab === 'atm_cards' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total', val: cardBreakdown.totalReceived },
              { label: 'In Stock', val: cardBreakdown.inStock },
              { label: 'Assigned', val: cardBreakdown.assigned },
              { label: 'Ready Del.', val: cardBreakdown.readyForDelivery },
              { label: 'Delivered', val: cardBreakdown.delivered },
              { label: 'Transit', val: cardBreakdown.pendingTransfer },
              { label: 'Issues/Ret.', val: cardBreakdown.returned + cardBreakdown.damaged + cardBreakdown.lost },
            ].map((m) => (
              <EnterpriseCard key={m.label} className="p-3 text-center">
                <div className="text-[11px] text-slate-500 font-medium">{m.label}</div>
                <div className="text-lg font-bold font-mono-tabular text-slate-900 mt-0.5">{m.val}</div>
              </EnterpriseCard>
            ))}
          </div>

          <EnterpriseCard className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Card Ref</th>
                    <th className="py-3 px-3 font-semibold">Masked Ref</th>
                    <th className="py-3 px-3 font-semibold">Customer</th>
                    <th className="py-3 px-3 font-semibold">Responsible</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {outletCards.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyStateCard title="No ATM Cards in Vault" description="No ATM cards are currently held at this outlet." />
                      </td>
                    </tr>
                  ) : (
                    outletCards.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-mono-tabular font-semibold text-[#003B70]">{c.cardRef}</td>
                        <td className="py-3 px-3 font-mono-tabular text-slate-700">{c.maskedCardRef}</td>
                        <td className="py-3 px-3 text-slate-700">{c.customerName || 'Vault Unassigned'}</td>
                        <td className="py-3 px-3 text-slate-600">{c.responsibleEmployee}</td>
                        <td className="py-3 px-4">
                          <StatusBadge label={c.status.replace(/_/g, ' ')} tone={getStatusTone(c.status)} />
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

      {/* Sub-tab 6: Reports & Audit Log */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <EnterpriseCard className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Outlet Compliance Reports & Audit Trail
              </h3>
              <p className="text-xs text-slate-500">
                Export verified PDF/Excel operational statements strictly for {outlet.outletCode}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportOutletSummaryPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#003B70] hover:bg-[#00284d] text-white rounded-lg text-xs font-semibold transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export Outlet PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportOutletSummaryExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>Export Outlet Excel</span>
              </button>
            </div>
          </EnterpriseCard>

          <EnterpriseCard className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
              <History className="w-4 h-4 text-[#003B70]" />
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                Immutable Outlet Audit Log ({outletAuditLogs.length})
              </h4>
            </div>
            <div className="divide-y divide-slate-100">
              {outletAuditLogs.length === 0 ? (
                <EmptyStateCard
                  title="No Audit Events Yet"
                  description="Outlet creation, edits, status changes, and owner/staff assignments appear here."
                />
              ) : (
                outletAuditLogs.map((log) => (
                  <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          label={log.action.replace(/_/g, ' ')}
                          tone={
                            log.action.includes('DEACTIVATE')
                              ? 'red'
                              : log.action.includes('CREATE') || log.action.includes('ACTIVATE')
                              ? 'emerald'
                              : 'navy'
                          }
                        />
                        <span className="font-semibold text-slate-900">{log.actorName}</span>
                        <span className="text-[11px] text-slate-400">({log.actorRole})</span>
                      </div>
                      <p className="text-slate-600">{log.details}</p>
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Recorded'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </EnterpriseCard>
        </div>
      )}

      {/* Assign Manager / Add Employee Modal */}
      <ModalDialog
        open={staffModalOpen}
        onClose={() => {
          setStaffPassword('');
          setStaffModalOpen(false);
        }}
        title={staffRole === 'outlet_manager' ? `Assign Outlet Manager · ${outlet.outletCode}` : `Add Employee · ${outlet.outletCode}`}
        subtitle={`Staff added here are strictly isolated to ${outlet.name}.`}
        maxWidthClass="max-w-xl"
      >
        {staffError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24] font-medium">
            {staffError}
          </div>
        )}
        <form onSubmit={handleStaffSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Role *</label>
              <select
                value={staffRole}
                onChange={(e) => {
                  const r = e.target.value as 'outlet_manager' | 'employee';
                  setStaffRole(r);
                  setStaffDesignation(r === 'outlet_manager' ? 'Outlet Manager' : 'Banking Operations Officer');
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="outlet_manager">Outlet Manager</option>
                <option value="employee">Employee</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Account Assignment Mode</label>
              <select
                value={staffMode}
                onChange={(e) =>
                  setStaffMode(e.target.value as 'create_account' | 'link_existing' | 'directory_only')
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {isSuperAdmin && <option value="create_account">Create Secure Login Account</option>}
                {isSuperAdmin && <option value="link_existing">Link Existing User</option>}
                <option value="directory_only">Outlet Staff Profile Only</option>
              </select>
            </div>
          </div>

          {staffMode === 'link_existing' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Existing User *</label>
              <select
                value={staffExistingUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setStaffExistingUid(uid);
                  const found = linkableUsers.find((u) => u.uid === uid);
                  if (found) {
                    setStaffName(found.displayName);
                    setStaffEmail(found.email);
                    setStaffPhone(found.phone || '');
                  }
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Choose user --</option>
                {linkableUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Karim Uddin"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <input
                type="text"
                required
                value={staffDesignation}
                onChange={(e) => setStaffDesignation(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Address *</label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="staff@example.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="+88017XXXXXXXX"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Joining Date *</label>
              <input
                type="date"
                required
                value={staffJoiningDate}
                onChange={(e) => setStaffJoiningDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">NID Last 4 Digits</label>
              <input
                type="text"
                maxLength={4}
                value={staffNidLast4}
                onChange={(e) => setStaffNidLast4(e.target.value.replace(/\D/g, ''))}
                placeholder="4521"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
          </div>

          {staffMode === 'create_account' && isSuperAdmin && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-700">Temporary Login Password *</label>
                <button
                  type="button"
                  onClick={() => setStaffPassword(generateSecureTemporaryPassword(12))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#003B70] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate Strong Password</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showStaffPw ? 'text' : 'password'}
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-lg font-mono-tabular bg-white"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowStaffPw((v) => !v)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                >
                  {showStaffPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Sent directly to Firebase Authentication and cleared immediately. Plaintext passwords are never stored in Firestore.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setStaffPassword('');
                setStaffModalOpen(false);
              }}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={staffSubmitting}
              className="px-5 py-2 bg-[#003B70] hover:bg-[#00284d] text-white rounded-lg font-semibold disabled:opacity-60"
            >
              {staffSubmitting ? 'Assigning...' : 'Save & Assign'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
