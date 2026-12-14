import React, { useMemo, useState } from 'react';
import { Plus, Search, Shield, Users } from 'lucide-react';
import type { Employee, Language, Outlet, UserProfile, UserRole } from '../types';
import { ROLE_LABELS, t } from '../i18n/translations';
import { filterByOutletScope, isOutletAdminRole, sanitizeCode } from '../utils/domainRules';
import { EmptyStateCard, EnterpriseCard, ModalDialog, StatusBadge, getStatusTone } from './EnterprisePrimitives';

interface EmployeesViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  employees: Employee[];
  users: UserProfile[];
  selectedOutletId: string;
  onSaveEmployee: (
    emp: Omit<Employee, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onUpdateUserAccess: (
    targetUser: UserProfile,
    updates: Pick<UserProfile, 'role' | 'outletId' | 'status'>
  ) => Promise<void>;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  lang,
  user,
  outlets,
  employees,
  users,
  selectedOutletId,
  onSaveEmployee,
  onUpdateUserAccess,
}) => {
  const [tab, setTab] = useState<'employees' | 'access'>('employees');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultOutlet =
    user.outletId !== 'ALL' && user.outletId !== 'UNASSIGNED' ? user.outletId : outlets[0]?.id || '';

  const [form, setForm] = useState({
    employeeCode: '',
    outletId: defaultOutlet,
    fullName: '',
    role: 'employee' as Employee['role'],
    designation: '',
    phone: '',
    email: '',
    nidMasked: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    status: 'active' as Employee['status'],
  });

  const scopedEmployees = useMemo(() => {
    const base = filterByOutletScope(user, employees, selectedOutletId);
    const q = search.trim().toLowerCase();
    return base.filter(
      (e) =>
        !q || `${e.employeeCode} ${e.fullName} ${e.designation} ${e.email}`.toLowerCase().includes(q)
    );
  }, [user, employees, selectedOutletId, search]);

  const scopedUsers = useMemo(() => {
    if (user.role === 'super_admin') return users;
    return users.filter((u) => u.outletId === user.outletId);
  }, [user, users]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      employeeCode: `EMP-${Date.now().toString().slice(-4)}`,
      outletId: defaultOutlet,
      fullName: '',
      role: 'employee',
      designation: 'Agent Banking Officer',
      phone: '',
      email: '',
      nidMasked: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      status: 'active',
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      employeeCode: emp.employeeCode,
      outletId: emp.outletId,
      fullName: emp.fullName,
      role: emp.role,
      designation: emp.designation,
      phone: emp.phone,
      email: emp.email,
      nidMasked: emp.nidMasked || '',
      joiningDate: emp.joiningDate,
      status: emp.status,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = sanitizeCode(form.employeeCode);
    if (code.length < 2 || !form.outletId) {
      setError('Employee code and outlet assignment are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSaveEmployee({ ...form, employeeCode: code }, editing?.id);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save employee.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('employees')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'employees' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'en' ? 'Employee Directory' : 'কর্মচারী তালিকা'}
            </button>
            {isOutletAdminRole(user.role) && (
              <button
                type="button"
                onClick={() => setTab('access')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  tab === 'access' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
                }`}
              >
                {lang === 'en' ? 'User Roles & Permissions' : 'ইউজার রোল ও অনুমতি'}
              </button>
            )}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, designation..."
              className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-[#003B70]"
            />
          </div>
        </div>

        {isOutletAdminRole(user.role) && tab === 'employees' && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#003B70] hover:bg-[#00284d] text-white text-xs font-semibold rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'en' ? 'Add Employee' : 'নতুন কর্মচারী'}</span>
          </button>
        )}
      </EnterpriseCard>

      {tab === 'employees' ? (
        <EnterpriseCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-3 font-semibold">Outlet</th>
                  <th className="py-3 px-3 font-semibold">Role & Designation</th>
                  <th className="py-3 px-3 font-semibold">Contact</th>
                  <th className="py-3 px-3 font-semibold">Joined</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyStateCard
                        title="No Employees Found"
                        description={t(lang, 'emptyState')}
                        icon={<Users className="w-5 h-5" />}
                      />
                    </td>
                  </tr>
                ) : (
                  scopedEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{emp.fullName}</div>
                        <div className="font-mono-tabular text-[11px] font-semibold text-[#003B70]">
                          {emp.employeeCode}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{emp.outletId}</td>
                      <td className="py-3.5 px-3">
                        <div className="text-slate-900 font-medium">{ROLE_LABELS[emp.role][lang]}</div>
                        <div className="text-[11px] text-slate-500">{emp.designation}</div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-mono-tabular text-slate-700">{emp.phone}</div>
                        <div className="text-[11px] text-slate-500">{emp.email}</div>
                      </td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-600">{emp.joiningDate}</td>
                      <td className="py-3.5 px-3">
                        <StatusBadge label={emp.status.replace('_', ' ')} tone={getStatusTone(emp.status)} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {isOutletAdminRole(user.role) && (
                          <button
                            type="button"
                            onClick={() => openEdit(emp)}
                            className="px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700 font-semibold"
                          >
                            Edit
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
      ) : (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/60 flex items-center gap-2 text-xs text-slate-600">
            <Shield className="w-4 h-4 text-[#003B70] shrink-0" />
            <span>
              Assign Firebase authenticated users to roles and strict outlet scopes. Changes enforce Firestore Security Rules immediately.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-3 font-semibold">Role</th>
                  <th className="py-3 px-3 font-semibold">Assigned Outlet</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{u.displayName}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-3">
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        disabled={u.uid === user.uid || user.role !== 'super_admin'}
                        onChange={(e) =>
                          onUpdateUserAccess(u, {
                            role: e.target.value as UserRole,
                            outletId: u.outletId,
                            status: u.status,
                          })
                        }
                        className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white disabled:bg-slate-100"
                      >
                        {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r][lang]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-3">
                      <select
                        aria-label={`Outlet for ${u.email}`}
                        value={u.outletId}
                        disabled={user.role !== 'super_admin'}
                        onChange={(e) =>
                          onUpdateUserAccess(u, {
                            role: u.role,
                            outletId: e.target.value,
                            status: u.status,
                          })
                        }
                        className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white disabled:bg-slate-100"
                      >
                        <option value="ALL">ALL (Global)</option>
                        <option value="UNASSIGNED">UNASSIGNED</option>
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.outletCode} · {o.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        aria-label={`Status for ${u.email}`}
                        value={u.status}
                        disabled={u.uid === user.uid}
                        onChange={(e) =>
                          onUpdateUserAccess(u, {
                            role: u.role,
                            outletId: u.outletId,
                            status: e.target.value as UserProfile['status'],
                          })
                        }
                        className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white disabled:bg-slate-100"
                      >
                        <option value="active">active</option>
                        <option value="pending">pending</option>
                        <option value="suspended">suspended</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Employee · ${editing.employeeCode}` : 'Add Outlet Employee'}
        subtitle="Staff directory records map to validated outlet permissions."
      >
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label htmlFor="emp-code" className="block font-semibold text-slate-700 mb-1">
              Employee Code *
            </label>
            <input
              id="emp-code"
              type="text"
              required
              value={form.employeeCode}
              onChange={(e) => setForm({ ...form, employeeCode: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="emp-outlet" className="block font-semibold text-slate-700 mb-1">
              Outlet *
            </label>
            <select
              id="emp-outlet"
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
            <label htmlFor="emp-name" className="block font-semibold text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              id="emp-name"
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="emp-role" className="block font-semibold text-slate-700 mb-1">
              Role *
            </label>
            <select
              id="emp-role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as Employee['role'] })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="employee">Employee</option>
              <option value="outlet_manager">Outlet Manager</option>
              <option value="outlet_owner">Outlet Owner</option>
              <option value="sales_manager">Sales Manager</option>
              <option value="area_manager">Area Manager</option>
            </select>
          </div>
          <div>
            <label htmlFor="emp-desig" className="block font-semibold text-slate-700 mb-1">
              Designation *
            </label>
            <input
              id="emp-desig"
              type="text"
              required
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="emp-phone" className="block font-semibold text-slate-700 mb-1">
              Phone *
            </label>
            <input
              id="emp-phone"
              type="text"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="emp-email" className="block font-semibold text-slate-700 mb-1">
              Email *
            </label>
            <input
              id="emp-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="emp-status" className="block font-semibold text-slate-700 mb-1">
              Status
            </label>
            <select
              id="emp-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as Employee['status'] })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="active">Active</option>
              <option value="on_leave">On Leave</option>
              <option value="suspended">Suspended</option>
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
