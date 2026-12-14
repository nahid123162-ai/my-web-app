import type {
  AtmCard,
  AtmCardStatus,
  AtmCardTransfer,
  Customer,
  Employee,
  KycRecord,
  LeaveRequest,
  Outlet,
  RemittanceRecord,
  UserProfile,
  UserRole,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'nahid47567@gmail.com';
export const ATTACHED_AUTHORIZED_LOGO_PATH = '/assets/aistudio/1797265963849_673a55b6.jpg';

// Validation constants synchronized with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  idMaxLen: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  codePattern: /^[A-Z0-9-]+$/,
  maskedCardPattern: /^XXXX-XXXX-XXXX-[0-9]{4}$/,
  nidLast4Pattern: /^[0-9]{4}$/,
  dateKeyPattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  maxNameLen: 120,
  maxRemarksLen: 300,
  maxAddressLen: 240,
  maxRemittanceBDT: 50_000_000,
  maxDocumentBytes: 20_971_520,
} as const;

export function isGlobalRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'area_manager' || role === 'sales_manager';
}

export function isOutletAdminRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'outlet_owner' || role === 'outlet_manager';
}

export function canManageOutlets(role: UserRole): boolean {
  return role === 'super_admin';
}

export function canApproveLeaveOrKyc(role: UserRole): boolean {
  return role === 'super_admin' || role === 'outlet_owner' || role === 'outlet_manager';
}

export function canAccessOutletRecord(user: UserProfile, recordOutletId: string): boolean {
  if (user.status !== 'active') return false;
  if (isGlobalRole(user.role)) return true;
  return user.outletId === recordOutletId;
}

export function filterByOutletScope<T extends { outletId?: string; currentOutletId?: string }>(
  user: UserProfile,
  items: T[],
  selectedOutletId?: string
): T[] {
  const scoped = isGlobalRole(user.role)
    ? items
    : items.filter((item) => (item.outletId ?? item.currentOutletId) === user.outletId);

  if (selectedOutletId && selectedOutletId !== 'ALL') {
    return scoped.filter((item) => (item.outletId ?? item.currentOutletId) === selectedOutletId);
  }
  return scoped;
}

/**
 * Prevents storing full 16-digit PANs, CVVs, PINs, or unmasked banking credentials.
 * Accepts last 4 digits or properly formatted XXXX-XXXX-XXXX-1234 and outputs canonical masked format.
 */
export function formatAndValidateMaskedCardRef(input: string): { valid: boolean; masked: string; error?: string } {
  const trimmed = input.trim().toUpperCase();
  if (BLUEPRINT_LIMITS.maskedCardPattern.test(trimmed)) {
    return { valid: true, masked: trimmed };
  }
  // If user entered only last 4 digits, auto-format safely
  if (/^[0-9]{4}$/.test(trimmed)) {
    return { valid: true, masked: `XXXX-XXXX-XXXX-${trimmed}` };
  }
  // Reject full card numbers (13-19 consecutive or hyphen/space separated digits)
  const digitsOnly = trimmed.replace(/[^0-9]/g, '');
  if (digitsOnly.length >= 12) {
    return {
      valid: false,
      masked: '',
      error: 'Security Policy: Never enter full card numbers. Enter only the last 4 digits or XXXX-XXXX-XXXX-1234.',
    };
  }
  return {
    valid: false,
    masked: '',
    error: 'Masked card reference must match XXXX-XXXX-XXXX-1234 (or 4 digits).',
  };
}

export function containsSensitiveBankingSecret(text: string): boolean {
  const normalized = text.trim();
  // Detect 13-19 digit PAN patterns
  const digitsOnly = normalized.replace(/[\s-]/g, '');
  if (/^\d{13,19}$/.test(digitsOnly)) return true;
  if (/\b(?:cvv|cvc|pin)\s*[:=]\s*\d{3,6}\b/i.test(normalized)) return true;
  return false;
}

export interface AtmInventoryBreakdown {
  totalReceived: number;
  inStock: number;
  assigned: number;
  readyForDelivery: number;
  delivered: number;
  pendingTransfer: number;
  returned: number;
  damaged: number;
  lost: number;
}

