import React, { useMemo, useState } from 'react';
import { Bell, ShieldCheck, Check, Clock } from 'lucide-react';
import type { AuditLogRecord, Language, NotificationRecord, UserProfile } from '../types';
import { isGlobalRole, isOutletAdminRole } from '../utils/domainRules';
import { EmptyStateCard, EnterpriseCard, StatusBadge } from './EnterprisePrimitives';

interface AuditNotificationsViewProps {
  lang: Language;
  user: UserProfile;
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  selectedOutletId: string;
  onMarkRead: (notifId: string) => Promise<void>;
}

export const AuditNotificationsView: React.FC<AuditNotificationsViewProps> = ({
  lang,
  user,
  notifications,
  auditLogs,
  selectedOutletId,
  onMarkRead,
}) => {
  const [tab, setTab] = useState<'notifications' | 'audit'>('notifications');

  const scopedNotifs = useMemo(() => {
    return notifications.filter((n) => {
      if (isGlobalRole(user.role)) {
        return (
          !selectedOutletId ||
          selectedOutletId === 'ALL' ||
          n.outletId === selectedOutletId ||
          n.outletId === 'ALL'
        );
      }
      return n.outletId === user.outletId || n.outletId === 'ALL';
    });
  }, [notifications, user, selectedOutletId]);

  const scopedLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (isGlobalRole(user.role)) {
        return (
          !selectedOutletId ||
          selectedOutletId === 'ALL' ||
          log.outletId === selectedOutletId ||
          log.outletId === 'ALL'
        );
      }
      return log.outletId === user.outletId;
    });
  }, [auditLogs, user, selectedOutletId]);

  const unreadCount = useMemo(() => scopedNotifs.filter((n) => !n.isRead).length, [scopedNotifs]);

  return (
    <div className="space-y-6">
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('notifications')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              tab === 'notifications'
                ? 'bg-white text-[#003B70] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Notifications' : 'বিজ্ঞপ্তি'}</span>
            {unreadCount > 0 && (
              <span className="font-mono-tabular px-1.5 py-0.5 text-[10px] rounded bg-[#E31E24] text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {(isOutletAdminRole(user.role) || isGlobalRole(user.role)) && (
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                tab === 'audit'
                  ? 'bg-white text-[#003B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Immutable Audit Logs' : 'অডিট লগ'}</span>
              <span className="font-mono-tabular px-1.5 py-0.5 text-[10px] rounded bg-slate-200 text-slate-700">
                {scopedLogs.length}
              </span>
            </button>
          )}
        </div>

        <div className="text-xs text-slate-500">
          {tab === 'notifications'
            ? `${unreadCount} unread operational alerts`
            : `${scopedLogs.length} append-only compliance records`}
        </div>
      </EnterpriseCard>

      {tab === 'notifications' ? (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                {lang === 'en' ? 'Operational Alert Center' : 'অপারেশনাল অ্যালার্ট সেন্টার'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Transfer notifications, KYC review escalations, and branch compliance notices
              </p>
            </div>
            <StatusBadge
              label={unreadCount > 0 ? `${unreadCount} Unread` : 'All Read'}
              tone={unreadCount > 0 ? 'red' : 'emerald'}
            />
          </div>

          {scopedNotifs.length === 0 ? (
            <EmptyStateCard
              icon={<Bell className="w-5 h-5" />}
              title="No Notifications in Scope"
              description="Operational alerts for transfers, KYC updates, and outlet events will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {scopedNotifs.map((n) => (
                <div
                  key={n.id}
                  className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                    n.isRead ? 'bg-white' : 'bg-blue-50/35'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                      <StatusBadge
                        label={n.category}
                        tone={n.category === 'transfer' ? 'royal' : n.category === 'security' ? 'red' : 'navy'}
                      />
                      <span className="text-[11px] font-mono-tabular text-slate-500">
                        {n.outletId}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                    {n.createdAt && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-slate-400">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  {!n.isRead ? (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#003B70] hover:bg-[#00284D] text-white rounded-lg transition-colors shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Read</span>
                    </button>
                  ) : (
                    <StatusBadge label="Read" tone="slate" />
                  )}
                </div>
              ))}
            </div>
          )}
        </EnterpriseCard>
      ) : (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Immutable Security & Operational Audit Trail
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every create, transfer, delivery, status change, and role assignment is permanently recorded
              </p>
            </div>
            <StatusBadge label="Tamper-Proof" tone="emerald" />
          </div>

          {scopedLogs.length === 0 ? (
            <EmptyStateCard
              icon={<ShieldCheck className="w-5 h-5" />}
              title="No Audit Events Logged Yet"
              description="Authenticated actions across outlets and inventory will stream here automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-5 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Actor & Role</th>
                    <th className="py-3 px-4 font-semibold">Outlet</th>
                    <th className="py-3 px-4 font-semibold">Action</th>
                    <th className="py-3 px-5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono-tabular text-[11px] text-slate-500 whitespace-nowrap">
                        {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{log.actorName}</div>
                        <div className="text-[11px] text-slate-500 capitalize">
                          {log.actorRole.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-700">{log.outletId}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded bg-[#003B70]/8 text-[#003B70]">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-slate-700">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </EnterpriseCard>
      )}
    </div>
  );
};
