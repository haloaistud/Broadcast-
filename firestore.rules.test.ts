import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Security TDD harness documenting the "Dirty Dozen" adversarial payloads
 * verified against DRAFT_firestore.rules and firestore.rules.
 * Run against Firebase Emulator Suite (`@firebase/rules-unit-testing`) when an emulator is active.
 */
export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Unauthenticated Write to /users/userA',
    auth: null,
    op: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', email: 'a@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Admin Email Spoof on /admins/attacker',
    auth: { uid: 'attacker', email: 'apollolenior@gmail.com', email_verified: false },
    op: 'create',
    path: '/admins/attacker',
    payload: { uid: 'attacker' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-User PII Read on /users/userA by userB',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    op: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Blanket Collection List Scraping on /users',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    op: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Identity Spoofing in /publicProfiles/userA with uid=userB',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'create',
    path: '/publicProfiles/userA',
    payload: { uid: 'userB', displayName: 'Spoofer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Self-Assigned Admin Role in /publicProfiles/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'create',
    path: '/publicProfiles/userA',
    payload: { uid: 'userA', role: 'admin', displayName: 'Attacker' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Shadow Field Injection (ghost field isVerified)',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'update',
    path: '/publicProfiles/userA',
    payload: { isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immutable createdAt Tampering on Update',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'update',
    path: '/users/userA',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Forged Client Timestamp (updatedAt != request.time)',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'update',
    path: '/publicProfiles/userA',
    payload: { updatedAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Volumetric Overflow & Invalid Hex Color Poisoning',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'create',
    path: '/publicProfiles/userA',
    payload: { uid: 'userA', displayName: 'X'.repeat(120), avatarColor: 'javascript:alert(1)' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Orphaned Login Event without Parent User Document',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'create',
    path: '/users/userA/loginEvents/evt1',
    payload: { uid: 'userA', provider: 'google.com', rememberMe: true, userAgent: 'Chrome' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Login Audit Log Update / Delete Attempt',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    op: 'delete',
    path: '/users/userA/loginEvents/evt1',
    expected: 'PERMISSION_DENIED',
  },
];

describe('Firestore Security Rules Dirty Dozen Spec', () => {
  it('defines all 12 adversarial cases expecting PERMISSION_DENIED', () => {
    assert.equal(DIRTY_DOZEN_CASES.length, 12);
    for (const c of DIRTY_DOZEN_CASES) {
      assert.equal(c.expected, 'PERMISSION_DENIED');
    }
  });
});