export function computeAtmInventoryBreakdown(cards: AtmCard[]): AtmInventoryBreakdown {
  const result: AtmInventoryBreakdown = {
    totalReceived: cards.length,
    inStock: 0,
    assigned: 0,
    readyForDelivery: 0,
    delivered: 0,
    pendingTransfer: 0,
    returned: 0,
    damaged: 0,
    lost: 0,
  };
  for (const card of cards) {
    switch (card.status) {
      case 'in_stock':
        result.inStock += 1;
        break;
      case 'assigned':
        result.assigned += 1;
        break;
      case 'ready_for_delivery':
        result.readyForDelivery += 1;
        break;
      case 'delivered':
        result.delivered += 1;
        break;
      case 'pending_transfer':
        result.pendingTransfer += 1;
        break;
      case 'returned':
        result.returned += 1;
        break;
      case 'damaged':
        result.damaged += 1;
        break;
      case 'lost':
        result.lost += 1;
        break;
    }
  }
  return result;
}

export function validateCardTransferInitiation(
  card: AtmCard,
  fromOutletId: string,
  toOutletId: string,
  user: UserProfile,
  existingTransfers: AtmCardTransfer[]
): { ok: boolean; error?: string } {
  if (!canAccessOutletRecord(user, fromOutletId)) {
    return { ok: false, error: 'Unauthorized: You do not belong to the sending outlet.' };
  }
  if (!toOutletId || fromOutletId === toOutletId) {
    return { ok: false, error: 'Receiving outlet must be different from sending outlet.' };
  }
  if (card.currentOutletId !== fromOutletId) {
    return { ok: false, error: 'Card is not currently held at the specified sending outlet.' };
  }
  if (card.status === 'pending_transfer' || card.pendingTransferId) {
    return { ok: false, error: 'Duplicate transfer blocked: Card already has a pending transfer.' };
  }
  if (card.status === 'delivered' || card.status === 'lost' || card.status === 'damaged') {
    return { ok: false, error: `Cannot transfer a card with status "${card.status}".` };
  }
  const hasActiveTransfer = existingTransfers.some(
    (t) => t.cardId === card.id && t.status === 'pending_confirmation'
  );
  if (hasActiveTransfer) {
    return { ok: false, error: 'Duplicate transfer blocked: Active unconfirmed transfer exists.' };
  }
  return { ok: true };
}

export function validateCardTransferConfirmation(
  transfer: AtmCardTransfer,
  card: AtmCard,
  user: UserProfile
): { ok: boolean; error?: string } {
  if (transfer.status !== 'pending_confirmation') {
    return { ok: false, error: 'Transfer is no longer pending confirmation.' };
  }
  if (user.role !== 'super_admin' && user.outletId !== transfer.toOutletId) {
    return { ok: false, error: 'Unauthorized: Only the receiving outlet or Super Admin can confirm receipt.' };
  }
  if (card.status !== 'pending_transfer' || card.pendingTransferId !== transfer.id) {
    return { ok: false, error: 'Card state mismatch for this transfer.' };
  }
  return { ok: true };
}

export function validateCardDelivery(
  card: AtmCard,
  outletId: string,
  customerRef: string,
  customerName: string,
  recipientSignatureName: string,
  user: UserProfile
): { ok: boolean; error?: string } {
  if (!canAccessOutletRecord(user, outletId)) {
    return { ok: false, error: 'Unauthorized: Cannot deliver card outside your outlet.' };
  }
  if (card.currentOutletId !== outletId) {
    return { ok: false, error: 'Card is not currently in stock at this outlet.' };
  }
  if (card.status === 'delivered') {
    return { ok: false, error: 'Double delivery prevented: This card has already been delivered.' };
  }
  if (card.status === 'pending_transfer') {
    return { ok: false, error: 'Cannot deliver a card while an inter-outlet transfer is pending.' };
  }
  if (card.status === 'lost' || card.status === 'damaged' || card.status === 'returned') {
    return { ok: false, error: `Cannot deliver a card marked as "${card.status}".` };
  }
  if (!customerRef.trim() || !customerName.trim() || !recipientSignatureName.trim()) {
    return { ok: false, error: 'Customer reference, customer name, and recipient acknowledgement are required.' };
  }
  return { ok: true };
}

export function canTransitionCardStatus(current: AtmCardStatus, next: AtmCardStatus, role: UserRole): boolean {
  if (current === 'delivered' && role !== 'super_admin') return false;
  if (current === 'pending_transfer' && role !== 'super_admin') return false;
  if (next === 'delivered' || next === 'pending_transfer') return false; // Must use dedicated atomic workflows
  return true;
}

