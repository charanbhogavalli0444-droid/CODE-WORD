import type {
  AccessRequest,
  AccessRequestStatus,
  HealthRequest,
  HealthRequestStatus,
} from '../types/codeword';

export const TERMINAL_ACCESS_REQUEST_STATUSES: ReadonlyArray<AccessRequestStatus> = [
  'declined',
  'revoked',
  'ended',
  'expired',
];

export function isTimestampExpired(expiresAt: Date | null | undefined, nowMs: number = Date.now()): boolean {
  if (!expiresAt) return false;
  return expiresAt.getTime() <= nowMs;
}

/**
 * Returns the effective AccessRequest status accounting for wall-clock expiration.
 * Backend Firestore rules enforce the same expiry check against request.time.
 */
export function getEffectiveAccessRequestStatus(
  request: Pick<AccessRequest, 'status' | 'expiresAt'>,
  nowMs: number = Date.now(),
): AccessRequestStatus {
  if (
    (request.status === 'pending' || request.status === 'approved') &&
    isTimestampExpired(request.expiresAt, nowMs)
  ) {
    return 'expired';
  }
  return request.status;
}

/**
 * Returns the effective HealthRequest status accounting for code expiration.
 */
export function getEffectiveHealthRequestStatus(
  note: Pick<HealthRequest, 'status' | 'expiresAt'>,
  nowMs: number = Date.now(),
): HealthRequestStatus {
  if (note.status === 'active' && note.expiresAt && isTimestampExpired(note.expiresAt, nowMs)) {
    return 'expired';
  }
  return note.status;
}

/**
 * True only when consent is explicitly approved AND has not expired.
 */
export function isAccessRequestActive(
  request: Pick<AccessRequest, 'status' | 'expiresAt'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!request) return false;
  return getEffectiveAccessRequestStatus(request, nowMs) === 'approved';
}

export function canApproveAccessRequest(
  request: Pick<AccessRequest, 'status' | 'expiresAt'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!request) return false;
  return getEffectiveAccessRequestStatus(request, nowMs) === 'pending';
}

export function canDeclineAccessRequest(
  request: Pick<AccessRequest, 'status' | 'expiresAt'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!request) return false;
  return getEffectiveAccessRequestStatus(request, nowMs) === 'pending';
}

export function canRevokeAccessRequest(
  request: Pick<AccessRequest, 'status' | 'expiresAt'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!request) return false;
  const effective = getEffectiveAccessRequestStatus(request, nowMs);
  return effective === 'approved' || effective === 'pending';
}

export function isTerminalAccessRequestStatus(status: AccessRequestStatus): boolean {
  return TERMINAL_ACCESS_REQUEST_STATUSES.includes(status);
}

/**
 * Validates allowed state transitions for AccessRequest records.
 */
export function isAllowedAccessRequestTransition(
  from: AccessRequestStatus,
  to: AccessRequestStatus,
): boolean {
  if (from === to) return from === 'approved';
  switch (from) {
    case 'pending':
      return to === 'approved' || to === 'declined' || to === 'revoked' || to === 'expired';
    case 'approved':
      return to === 'revoked' || to === 'ended' || to === 'expired';
    case 'declined':
    case 'revoked':
    case 'ended':
    case 'expired':
      return false;
    default:
      return false;
  }
}

/**
 * Validates allowed state transitions for HealthRequest records.
 * Note: transitioning into 'active' always requires a matching valid unexpired access_code.
 */
export function isAllowedHealthRequestTransition(
  from: HealthRequestStatus,
  to: HealthRequestStatus,
): boolean {
  if (from === 'deleted') return false;
  if (from === to) return true;
  switch (from) {
    case 'draft':
      return to === 'active' || to === 'deleted';
    case 'active':
      return to === 'revoked' || to === 'expired' || to === 'deleted';
    case 'revoked':
    case 'expired':
      return to === 'active' || to === 'deleted';
    default:
      return false;
  }
}

export function getPatientRequestRoute(
  request: Pick<AccessRequest, 'id' | 'status' | 'expiresAt'>,
  nowMs: number = Date.now(),
): string {
  const effective = getEffectiveAccessRequestStatus(request, nowMs);
  if (effective === 'pending') {
    return `/patient/consent/${request.id}`;
  }
  return `/patient/success/${request.id}`;
}

export function getDoctorRequestRoute(
  request: Pick<AccessRequest, 'id' | 'tokenHash' | 'status' | 'expiresAt'>,
  nowMs: number = Date.now(),
): string {
  if (isAccessRequestActive(request, nowMs)) {
    return `/doctor/patient-note/${request.id}`;
  }
  return `/doctor/access-request/${request.tokenHash}`;
}

export function formatAccessRequestStatusLabel(status: AccessRequestStatus): string {
  switch (status) {
    case 'pending':
      return 'Awaiting consent';
    case 'approved':
      return 'Access active';
    case 'declined':
      return 'Declined';
    case 'revoked':
      return 'Revoked';
    case 'ended':
      return 'Ended by doctor';
    case 'expired':
      return 'Expired';
    default:
      return status;
  }
}
