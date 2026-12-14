import type {
  AtmCard,
  AtmCardMovement,
  AtmCardTransfer,
  AuditLogRecord,
  Employee,
  KycRecord,
  LeaveRequest,
  Outlet,
  RemittanceRecord,
  UserProfile,
  WorkspaceData,
} from '../types';
import { computeAtmInventoryBreakdown, filterByOutletScope, isGlobalRole } from './domainRules';

export interface OutletPerformanceMetric {
  outletId: string;
  outletCode: string;
  outletName: string;
  district: string;
  upazila: string;
  status: Outlet['status'];
  remittanceVolumeBDT: number;
  remittanceCount: number;
  kycTotal: number;
  kycVerified: number;
  kycPending: number;
  kycConversionPct: number;
  cardsHeld: number;
  cardsDelivered: number;
  cardsAvailable: number;
  cardsPendingDelivery: number;
  activeStaff: number;
}

export interface MonthlyPerformancePoint {
  key: string; // YYYY-MM
  label: string; // e.g., Dec 2026
  remittanceBDT: number;
  kycCount: number;
  cardsHandled: number;
}

export interface ActivityFeedItem {
  id: string;
  title: string;
  description: string;
  outletId: string;
  actor: string;
  category: 'transfer' | 'delivery' | 'kyc' | 'remittance' | 'audit';
  timestamp: string;
}

export interface PendingTaskItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  priority: 'high' | 'medium';
  targetTab: 'atm_cards' | 'kyc_customers' | 'attendance_leave' | 'remittances';
}

export function computeOutletPerformanceMetrics(
  outlets: Outlet[],
  employees: Employee[],
  kycRecords: KycRecord[],
  remittances: RemittanceRecord[],
  atmCards: AtmCard[]
): OutletPerformanceMetric[] {
  return outlets.map((outlet) => {
    const oRem = remittances.filter((r) => r.outletId === outlet.id && r.status !== 'flagged');
    const remittanceVolumeBDT = oRem.reduce((sum, r) => sum + (Number(r.amountBDT) || 0), 0);
    const oKyc = kycRecords.filter((k) => k.outletId === outlet.id);
    const kycVerified = oKyc.filter((k) => k.verificationStatus === 'verified').length;
    const kycPending = oKyc.filter(
      (k) => k.verificationStatus === 'pending' || k.verificationStatus === 'under_review'
    ).length;
    const kycConversionPct = oKyc.length > 0 ? Math.round((kycVerified / oKyc.length) * 100) : 0;

    const oCards = atmCards.filter((c) => c.currentOutletId === outlet.id);
    const cardStats = computeAtmInventoryBreakdown(oCards);
    const activeStaff = employees.filter((e) => e.outletId === outlet.id && e.status === 'active').length;

    return {
      outletId: outlet.id,
      outletCode: outlet.outletCode,
      outletName: outlet.name,
      district: outlet.district,
      upazila: outlet.upazila,
      status: outlet.status,
      remittanceVolumeBDT,
      remittanceCount: oRem.length,
      kycTotal: oKyc.length,
      kycVerified,
      kycPending,
      kycConversionPct,
      cardsHeld: oCards.length,
      cardsDelivered: cardStats.delivered,
      cardsAvailable: cardStats.inStock,
      cardsPendingDelivery: cardStats.assigned + cardStats.readyForDelivery,
      activeStaff,
    };
  });
}

function getMonthKey(isoOrDate?: string): string {
  if (!isoOrDate) return new Date().toISOString().slice(0, 7);
  if (/^\d{4}-\d{2}/.test(isoOrDate)) return isoOrDate.slice(0, 7);
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 7);
  return parsed.toISOString().slice(0, 7);
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Builds monthly performance points strictly from real database records.
 * Includes trailing 6 months anchored to the latest observed record or current month
 * so dashboards remain legible even when only 1-2 months currently have activity.
 */
export function computeMonthlyPerformance(params: {
  remittances: RemittanceRecord[];
  kycRecords: KycRecord[];
  atmCards: AtmCard[];
  monthsBack?: number;
}): MonthlyPerformancePoint[] {
  const { remittances, kycRecords, atmCards, monthsBack = 6 } = params;
  const map = new Map<string, { remittanceBDT: number; kycCount: number; cardsHandled: number }>();

  const ensureBucket = (key: string) => {
    let bucket = map.get(key);
    if (!bucket) {
      bucket = { remittanceBDT: 0, kycCount: 0, cardsHandled: 0 };
      map.set(key, bucket);
    }
    return bucket;
  };

  for (const r of remittances) {
    if (r.status === 'flagged') continue;
    const key = getMonthKey(r.createdAt);
    ensureBucket(key).remittanceBDT += Number(r.amountBDT) || 0;
  }

  for (const k of kycRecords) {
    const key = getMonthKey(k.createdAt);
    ensureBucket(key).kycCount += 1;
  }

  for (const c of atmCards) {
    const key = getMonthKey(c.receivedDate || c.createdAt);
    ensureBucket(key).cardsHandled += 1;
  }

  const now = new Date();
  const anchorKeys: string[] = [];
  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    anchorKeys.push(d.toISOString().slice(0, 7));
  }

  const allKeys = Array.from(new Set([...anchorKeys, ...map.keys()])).sort();
  const recentKeys = allKeys.slice(-monthsBack);

  return recentKeys.map((key) => {
    const data = map.get(key) || { remittanceBDT: 0, kycCount: 0, cardsHandled: 0 };
    return {
      key,
      label: formatMonthLabel(key),
      remittanceBDT: data.remittanceBDT,
      kycCount: data.kycCount,
      cardsHandled: data.cardsHandled,
    };
  });
}