export interface DashboardSummary {
  totalOutlets: number;
  activeOutlets: number;
  totalEmployees: number;
  totalCustomers: number;
  kycVerified: number;
  kycPending: number;
  remittanceCount: number;
  remittanceTotalBDT: number;
  atmInventory: AtmInventoryBreakdown;
  pendingLeaves: number;
}

export function computeDashboardSummary(params: {
  outlets: Outlet[];
  employees: Employee[];
  customers: Customer[];
  kycRecords: KycRecord[];
  remittances: RemittanceRecord[];
  atmCards: AtmCard[];
  leaveRequests: LeaveRequest[];
}): DashboardSummary {
  const { outlets, employees, customers, kycRecords, remittances, atmCards, leaveRequests } = params;
  return {
    totalOutlets: outlets.length,
    activeOutlets: outlets.filter((o) => o.status === 'active').length,
    totalEmployees: employees.filter((e) => e.status === 'active').length,
    totalCustomers: customers.length,
    kycVerified: kycRecords.filter((k) => k.verificationStatus === 'verified').length,
    kycPending: kycRecords.filter((k) => k.verificationStatus === 'pending' || k.verificationStatus === 'under_review').length,
    remittanceCount: remittances.length,
    remittanceTotalBDT: remittances
      .filter((r) => r.status !== 'flagged')
      .reduce((acc, r) => acc + (Number(r.amountBDT) || 0), 0),
    atmInventory: computeAtmInventoryBreakdown(atmCards),
    pendingLeaves: leaveRequests.filter((l) => l.status === 'pending').length,
  };
}

export function formatBDT(amount: number): string {
  return new Intl.NumberFormat('en-BD', {
    style: 'currency',
    currency: 'BDT',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function sanitizeCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function computeProportionalLogoBox(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  if (naturalWidth <= 0 || naturalHeight <= 0 || maxWidth <= 0 || maxHeight <= 0) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight);
  return {
    width: Number((naturalWidth * scale).toFixed(3)),
    height: Number((naturalHeight * scale).toFixed(3)),
  };
}

/**
 * Generates a collision-free unique Outlet ID / Code for any Bangladesh district.
 */
export function generateUniqueOutletCode(
  districtPrefix: string,
  existingOutlets: Pick<Outlet, 'id' | 'outletCode'>[]
): { outletId: string; outletCode: string } {
  const cleanPrefix = sanitizeCode(districtPrefix).slice(0, 4) || 'BDL';
  const existingCodes = new Set(existingOutlets.map((o) => sanitizeCode(o.outletCode)));
  const existingIds = new Set(existingOutlets.map((o) => o.id.toUpperCase()));

  let seq = 1;
  for (const o of existingOutlets) {
    const match = sanitizeCode(o.outletCode).match(new RegExp(`^DBBL-${cleanPrefix}-(\\d+)$`));
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n >= seq) seq = n + 1;
    }
  }

  let attempts = 0;
  while (attempts < 999) {
    const padded = String(seq).padStart(3, '0');
    const outletCode = `DBBL-${cleanPrefix}-${padded}`;
    const outletId = `OUTLET-${cleanPrefix}-${String(seq).padStart(2, '0')}`;
    if (!existingCodes.has(outletCode) && !existingIds.has(outletId)) {
      return { outletId, outletCode };
    }
    seq += 1;
    attempts += 1;
  }

  const fallbackSuffix = Date.now().toString().slice(-4);
  return {
    outletId: `OUTLET-${cleanPrefix}-${fallbackSuffix}`,
    outletCode: `DBBL-${cleanPrefix}-${fallbackSuffix}`,
  };
}

export function validateOutletCreationPermission(user: UserProfile): { ok: boolean; error?: string } {
  if (user.status !== 'active') {
    return { ok: false, error: 'Account must be active to manage outlets.' };
  }
  if (user.role !== 'super_admin') {
    return {
      ok: false,
      error: 'Unauthorized: Only Super Admin can create new outlets or assign initial Outlet Owners.',
    };
  }
  return { ok: true };
}

export function validateLoginPasswordStrength(password: string): { ok: boolean; error?: string } {
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return { ok: false, error: 'Password must include both letters and numbers.' };
  }
  return { ok: true };
}

export function generateSecureTemporaryPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%*';
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < length; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }
  return chars.join('');
}

