/**
 * Security Rule Verification Matrix for Firestore Rules (Phase 0)
 * Documents the expected PERMISSION_DENIED outcomes for the Dirty Dozen payloads
 * against firestore.rules.
 */

export interface SecurityTestCase {
  id: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const dirtyDozenTests: SecurityTestCase[] = [
  {
    id: '1-unauthenticated-member-read',
    operation: 'get',
    path: '/members/GYM-1001',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '2-non-admin-pii-list',
    operation: 'list',
    path: '/members',
    auth: { uid: 'stranger-1', email: 'stranger@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '3-unverified-email-spoof',
    operation: 'create',
    path: '/members/GYM-9999',
    auth: { uid: 'spoof-1', email: 'codeverse627@gmail.com', email_verified: false },
    payload: { memberId: 'GYM-9999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '4-self-assigned-admin',
    operation: 'create',
    path: '/admins/attacker-uid',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker-uid', email: 'attacker@example.com', name: 'Attacker', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '5-shadow-field-injection',
    operation: 'create',
    path: '/members/GYM-2001',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { memberId: 'GYM-2001', isSuperAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '6-id-poisoning',
    operation: 'create',
    path: '/members/bad$id',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { memberId: 'bad$id' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '7-mismatched-member-id',
    operation: 'create',
    path: '/members/GYM-2002',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { memberId: 'GYM-9999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '8-forged-createdAt',
    operation: 'create',
    path: '/members/GYM-2003',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { memberId: 'GYM-2003', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '9-orphaned-attendance',
    operation: 'create',
    path: '/attendance/GHOST-1__2026-12-10',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { memberId: 'GHOST-1', date: '2026-12-10', monthKey: '2026-12', status: 'Present' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '10-non-canonical-attendance-id',
    operation: 'create',
    path: '/attendance/randomId123',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { memberId: 'GYM-1001', date: '2026-12-10', monthKey: '2026-12', status: 'Present' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '11-value-poisoning-update',
    operation: 'update',
    path: '/members/GYM-1001',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { monthlyFee: -500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '12-immutable-field-tamper',
    operation: 'update',
    path: '/members/GYM-1001',
    auth: { uid: 'admin-1', email: 'codeverse627@gmail.com', email_verified: true },
    payload: { createdBy: 'another-uid' },
    expected: 'PERMISSION_DENIED',
  },
];
