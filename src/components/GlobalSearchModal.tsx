import React, { useEffect, useMemo, useState } from 'react';
import { Search, X, ArrowRight } from 'lucide-react';
import type { Language, NavTab, UserProfile, WorkspaceData } from '../types';
import { filterByOutletScope, formatBDT } from '../utils/domainRules';
import { t } from '../i18n/translations';
import { EmptyStateCard, StatusBadge, type BadgeTone } from './EnterprisePrimitives';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  user: UserProfile;
  data: WorkspaceData;
  onNavigate: (tab: NavTab) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  lang,
  user,
  data,
  onNavigate,
}) => {
  const [queryText, setQueryText] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return [];

    const items: {
      category: string;
      tone: BadgeTone;
      title: string;
      subtitle: string;
      tab: NavTab;
    }[] = [];

    const outlets =
      user.role === 'super_admin' || user.role === 'area_manager' || user.role === 'sales_manager'
        ? data.outlets
        : data.outlets.filter((o) => o.id === user.outletId);

    outlets.forEach((o) => {
      if (`${o.outletCode} ${o.name} ${o.district} ${o.upazila}`.toLowerCase().includes(q)) {
        items.push({
          category: 'Outlet',
          tone: 'navy',
          title: `${o.outletCode} — ${o.name}`,
          subtitle: `${o.district}, ${o.upazila} · ${o.status}`,
          tab: 'outlets',
        });
      }
    });

    filterByOutletScope(user, data.atmCards).forEach((c) => {
      if (
        `${c.cardRef} ${c.maskedCardRef} ${c.customerRef || ''} ${c.customerName || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        items.push({
          category: 'ATM Card',
          tone: 'royal',
          title: `${c.cardRef} (${c.maskedCardRef})`,
          subtitle: `Outlet: ${c.currentOutletId} · Status: ${c.status.replace(/_/g, ' ')}`,
          tab: 'atm_cards',
        });
      }
    });

    filterByOutletScope(user, data.kycRecords).forEach((k) => {
      if (`${k.kycRef} ${k.customerRef} ${k.customerName}`.toLowerCase().includes(q)) {
        items.push({
          category: 'KYC',
          tone: 'emerald',
          title: `${k.kycRef} — ${k.customerName}`,
          subtitle: `${k.customerRef} · ${k.documentType} · ${k.verificationStatus}`,
          tab: 'kyc_customers',
        });
      }
    });

    filterByOutletScope(user, data.remittances).forEach((r) => {
      if (`${r.remittanceRef} ${r.beneficiaryName} ${r.senderName}`.toLowerCase().includes(q)) {
        items.push({
          category: 'Remittance',
          tone: 'amber',
          title: `${r.remittanceRef} — ${r.beneficiaryName}`,
          subtitle: `${formatBDT(r.amountBDT)} · ${r.exchangeChannel} · ${r.status}`,
          tab: 'remittances',
        });
      }
    });

    filterByOutletScope(user, data.employees).forEach((e) => {
      if (`${e.employeeCode} ${e.fullName} ${e.designation}`.toLowerCase().includes(q)) {
        items.push({
          category: 'Employee',
          tone: 'slate',
          title: `${e.employeeCode} — ${e.fullName}`,
          subtitle: `${e.designation} · ${e.outletId}`,
          tab: 'employees',
        });
      }
    });

    return items.slice(0, 20);
  }, [queryText, user, data]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-slate-950/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Search"
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-5 h-5 text-[#003B70] shrink-0" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t(lang, 'globalSearchPlaceholder')}
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex px-2 py-0.5 text-[10px] font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded">
            ESC
          </kbd>
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
          {!queryText.trim() ? (
            <EmptyStateCard
              icon={<Search className="w-5 h-5" />}
              title="Search Across Authorized Records"
              description="Type a card reference, customer ID, outlet code, KYC ID, remittance number, or employee name."
            />
          ) : results.length === 0 ? (
            <EmptyStateCard
              icon={<Search className="w-5 h-5" />}
              title="No Matching Records Found"
              description="No outlets, ATM cards, KYC profiles, remittances, or employees matched within your authorized scope."
            />
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.tab}-${idx}`}
                type="button"
                onClick={() => {
                  onNavigate(item.tab);
                  onClose();
                }}
                className="w-full px-5 py-3.5 text-left hover:bg-slate-50 flex items-center justify-between gap-4 transition-colors group"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{item.title}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{item.subtitle}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge label={item.category} tone={item.tone} />
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#003B70] transition-colors" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
