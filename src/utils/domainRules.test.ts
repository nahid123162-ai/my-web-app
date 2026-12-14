import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessOutletRecord,
  computeAtmInventoryBreakdown,
  computeDashboardSummary,
  computeProportionalLogoBox,
  containsSensitiveBankingSecret,
  filterByOutletScope,
  formatAndValidateMaskedCardRef,
  generateSecureTemporaryPassword,
  generateUniqueOutletCode,
  validateCardDelivery,
  validateCardTransferConfirmation,
  validateCardTransferInitiation,
  validateLoginPasswordStrength,
  validateOutletCreationPermission,
} from './domainRules';
import type { AtmCard, AtmCardTransfer, Outlet, UserProfile } from '../types';

const superAdmin: UserProfile = {
  id: 'u1',
  uid: 'u1',
  email: 'nahid47567@gmail.com',
  displayName: 'Nahid Admin',
  role: 'super_admin',
  outletId: 'ALL',
  status: 'active',
};

const outletAManager: UserProfile = {
  id: 'u2',
  uid: 'u2',
  email: 'mgr.dhaka@example.com',
  displayName: 'Karim Manager',
  role: 'outlet_manager',
  outletId: 'OUTLET-DHK-01',
  status: 'active',
};

const outletBEmployee: UserProfile = {
  id: 'u3',
  uid: 'u3',
  email: 'emp.ctg@example.com',
  displayName: 'Rana Employee',
  role: 'employee',
  outletId: 'OUTLET-CTG-02',
  status: 'active',
};

test('strict outlet-level data isolation blocks cross-outlet access', () => {
  assert.equal(canAccessOutletRecord(superAdmin, 'OUTLET-CTG-02'), true);
  assert.equal(canAccessOutletRecord(outletAManager, 'OUTLET-DHK-01'), true);
  assert.equal(canAccessOutletRecord(outletAManager, 'OUTLET-CTG-02'), false);
  assert.equal(canAccessOutletRecord(outletBEmployee, 'OUTLET-DHK-01'), false);

  const records = [
    { id: '1', outletId: 'OUTLET-DHK-01' },
    { id: '2', outletId: 'OUTLET-CTG-02' },
  ];
  assert.equal(filterByOutletScope(outletAManager, records).length, 1);
  assert.equal(filterByOutletScope(outletAManager, records)[0].id, '1');
  assert.equal(filterByOutletScope(superAdmin, records).length, 2);
});

test('ATM card masking rejects full PAN, PIN, and CVV while normalizing last-4', () => {
  const fullPan = formatAndValidateMaskedCardRef('4111-2222-3333-4444');
  assert.equal(fullPan.valid, false);

  const valid4 = formatAndValidateMaskedCardRef('4821');
  assert.equal(valid4.valid, true);
  assert.equal(valid4.masked, 'XXXX-XXXX-XXXX-4821');

  const validMasked = formatAndValidateMaskedCardRef('XXXX-XXXX-XXXX-9012');
  assert.equal(validMasked.valid, true);

  assert.equal(containsSensitiveBankingSecret('4532015112830366'), true);
  assert.equal(containsSensitiveBankingSecret('CVV: 942'), true);
  assert.equal(containsSensitiveBankingSecret('XXXX-XXXX-XXXX-0366'), false);
});