export function buildRecentActivitiesFeed(params: {
  user: UserProfile;
  auditLogs: AuditLogRecord[];
  cardMovements: AtmCardMovement[];
  selectedOutletId?: string;
  limit?: number;
}): ActivityFeedItem[] {
  const { user, auditLogs, cardMovements, selectedOutletId, limit = 8 } = params;

  const scopedLogs = auditLogs.filter((log) => {
    if (isGlobalRole(user.role)) {
      return !selectedOutletId || selectedOutletId === 'ALL' || log.outletId === selectedOutletId || log.outletId === 'ALL';
    }
    return log.outletId === user.outletId;
  });

  const scopedMoves = filterByOutletScope(user, cardMovements, selectedOutletId);

  const items: ActivityFeedItem[] = [];

  for (const log of scopedLogs) {
    const lowerAction = log.action.toLowerCase();
    const category: ActivityFeedItem['category'] = lowerAction.includes('transfer')
      ? 'transfer'
      : lowerAction.includes('deliver')
      ? 'delivery'
      : lowerAction.includes('kyc')
      ? 'kyc'
      : lowerAction.includes('remit')
      ? 'remittance'
      : 'audit';

    items.push({
      id: `log-${log.id}`,
      title: log.action.replace(/_/g, ' '),
      description: log.details,
      outletId: log.outletId,
      actor: log.actorName,
      category,
      timestamp: log.createdAt || '',
    });
  }

  for (const mov of scopedMoves) {
    items.push({
      id: `mov-${mov.id}`,
      title: `${mov.cardRef} · ${mov.action.replace(/_/g, ' ')}`,
      description: mov.remarks || `Outlet ${mov.outletId}`,
      outletId: mov.outletId,
      actor: mov.actorName,
      category: mov.action.includes('DELIVER') ? 'delivery' : 'transfer',
      timestamp: mov.createdAt || '',
    });
  }

  return items
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, limit);
}

export function buildPendingTasksQueue(params: {
  user: UserProfile;
  transfers: AtmCardTransfer[];
  kycRecords: KycRecord[];
  leaveRequests: LeaveRequest[];
  remittances: RemittanceRecord[];
  selectedOutletId?: string;
}): PendingTaskItem[] {
  const { user, transfers, kycRecords, leaveRequests, remittances, selectedOutletId } = params;
  const tasks: PendingTaskItem[] = [];

  const pendingTransfers = transfers.filter((tr) => {
    if (tr.status !== 'pending_confirmation') return false;
    if (isGlobalRole(user.role)) {
      return !selectedOutletId || selectedOutletId === 'ALL' || tr.toOutletId === selectedOutletId || tr.fromOutletId === selectedOutletId;
    }
    return tr.toOutletId === user.outletId;
  });

  for (const tr of pendingTransfers) {
    tasks.push({
      id: `trf-${tr.id}`,
      title: `Confirm Card Transfer · ${tr.cardRef}`,
      subtitle: `${tr.fromOutletId} → ${tr.toOutletId} · Dispatched by ${tr.senderName}`,
      badge: 'Transfer',
      priority: 'high',
      targetTab: 'atm_cards',
    });
  }

  const pendingKyc = filterByOutletScope(user, kycRecords, selectedOutletId).filter(
    (k) => k.verificationStatus === 'pending' || k.verificationStatus === 'under_review'
  );
  for (const k of pendingKyc) {
    tasks.push({
      id: `kyc-${k.id}`,
      title: `Review KYC · ${k.customerName}`,
      subtitle: `${k.kycRef} · ${k.documentType} · ${k.outletId}`,
      badge: 'KYC',
      priority: k.riskLevel === 'high' ? 'high' : 'medium',
      targetTab: 'kyc_customers',
    });
  }

  const pendingLeaves = filterByOutletScope(user, leaveRequests, selectedOutletId).filter(
    (l) => l.status === 'pending'
  );
  for (const lv of pendingLeaves) {
    tasks.push({
      id: `lev-${lv.id}`,
      title: `Leave Approval · ${lv.employeeName}`,
      subtitle: `${lv.leaveType} (${lv.daysCount}d) · ${lv.startDate} · ${lv.outletId}`,
      badge: 'Leave',
      priority: 'medium',
      targetTab: 'attendance_leave',
    });
  }

  const pendingRem = filterByOutletScope(user, remittances, selectedOutletId).filter(
    (r) => r.status === 'pending'
  );
  for (const r of pendingRem) {
    tasks.push({
      id: `rem-${r.id}`,
      title: `Disburse Remittance · ${r.remittanceRef}`,
      subtitle: `${r.beneficiaryName} · ${r.exchangeChannel} · ${r.outletId}`,
      badge: 'Remittance',
      priority: 'medium',
      targetTab: 'remittances',
    });
  }

  return tasks;
}

export function computeCardInventorySummaryExtended(cards: AtmCard[], transfers: AtmCardTransfer[]) {
  const base = computeAtmInventoryBreakdown(cards);
  const confirmedTransfers = transfers.filter((tr) => tr.status === 'confirmed').length;
  return {
    ...base,
    available: base.inStock,
    pendingDelivery: base.assigned + base.readyForDelivery,
    transferredTotal: base.pendingTransfer + confirmedTransfers,
  };
}

export function getGlobalScopedOutlets(user: UserProfile, data: WorkspaceData, selectedOutletId?: string): Outlet[] {
  const base = isGlobalRole(user.role)
    ? data.outlets
    : data.outlets.filter((o) => o.id === user.outletId);
  if (selectedOutletId && selectedOutletId !== 'ALL') {
    return base.filter((o) => o.id === selectedOutletId);
  }
  return base;
}
