import React, { useMemo, useState } from 'react';
import { Camera, MapPin, Clock, Check, X, LogOut } from 'lucide-react';
import type { AttendanceRecord, Language, LeaveRequest, Outlet, UserProfile } from '../types';
import { canApproveLeaveOrKyc, filterByOutletScope } from '../utils/domainRules';
import { t } from '../i18n/translations';
import { EmptyStateCard, EnterpriseCard, StatusBadge, getStatusTone } from './EnterprisePrimitives';

interface AttendanceLeaveViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  selectedOutletId: string;
  onCheckIn: (payload: {
    outletId: string;
    employeeId: string;
    employeeName: string;
    status: 'present' | 'late';
    gpsConsent: boolean;
    latitude?: number;
    longitude?: number;
    remarks?: string;
    selfieFile?: File | null;
  }) => Promise<void>;
  onCheckOut: (record: AttendanceRecord) => Promise<void>;
  onSubmitLeave: (req: Omit<LeaveRequest, 'id' | 'userId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onReviewLeave: (leave: LeaveRequest, status: 'approved' | 'rejected', remarks: string) => Promise<void>;
}

export const AttendanceLeaveView: React.FC<AttendanceLeaveViewProps> = ({
  lang,
  user,
  outlets,
  attendance,
  leaveRequests,
  selectedOutletId,
  onCheckIn,
  onCheckOut,
  onSubmitLeave,
  onReviewLeave,
}) => {
  const [tab, setTab] = useState<'attendance' | 'leave'>('attendance');
  const [gpsConsent, setGpsConsent] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [attRemarks, setAttRemarks] = useState('');
  const [attOutlet, setAttOutlet] = useState(
    user.outletId !== 'ALL' && user.outletId !== 'UNASSIGNED' ? user.outletId : outlets[0]?.id || ''
  );
  const [submitting, setSubmitting] = useState(false);

  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'casual' as LeaveRequest['leaveType'],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const scopedAttendance = useMemo(
    () => filterByOutletScope(user, attendance, selectedOutletId),
    [user, attendance, selectedOutletId]
  );

  const scopedLeaves = useMemo(
    () => filterByOutletScope(user, leaveRequests, selectedOutletId),
    [user, leaveRequests, selectedOutletId]
  );

  const handleToggleGps = (checked: boolean) => {
    setGpsConsent(checked);
    if (!checked) {
      setCoords(null);
      setGpsStatus('');
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation unavailable in this browser.');
      return;
    }
    setGpsStatus('Requesting location consent...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGpsStatus(`Captured (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      () => {
        setGpsStatus('Location permission declined; check-in continues without GPS.');
      },
      { timeout: 6000 }
    );
  };

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetOutlet = attOutlet || outlets[0]?.id;
    if (!targetOutlet) return;
    setSubmitting(true);
    try {
      const hour = new Date().getHours();
      await onCheckIn({
        outletId: targetOutlet,
        employeeId: user.uid,
        employeeName: user.displayName,
        status: hour >= 10 ? 'late' : 'present',
        gpsConsent,
        latitude: coords?.lat,
        longitude: coords?.lng,
        remarks: attRemarks.trim(),
        selfieFile,
      });
      setAttRemarks('');
      setSelfieFile(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetOutlet = attOutlet || outlets[0]?.id;
    if (!targetOutlet || leaveForm.reason.trim().length < 3) {
      setLeaveError('Select outlet and provide a clear reason (at least 3 characters).');
      return;
    }
    const start = new Date(leaveForm.startDate);
    const end = new Date(leaveForm.endDate);
    const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);

    setLeaveError(null);
    setSubmitting(true);
    try {
      await onSubmitLeave({
        outletId: targetOutlet,
        employeeId: user.uid,
        employeeName: user.displayName,
        leaveType: leaveForm.leaveType,
        startDate: leaveForm.startDate,
        endDate: leaveForm.endDate,
        daysCount: diffDays,
        reason: leaveForm.reason.trim(),
      });
      setLeaveForm((prev) => ({ ...prev, reason: '' }));
    } catch (err) {
      setLeaveError(err instanceof Error ? err.message : 'Failed to submit leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('attendance')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'attendance' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'en' ? 'Daily Attendance' : 'দৈনিক হাজিরা'}
          </button>
          <button
            type="button"
            onClick={() => setTab('leave')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'leave' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'en' ? 'Leave Management' : 'ছুটি ব্যবস্থাপনা'}
          </button>
        </div>
        <div className="text-xs text-slate-500 font-mono-tabular">
          {scopedAttendance.length} attendance · {scopedLeaves.length} leave records
        </div>
      </EnterpriseCard>

      {tab === 'attendance' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <EnterpriseCard className="lg:col-span-4 p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#003B70]" />
              <span>{lang === 'en' ? 'Shift Check-In' : 'উপস্থিতি চেক-ইন'}</span>
            </h2>
            <form onSubmit={handleCheckInSubmit} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="att-outlet" className="block font-semibold text-slate-700 mb-1">
                  Outlet
                </label>
                <select
                  id="att-outlet"
                  disabled={user.role !== 'super_admin'}
                  value={attOutlet}
                  onChange={(e) => setAttOutlet(e.target.value)}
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
                <label htmlFor="att-selfie" className="block font-semibold text-slate-700 mb-1">
                  Attendance Selfie (Optional Camera/Image)
                </label>
                <label className="flex items-center gap-2 px-3 py-2.5 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Camera className="w-4 h-4 text-[#003B70] shrink-0" />
                  <span className="text-slate-600 truncate">
                    {selfieFile ? selfieFile.name : 'Capture or upload selfie photo'}
                  </span>
                  <input
                    id="att-selfie"
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gpsConsent}
                    onChange={(e) => handleToggleGps(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <MapPin className="w-3.5 h-3.5 text-[#E31E24] shrink-0" />
                  <span>Consent to capture outlet GPS coordinates</span>
                </label>
                {gpsStatus && <div className="text-[11px] text-slate-600 pl-5">{gpsStatus}</div>}
              </div>

              <div>
                <label htmlFor="att-remarks" className="block font-semibold text-slate-700 mb-1">
                  Remarks
                </label>
                <input
                  id="att-remarks"
                  type="text"
                  value={attRemarks}
                  onChange={(e) => setAttRemarks(e.target.value)}
                  placeholder="Morning counter opening..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !attOutlet}
                className="w-full py-2.5 bg-[#003B70] hover:bg-[#00284d] text-white font-semibold rounded-lg disabled:opacity-60 min-h-[40px]"
              >
                {submitting ? 'Recording...' : lang === 'en' ? 'Check In Now' : 'চেক-ইন করুন'}
              </button>
            </form>
          </EnterpriseCard>

          <EnterpriseCard className="lg:col-span-8 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-sm font-bold text-slate-900">
                {lang === 'en' ? 'Attendance Register' : 'হাজিরা রেজিস্টার'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Employee</th>
                    <th className="py-3 px-3 font-semibold">Outlet & Date</th>
                    <th className="py-3 px-3 font-semibold">In / Out</th>
                    <th className="py-3 px-3 font-semibold">GPS / Selfie</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <EmptyStateCard title="No Attendance Logs" description={t(lang, 'emptyState')} />
                      </td>
                    </tr>
                  ) : (
                    scopedAttendance.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{rec.employeeName}</td>
                        <td className="py-3.5 px-3 font-mono-tabular text-slate-700">
                          <div>{rec.outletId}</div>
                          <div className="text-[11px] text-slate-500">{rec.dateKey}</div>
                        </td>
                        <td className="py-3.5 px-3 font-mono-tabular text-slate-700">
                          <div>In: {rec.checkInTime}</div>
                          <div className="text-[11px] text-slate-500">Out: {rec.checkOutTime || '—'}</div>
                        </td>
                        <td className="py-3.5 px-3 text-[11px] text-slate-600">
                          {rec.gpsConsent && rec.latitude
                            ? `GPS: ${rec.latitude}, ${rec.longitude}`
                            : 'GPS: Not shared'}
                          {rec.selfieUrl && (
                            <div>
                              <a
                                href={rec.selfieUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#003B70] font-medium underline"
                              >
                                View Selfie
                              </a>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <StatusBadge
                            label={rec.status.replace('_', ' ')}
                            tone={getStatusTone(rec.status)}
                          />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {rec.status !== 'checked_out' && (
                            <button
                              type="button"
                              onClick={() => onCheckOut(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-100 font-semibold text-slate-700"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Check Out</span>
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
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <EnterpriseCard className="lg:col-span-4 p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900">
              {lang === 'en' ? 'Apply for Leave' : 'ছুটির আবেদন করুন'}
            </h2>
            {leaveError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">
                {leaveError}
              </div>
            )}
            <form onSubmit={handleLeaveSubmit} className="space-y-3 text-xs">
              <div>
                <label htmlFor="leave-type" className="block font-semibold text-slate-700 mb-1">
                  Leave Type
                </label>
                <select
                  id="leave-type"
                  value={leaveForm.leaveType}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as LeaveRequest['leaveType'] })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="casual">Casual Leave</option>
                  <option value="sick">Sick Leave</option>
                  <option value="annual">Annual Leave</option>
                  <option value="emergency">Emergency Leave</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="leave-start" className="block font-semibold text-slate-700 mb-1">
                    From
                  </label>
                  <input
                    id="leave-start"
                    type="date"
                    required
                    value={leaveForm.startDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="leave-end" className="block font-semibold text-slate-700 mb-1">
                    To
                  </label>
                  <input
                    id="leave-end"
                    type="date"
                    required
                    value={leaveForm.endDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="leave-reason" className="block font-semibold text-slate-700 mb-1">
                  Reason *
                </label>
                <textarea
                  id="leave-reason"
                  rows={3}
                  required
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-[#003B70] hover:bg-[#00284d] text-white font-semibold rounded-lg min-h-[40px]"
              >
                {submitting ? 'Submitting...' : 'Submit Leave Request'}
              </button>
            </form>
          </EnterpriseCard>

          <EnterpriseCard className="lg:col-span-8 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-sm font-bold text-slate-900">
                {lang === 'en' ? 'Leave Requests & Approvals' : 'ছুটির আবেদন ও অনুমোদন'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Employee</th>
                    <th className="py-3 px-3 font-semibold">Type & Dates</th>
                    <th className="py-3 px-3 font-semibold">Reason</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedLeaves.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyStateCard title="No Leave Requests" description={t(lang, 'emptyState')} />
                      </td>
                    </tr>
                  ) : (
                    scopedLeaves.map((lv) => (
                      <tr key={lv.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{lv.employeeName}</div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">{lv.outletId}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="capitalize font-medium text-slate-800">
                            {lv.leaveType} ({lv.daysCount}d)
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">
                            {lv.startDate} → {lv.endDate}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-slate-700 max-w-[220px]">{lv.reason}</td>
                        <td className="py-3.5 px-3">
                          <StatusBadge label={lv.status} tone={getStatusTone(lv.status)} />
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {canApproveLeaveOrKyc(user.role) && lv.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onReviewLeave(lv, 'approved', 'Approved by authority')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-md font-semibold"
                              >
                                <Check className="w-3 h-3" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onReviewLeave(lv, 'rejected', 'Staffing constraint')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 text-[#E31E24] hover:bg-red-100 rounded-md font-semibold"
                              >
                                <X className="w-3 h-3" />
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
        </div>
      )}
    </div>
  );
};