test('ATM card transfer prevents duplicate transfers and enforces confirmation by receiving outlet', () => {
  const card: AtmCard = {
    id: 'card-1',
    cardRef: 'CARD-2026-001',
    maskedCardRef: 'XXXX-XXXX-XXXX-4821',
    currentOutletId: 'OUTLET-DHK-01',
    receivedDate: '2026-12-01',
    status: 'in_stock',
    responsibleEmployee: 'Karim Manager',
    lastUpdatedBy: 'u2',
  };

  // Unauthorized outlet cannot initiate transfer
  const unauthInit = validateCardTransferInitiation(card, 'OUTLET-DHK-01', 'OUTLET-CTG-02', outletBEmployee, []);
  assert.equal(unauthInit.ok, false);

  // Same outlet blocked
  const sameOutlet = validateCardTransferInitiation(card, 'OUTLET-DHK-01', 'OUTLET-DHK-01', outletAManager, []);
  assert.equal(sameOutlet.ok, false);

  // Valid initiation
  const validInit = validateCardTransferInitiation(card, 'OUTLET-DHK-01', 'OUTLET-CTG-02', outletAManager, []);
  assert.equal(validInit.ok, true);

  // Duplicate transfer blocked when pending_transfer
  const pendingCard: AtmCard = { ...card, status: 'pending_transfer', pendingTransferId: 'tr-1' };
  const transfer: AtmCardTransfer = {
    id: 'tr-1',
    transferRef: 'TRF-2026-001',
    cardId: 'card-1',
    cardRef: 'CARD-2026-001',
    maskedCardRef: 'XXXX-XXXX-XXXX-4821',
    fromOutletId: 'OUTLET-DHK-01',
    toOutletId: 'OUTLET-CTG-02',
    senderUid: 'u2',
    senderName: 'Karim Manager',
    transferDate: '2026-12-10',
    status: 'pending_confirmation',
  };

  const dupInit = validateCardTransferInitiation(pendingCard, 'OUTLET-DHK-01', 'OUTLET-SYL-03', outletAManager, [transfer]);
  assert.equal(dupInit.ok, false);

  // Sending outlet cannot confirm its own outgoing transfer
  const selfConfirm = validateCardTransferConfirmation(transfer, pendingCard, outletAManager);
  assert.equal(selfConfirm.ok, false);

  // Receiving outlet can confirm
  const validConfirm = validateCardTransferConfirmation(transfer, pendingCard, outletBEmployee);
  assert.equal(validConfirm.ok, true);
});

test('ATM card delivery prevents double delivery and pending-transfer delivery', () => {
  const readyCard: AtmCard = {
    id: 'card-2',
    cardRef: 'CARD-2026-002',
    maskedCardRef: 'XXXX-XXXX-XXXX-1122',
    currentOutletId: 'OUTLET-DHK-01',
    receivedDate: '2026-12-01',
    status: 'ready_for_delivery',
    responsibleEmployee: 'Karim Manager',
    lastUpdatedBy: 'u2',
  };

  const okDelivery = validateCardDelivery(readyCard, 'OUTLET-DHK-01', 'CUS-1001', 'Fatema Begum', 'Fatema Begum', outletAManager);
  assert.equal(okDelivery.ok, true);

  const deliveredCard: AtmCard = { ...readyCard, status: 'delivered' };
  const doubleDelivery = validateCardDelivery(deliveredCard, 'OUTLET-DHK-01', 'CUS-1001', 'Fatema Begum', 'Fatema Begum', outletAManager);
  assert.equal(doubleDelivery.ok, false);
});

