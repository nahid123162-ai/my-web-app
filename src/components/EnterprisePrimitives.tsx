import React, { useState } from 'react';
import { X, Inbox } from 'lucide-react';
import type { MonthlyPerformancePoint, OutletPerformanceMetric } from '../utils/analytics';
import { formatBDT } from '../utils/domainRules';

export type BadgeTone = 'navy' | 'emerald' | 'amber' | 'red' | 'slate' | 'royal';

const BADGE_STYLES: Record<BadgeTone, string> = {
  navy: 'bg-[#003B70]/10 text-[#003B70] ring-1 ring-inset ring-[#003B70]/15',
  royal: 'bg-blue-50 text-[#0A58CA] ring-1 ring-inset ring-blue-600/15',
  emerald: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20',
  red: 'bg-red-50 text-[#E31E24] ring-1 ring-inset ring-[#E31E24]/20',
  slate: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-300/60',
};

export const StatusBadge: React.FC<{
  label: string;
  tone?: BadgeTone;
  className?: string;
}> = ({ label, tone = 'slate', className = '' }) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold capitalize whitespace-nowrap ${BADGE_STYLES[tone]} ${className}`}
  >
    {label}
  </span>
);

export function getStatusTone(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (['active', 'verified', 'disbursed', 'delivered', 'confirmed', 'approved', 'present'].includes(s)) {
    return 'emerald';
  }
  if (['pending', 'under_review', 'pending_transfer', 'pending_confirmation', 'late', 'on_leave', 'assigned'].includes(s)) {
    return 'amber';
  }
  if (['ready_for_delivery', 'in_stock', 'checked_out'].includes(s)) {
    return 'royal';
  }
  if (['suspended', 'rejected', 'flagged', 'damaged', 'lost', 'cancelled', 'returned'].includes(s)) {
    return 'red';
  }
  return 'slate';
}

export const EnterpriseCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div
    className={`bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${className}`}
  >
    {children}
  </div>
);

export const EmptyStateCard: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ title, description, action, icon }) => (
  <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
    <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#003B70] flex items-center justify-center mb-3">
      {icon || <Inbox className="w-5 h-5" />}
    </div>
    <h3 className="font-display text-sm font-semibold text-slate-900">{title}</h3>
    <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ModalDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'max-w-xl', children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-white border border-slate-200 rounded-2xl w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto shadow-2xl`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};

export const WorkspaceSkeleton: React.FC = () => (
  <div className="space-y-6" aria-label="Loading workspace">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="h-3 w-24 rounded skeleton-shimmer" />
          <div className="h-7 w-20 rounded skeleton-shimmer" />
          <div className="h-2.5 w-32 rounded skeleton-shimmer" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="h-4 w-48 rounded skeleton-shimmer" />
        <div className="h-48 w-full rounded-lg skeleton-shimmer" />
      </div>
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="h-4 w-40 rounded skeleton-shimmer" />
        <div className="h-48 w-full rounded-lg skeleton-shimmer" />
      </div>
    </div>
  </div>
);

/**
 * Interactive SVG Outlet Financial & Operational Bar Comparison Chart
 */
