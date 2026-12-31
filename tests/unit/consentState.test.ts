import { describe, expect, it } from 'vitest';
import {
  canApproveAccessRequest,
  canDeclineAccessRequest,
  canRevokeAccessRequest,
  formatAccessRequestStatusLabel,
  getDoctorRequestRoute,
  getEffectiveAccessRequestStatus,
  getEffectiveHealthRequestStatus,
  getPatientRequestRoute,
  isAccessRequestActive,
  isAllowedAccessRequestTransition,
  isAllowedHealthRequestTransition,
  isTerminalAccessRequestStatus,
  isTimestampExpired,
} from '../../src/lib/consentState';

describe('consentState machine', () => {
  const now = new Date('2026-12-30T12:00:00Z').getTime();
  const future = new Date(now + 15 * 60 * 1000);
  const past = new Date(now - 60 * 1000);

  it('detects timestamp expiry accurately at the boundary', () => {
    expect(isTimestampExpired(past, now)).toBe(true);
    expect(isTimestampExpired(new Date(now), now)).toBe(true);
    expect(isTimestampExpired(future, now)).toBe(false);
    expect(isTimestampExpired(null, now)).toBe(false);
  });

  it('computes effective access request status with wall-clock expiry', () => {
    expect(getEffectiveAccessRequestStatus({ status: 'pending', expiresAt: future }, now)).toBe('pending');
    expect(getEffectiveAccessRequestStatus({ status: 'pending', expiresAt: past }, now)).toBe('expired');
    expect(getEffectiveAccessRequestStatus({ status: 'approved', expiresAt: future }, now)).toBe('approved');
    expect(getEffectiveAccessRequestStatus({ status: 'approved', expiresAt: past }, now)).toBe('expired');
    expect(getEffectiveAccessRequestStatus({ status: 'declined', expiresAt: future }, now)).toBe('declined');
    expect(getEffectiveAccessRequestStatus({ status: 'revoked', expiresAt: future }, now)).toBe('revoked');
    expect(getEffectiveAccessRequestStatus({ status: 'ended', expiresAt: future }, now)).toBe('ended');
  });

  it('computes effective health request status with code expiry', () => {
    expect(getEffectiveHealthRequestStatus({ status: 'active', expiresAt: future }, now)).toBe('active');
    expect(getEffectiveHealthRequestStatus({ status: 'active', expiresAt: past }, now)).toBe('expired');
    expect(getEffectiveHealthRequestStatus({ status: 'draft', expiresAt: null }, now)).toBe('draft');
    expect(getEffectiveHealthRequestStatus({ status: 'revoked', expiresAt: future }, now)).toBe('revoked');
  });

  it('gates approval, decline, revocation, and active reading', () => {
    expect(canApproveAccessRequest({ status: 'pending', expiresAt: future }, now)).toBe(true);
    expect(canApproveAccessRequest({ status: 'pending', expiresAt: past }, now)).toBe(false);
    expect(canApproveAccessRequest({ status: 'approved', expiresAt: future }, now)).toBe(false);
    expect(canApproveAccessRequest({ status: 'revoked', expiresAt: future }, now)).toBe(false);

    expect(canDeclineAccessRequest({ status: 'pending', expiresAt: future }, now)).toBe(true);
    expect(canDeclineAccessRequest({ status: 'pending', expiresAt: past }, now)).toBe(false);
    expect(canDeclineAccessRequest({ status: 'declined', expiresAt: future }, now)).toBe(false);

    expect(canRevokeAccessRequest({ status: 'pending', expiresAt: future }, now)).toBe(true);
    expect(canRevokeAccessRequest({ status: 'approved', expiresAt: future }, now)).toBe(true);
    expect(canRevokeAccessRequest({ status: 'approved', expiresAt: past }, now)).toBe(false);
    expect(canRevokeAccessRequest({ status: 'ended', expiresAt: future }, now)).toBe(false);

    expect(isAccessRequestActive({ status: 'approved', expiresAt: future }, now)).toBe(true);
    expect(isAccessRequestActive({ status: 'approved', expiresAt: past }, now)).toBe(false);
    expect(isAccessRequestActive({ status: 'pending', expiresAt: future }, now)).toBe(false);
    expect(isAccessRequestActive({ status: 'revoked', expiresAt: future }, now)).toBe(false);
  });

  it('prevents terminal access request statuses from transitioning back', () => {
    const terminals = ['declined', 'revoked', 'ended', 'expired'] as const;
    for (const status of terminals) {
      expect(isTerminalAccessRequestStatus(status)).toBe(true);
      expect(isAllowedAccessRequestTransition(status, 'pending')).toBe(false);
      expect(isAllowedAccessRequestTransition(status, 'approved')).toBe(false);
      expect(isAllowedAccessRequestTransition(status, 'revoked')).toBe(false);
    }

    expect(isAllowedAccessRequestTransition('pending', 'approved')).toBe(true);
    expect(isAllowedAccessRequestTransition('pending', 'declined')).toBe(true);
    expect(isAllowedAccessRequestTransition('pending', 'revoked')).toBe(true);
    expect(isAllowedAccessRequestTransition('pending', 'expired')).toBe(true);
    expect(isAllowedAccessRequestTransition('approved', 'revoked')).toBe(true);
    expect(isAllowedAccessRequestTransition('approved', 'ended')).toBe(true);
    expect(isAllowedAccessRequestTransition('approved', 'expired')).toBe(true);
    expect(isAllowedAccessRequestTransition('approved', 'declined')).toBe(false);
  });

  it('prevents deleted health requests from being resurrected', () => {
    expect(isAllowedHealthRequestTransition('deleted', 'active')).toBe(false);
    expect(isAllowedHealthRequestTransition('deleted', 'draft')).toBe(false);
    expect(isAllowedHealthRequestTransition('draft', 'active')).toBe(true);
    expect(isAllowedHealthRequestTransition('expired', 'active')).toBe(true);
    expect(isAllowedHealthRequestTransition('revoked', 'active')).toBe(true);
    expect(isAllowedHealthRequestTransition('active', 'revoked')).toBe(true);
    expect(isAllowedHealthRequestTransition('active', 'deleted')).toBe(true);
  });

  it('computes safe routes and human-readable status labels', () => {
    expect(getPatientRequestRoute({ id: 'ar_1', status: 'pending', expiresAt: future }, now)).toBe(
      '/patient/consent/ar_1',
    );
    expect(getPatientRequestRoute({ id: 'ar_1', status: 'pending', expiresAt: past }, now)).toBe(
      '/patient/success/ar_1',
    );
    expect(
      getDoctorRequestRoute({ id: 'ar_1', tokenHash: 'h1', status: 'approved', expiresAt: future }, now),
    ).toBe('/doctor/patient-note/ar_1');
    expect(
      getDoctorRequestRoute({ id: 'ar_1', tokenHash: 'h1', status: 'approved', expiresAt: past }, now),
    ).toBe('/doctor/access-request/h1');
    expect(formatAccessRequestStatusLabel('expired')).toBe('Expired');
    expect(formatAccessRequestStatusLabel('ended')).toBe('Ended by doctor');
    expect(formatAccessRequestStatusLabel('approved')).toBe('Access active');
  });
});
