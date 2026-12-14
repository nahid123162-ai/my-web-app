import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createPreviewWorkspaceData } from '../data/previewSeed';
import {
  buildPendingTasksQueue,
  buildRecentActivitiesFeed,
  computeCardInventorySummaryExtended,
  computeMonthlyPerformance,
  computeOutletPerformanceMetrics,
} from './analytics';

describe('Enterprise Analytics Helpers', () => {
  const seed = createPreviewWorkspaceData();
  const superAdmin = seed.users[0];

  it('computes accurate outlet performance metrics from workspace records', () => {
    const metrics = computeOutletPerformanceMetrics(
      seed.outlets,
      seed.employees,
      seed.kycRecords,
      seed.remittances,
      seed.atmCards
    );
    assert.equal(metrics.length, 3);
    const syl = metrics.find((m) => m.outletId === 'OUTLET-SYL-03');
    assert.ok(syl);
    assert.equal(syl.remittanceVolumeBDT, 185000);
    assert.equal(syl.cardsHeld, 2);
  });

  it('computes monthly performance buckets from real transactions without NaN', () => {
    const monthly = computeMonthlyPerformance({
      remittances: seed.remittances,
      kycRecords: seed.kycRecords,
      atmCards: seed.atmCards,
      monthsBack: 6,
    });
    assert.equal(monthly.length, 6);
    const totalRem = monthly.reduce((sum, pt) => sum + pt.remittanceBDT, 0);
    assert.equal(totalRem, 397500);
  });

  it('computes extended ATM inventory counts including pending delivery and transferred', () => {
    const ext = computeCardInventorySummaryExtended(seed.atmCards, seed.atmCardTransfers);
    assert.equal(ext.totalReceived, 5);
    assert.equal(ext.available, 1);
    assert.equal(ext.pendingDelivery, 2);
    assert.equal(ext.delivered, 1);
    assert.equal(ext.transferredTotal, 1);
  });

  it('builds scoped pending tasks queue and activity feed cleanly', () => {
    const tasks = buildPendingTasksQueue({
      user: superAdmin,
      transfers: seed.atmCardTransfers,
      kycRecords: seed.kycRecords,
      leaveRequests: seed.leaveRequests,
      remittances: seed.remittances,
    });
    assert.ok(tasks.length >= 4);

    const feed = buildRecentActivitiesFeed({
      user: superAdmin,
      auditLogs: seed.auditLogs,
      cardMovements: seed.atmCardMovements,
    });
    assert.ok(feed.length >= 3);
  });
});