test('ATM inventory breakdown and dashboard summary compute exact totals', () => {
  const cards: AtmCard[] = [
    { id: 'c1', cardRef: 'C-1', maskedCardRef: 'XXXX-XXXX-XXXX-0001', currentOutletId: 'O1', receivedDate: '2026-12-01', status: 'in_stock', responsibleEmployee: 'A', lastUpdatedBy: 'u1' },
    { id: 'c2', cardRef: 'C-2', maskedCardRef: 'XXXX-XXXX-XXXX-0002', currentOutletId: 'O1', receivedDate: '2026-12-01', status: 'delivered', responsibleEmployee: 'A', lastUpdatedBy: 'u1' },
    { id: 'c3', cardRef: 'C-3', maskedCardRef: 'XXXX-XXXX-XXXX-0003', currentOutletId: 'O1', receivedDate: '2026-12-01', status: 'pending_transfer', responsibleEmployee: 'A', lastUpdatedBy: 'u1' },
    { id: 'c4', cardRef: 'C-4', maskedCardRef: 'XXXX-XXXX-XXXX-0004', currentOutletId: 'O1', receivedDate: '2026-12-01', status: 'lost', responsibleEmployee: 'A', lastUpdatedBy: 'u1' },
  ];
  const breakdown = computeAtmInventoryBreakdown(cards);
  assert.equal(breakdown.totalReceived, 4);
  assert.equal(breakdown.inStock, 1);
  assert.equal(breakdown.delivered, 1);
  assert.equal(breakdown.pendingTransfer, 1);
  assert.equal(breakdown.lost, 1);

  const summary = computeDashboardSummary({
    outlets: [{ id: 'O1', outletCode: 'O1', name: 'Dhaka', ownerName: 'X', managerName: 'Y', district: 'Dhaka', upazila: 'Mirpur', address: 'Road 1', contact: '017', email: 'a@b.c', status: 'active', createdBy: 'u1' }],
    employees: [],
    customers: [],
    kycRecords: [],
    remittances: [
      { id: 'r1', remittanceRef: 'REM-1', outletId: 'O1', senderName: 'S', senderCountry: 'UAE', beneficiaryName: 'B', beneficiaryPhone: '017', amountBDT: 50000, exchangeChannel: 'Western Union', pinRefMasked: '****1234', status: 'disbursed', handledBy: 'A', createdBy: 'u1' },
      { id: 'r2', remittanceRef: 'REM-2', outletId: 'O1', senderName: 'S', senderCountry: 'KSA', beneficiaryName: 'B', beneficiaryPhone: '017', amountBDT: 25000, exchangeChannel: 'Ria', pinRefMasked: '****5678', status: 'flagged', handledBy: 'A', createdBy: 'u1' },
    ],
    atmCards: cards,
    leaveRequests: [],
  });
  assert.equal(summary.remittanceTotalBDT, 50000);
  assert.equal(summary.activeOutlets, 1);
});

test('computeProportionalLogoBox preserves exact natural aspect ratio without distortion', () => {
  const box = computeProportionalLogoBox(686, 386, 38, 18);
  const originalRatio = 686 / 386;
  const scaledRatio = box.width / box.height;
  assert.ok(Math.abs(originalRatio - scaledRatio) < 0.002);
  assert.ok(box.width <= 38 && box.height <= 18);
});

test('generateUniqueOutletCode avoids collisions and increments per Bangladesh district prefix', () => {
  const existing: Pick<Outlet, 'id' | 'outletCode'>[] = [
    { id: 'OUTLET-DHK-01', outletCode: 'DBBL-DHK-001' },
    { id: 'OUTLET-DHK-02', outletCode: 'DBBL-DHK-002' },
    { id: 'OUTLET-CTG-01', outletCode: 'DBBL-CTG-001' },
  ];

  const nextDhaka = generateUniqueOutletCode('DHK', existing);
  assert.equal(nextDhaka.outletCode, 'DBBL-DHK-003');
  assert.equal(nextDhaka.outletId, 'OUTLET-DHK-03');

  const firstCumilla = generateUniqueOutletCode('CUM', existing);
  assert.equal(firstCumilla.outletCode, 'DBBL-CUM-001');
  assert.equal(firstCumilla.outletId, 'OUTLET-CUM-01');
});

test('validateOutletCreationPermission strictly enforces active Super Admin', () => {
  assert.equal(validateOutletCreationPermission(superAdmin).ok, true);
  assert.equal(validateOutletCreationPermission(outletAManager).ok, false);
  assert.equal(validateOutletCreationPermission(outletBEmployee).ok, false);

  const outletOwner: UserProfile = {
    ...outletAManager,
    id: 'u4',
    uid: 'u4',
    role: 'outlet_owner',
  };
  assert.equal(validateOutletCreationPermission(outletOwner).ok, false);

  const suspendedAdmin: UserProfile = {
    ...superAdmin,
    status: 'suspended',
  };
  assert.equal(validateOutletCreationPermission(suspendedAdmin).ok, false);
});

test('password strength validation and temporary password generator satisfy security policy', () => {
  assert.equal(validateLoginPasswordStrength('weak').ok, false);
  assert.equal(validateLoginPasswordStrength('onlyletters').ok, false);
  assert.equal(validateLoginPasswordStrength('12345678').ok, false);
  assert.equal(validateLoginPasswordStrength('DbblAgent2026!').ok, true);

  const tempPw = generateSecureTemporaryPassword(14);
  assert.equal(tempPw.length, 14);
  assert.equal(validateLoginPasswordStrength(tempPw).ok, true);
});