export const OutletPerformanceChart: React.FC<{
  metrics: OutletPerformanceMetric[];
  mode?: 'remittance' | 'cards' | 'kyc';
}> = ({ metrics, mode: initialMode = 'remittance' }) => {
  const [metricMode, setMetricMode] = useState<'remittance' | 'cards' | 'kyc'>(initialMode);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (metrics.length === 0) {
    return (
      <EmptyStateCard
        title="No Outlet Analytics Available"
        description="Register active outlets and transactions to visualize comparative performance."
      />
    );
  }

  const values = metrics.map((m) =>
    metricMode === 'remittance'
      ? m.remittanceVolumeBDT
      : metricMode === 'cards'
      ? m.cardsHeld
      : m.kycVerified
  );
  const maxVal = Math.max(1, ...values);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            { key: 'remittance', label: 'Remittance (BDT)' },
            { key: 'cards', label: 'ATM Cards Held' },
            { key: 'kyc', label: 'Verified KYC' },
          ] as const).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMetricMode(opt.key)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                metricMode === opt.key
                  ? 'bg-white text-[#003B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500 font-medium">
          {metrics.length} {metrics.length === 1 ? 'outlet' : 'outlets'} in scope
        </span>
      </div>

      <div className="space-y-3 pt-1">
        {metrics.map((m) => {
          const val =
            metricMode === 'remittance'
              ? m.remittanceVolumeBDT
              : metricMode === 'cards'
              ? m.cardsHeld
              : m.kycVerified;
          const pct = Math.max(val > 0 ? 6 : 0, Math.round((val / maxVal) * 100));
          const isHovered = hoveredId === m.outletId;

          return (
            <div
              key={m.outletId}
              onMouseEnter={() => setHoveredId(m.outletId)}
              onMouseLeave={() => setHoveredId(null)}
              className="group space-y-1.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#003B70] bg-[#003B70]/8 px-1.5 py-0.5 rounded shrink-0">
                    {m.outletCode}
                  </span>
                  <span className="font-medium text-slate-800 truncate">{m.outletName}</span>
                  <span className="text-[11px] text-slate-400 hidden sm:inline truncate">
                    {m.district}
                  </span>
                </div>
                <div className="font-mono-tabular font-bold text-slate-900 shrink-0">
                  {metricMode === 'remittance'
                    ? formatBDT(m.remittanceVolumeBDT)
                    : metricMode === 'cards'
                    ? `${m.cardsHeld} (${m.cardsDelivered} del.)`
                    : `${m.kycVerified} / ${m.kycTotal}`}
                </div>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    metricMode === 'remittance'
                      ? isHovered
                        ? 'bg-[#0A58CA]'
                        : 'bg-[#003B70]'
                      : metricMode === 'cards'
                      ? isHovered
                        ? 'bg-[#E31E24]'
                        : 'bg-[#003B70]'
                      : 'bg-emerald-600'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Interactive SVG Monthly Performance Area/Bar Trend Chart
 */
export const MonthlyPerformanceChart: React.FC<{
  points: MonthlyPerformancePoint[];
}> = ({ points }) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, points.length - 1));
  const maxRem = Math.max(1000, ...points.map((p) => p.remittanceBDT));
  const activePoint = points[selectedIdx] || points[points.length - 1];

  const chartHeight = 148;
  const chartWidth = 520;
  const paddingX = 28;
  const barWidth = 38;
  const stepX =
    points.length > 1 ? (chartWidth - paddingX * 2 - barWidth) / (points.length - 1) : 0;

  return (
    <div className="space-y-4">
      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs">
          <div>
            <span className="text-slate-500">Selected Period: </span>
            <strong className="font-semibold text-[#003B70]">{activePoint.label}</strong>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono-tabular">
            <span>
              Remittance: <strong className="text-slate-900">{formatBDT(activePoint.remittanceBDT)}</strong>
            </span>
            <span>
              KYC: <strong className="text-[#0A58CA]">{activePoint.kycCount}</strong>
            </span>
            <span>
              Cards: <strong className="text-[#E31E24]">{activePoint.cardsHandled}</strong>
            </span>
          </div>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight + 30}`}
          className="w-full min-w-[320px] h-44 select-none"
          role="img"
          aria-label="Monthly operational performance chart"
        >
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = chartHeight - ratio * (chartHeight - 16);
            return (
              <line
                key={ratio}
                x1={12}
                y1={y}
                x2={chartWidth - 12}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
            );
          })}

          {points.map((pt, idx) => {
            const x = points.length === 1 ? chartWidth / 2 - barWidth / 2 : paddingX + idx * stepX;
            const barH = pt.remittanceBDT > 0 ? Math.max(10, (pt.remittanceBDT / maxRem) * (chartHeight - 22)) : 4;
            const y = chartHeight - barH;
            const isSelected = idx === selectedIdx;

            return (
              <g
                key={pt.key}
                className="cursor-pointer"
                onClick={() => setSelectedIdx(idx)}
                onMouseEnter={() => setSelectedIdx(idx)}
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={6}
                  fill={isSelected ? '#003B70' : '#CBD5E1'}
                />
                {isSelected && (
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={3}
                    rx={1.5}
                    fill="#E31E24"
                  />
                )}
                <text
                  x={x + barWidth / 2}
                  y={chartHeight + 18}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-medium"
                >
                  {pt.label.split(' ')[0]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/**
 * Interactive SVG ATM Card Lifecycle Distribution Donut Chart
 */
export const AtmLifecycleDonutChart: React.FC<{
  available: number;
  pendingDelivery: number;
  delivered: number;
  inTransit: number;
  issuesOrReturned: number;
}> = ({ available, pendingDelivery, delivered, inTransit, issuesOrReturned }) => {
  const segments = [
    { label: 'Available Stock', value: available, color: '#0A58CA' },
    { label: 'Pending Delivery', value: pendingDelivery, color: '#D97706' },
    { label: 'Delivered', value: delivered, color: '#059669' },
    { label: 'In Transit', value: inTransit, color: '#003B70' },
    { label: 'Returned / Issue', value: issuesOrReturned, color: '#E31E24' },
  ];

  const total = segments.reduce((s, item) => s + item.value, 0);
  const radius = 46;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" role="img" aria-label="ATM Card Inventory distribution">
          <circle cx="60" cy="60" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="14" />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.value <= 0) return null;
              const dashLength = (seg.value / total) * circumference;
              const dashArray = `${dashLength} ${circumference - dashLength}`;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += dashLength;
              return (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-tabular text-2xl font-bold text-slate-900 leading-none">{total}</span>
          <span className="text-[10px] font-medium text-slate-500 mt-1">Total Cards</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="text-slate-700 truncate">{seg.label}</span>
              </div>
              <div className="font-mono-tabular text-slate-900 font-semibold shrink-0">
                {seg.value} <span className="text-slate-400 font-normal">({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
