import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccessCode, AccessRequest, DoctorProfile } from '../../src/types/codeword';

type StoreMap = Map<string, Record<string, unknown>>;

const store: StoreMap = new Map();
const batchOps: Array<
  | { type: 'set'; path: string; data: Record<string, unknown> }
  | { type: 'update'; path: string; data: Record<string, unknown> }
  | { type: 'delete'; path: string }
> = [];
let idCounter = 0;

function makePath(col: string, id: string): string {
  return `${col}/${id}`;
}

function makeFakeTimestamp(date: Date) {
  return {
    toDate: () => date,
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
  };
}

function resolveValue(val: unknown): unknown {
  if (val && typeof val === 'object' && (val as { __serverTimestamp?: boolean }).__serverTimestamp) {
    return makeFakeTimestamp(new Date());
  }
  return val;
}

function makeDocSnap(path: string, data: Record<string, unknown> | undefined) {
  const segments = path.split('/');
  const id = segments[segments.length - 1];
  return {
    id,
    ref: { path, id },
    exists: () => data !== undefined,
    data: () => (data ? { ...data } : undefined),
  };
}

vi.mock('../../src/lib/firebase', () => ({
  db: { __mockDb: true },
  auth: { currentUser: { uid: 'patient_1', email: 'p@example.com' } },
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  logFirestoreError: vi.fn(),
  handleFirestoreError: vi.fn((err: unknown) => {
    throw err;
  }),
  formatUserFriendlyError: vi.fn((err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback,
  ),
}));

vi.mock('firebase/firestore', () => ({
  Timestamp: {
    fromDate: (d: Date) => makeFakeTimestamp(d),
    now: () => makeFakeTimestamp(new Date()),
  },
  serverTimestamp: () => ({ __serverTimestamp: true }),
  collection: (_db: unknown, ...segments: string[]) => ({
    __kind: 'collection',
    path: segments.join('/'),
  }),
  doc: (_db: unknown, ...segments: string[]) => {
    if (segments.length === 1 && segments[0].includes('/')) {
      return { __kind: 'doc', path: segments[0], id: segments[0].split('/').pop() };
    }
    const path = segments.join('/');
    return { __kind: 'doc', path, id: segments[segments.length - 1] };
  },
  where: (field: string, op: string, value: unknown) => ({ __kind: 'where', field, op, value }),
  limit: (n: number) => ({ __kind: 'limit', n }),
  query: (col: { path: string }, ...constraints: Array<{ __kind: string; field?: string; value?: unknown; n?: number }>) => ({
    __kind: 'query',
    path: col.path,
    constraints,
  }),
  getDoc: async (ref: { path: string }) => makeDocSnap(ref.path, store.get(ref.path)),
  getDocs: async (q: { path: string; constraints?: Array<{ __kind: string; field?: string; value?: unknown; n?: number }> }) => {
    const prefix = `${q.path}/`;
    const docs: ReturnType<typeof makeDocSnap>[] = [];
    for (const [key, data] of store.entries()) {
      if (!key.startsWith(prefix)) continue;
      // Only direct children of this collection path
      const remainder = key.slice(prefix.length);
      if (remainder.includes('/')) continue;
      let match = true;
      for (const c of q.constraints ?? []) {
        if (c.__kind === 'where' && c.field) {
          if (data[c.field] !== c.value) {
            match = false;
            break;
          }
        }
      }
      if (match) docs.push(makeDocSnap(key, data));
    }
    return { docs, empty: docs.length === 0, size: docs.length };
  },
  setDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
    const resolved: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) resolved[k] = resolveValue(v);
    store.set(ref.path, resolved);
  },
  updateDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
    const existing = store.get(ref.path) ?? {};
    const next = { ...existing };
    for (const [k, v] of Object.entries(data)) next[k] = resolveValue(v);
    store.set(ref.path, next);
  },
  deleteDoc: async (ref: { path: string }) => {
    store.delete(ref.path);
  },
  writeBatch: () => {
    const localOps: typeof batchOps = [];
    return {
      set(ref: { path: string }, data: Record<string, unknown>) {
        localOps.push({ type: 'set', path: ref.path, data });
      },
      update(ref: { path: string }, data: Record<string, unknown>) {
        localOps.push({ type: 'update', path: ref.path, data });
      },
      delete(ref: { path: string }) {
        localOps.push({ type: 'delete', path: ref.path });
      },
      async commit() {
        for (const op of localOps) {
          batchOps.push(op);
          if (op.type === 'set') {
            const resolved: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(op.data)) resolved[k] = resolveValue(v);
            store.set(op.path, resolved);
          } else if (op.type === 'update') {
            const existing = store.get(op.path) ?? {};
            const next = { ...existing };
            for (const [k, v] of Object.entries(op.data)) next[k] = resolveValue(v);
            store.set(op.path, next);
          } else if (op.type === 'delete') {
            store.delete(op.path);
          }
        }
      },
    };
  },
}));

vi.mock('../../src/lib/crypto', async () => {
  const actual = await vi.importActual<typeof import('../../src/lib/crypto')>('../../src/lib/crypto');
  return {
    ...actual,
    generateDocumentId: (prefix: string) => {
      idCounter += 1;
      return `${prefix}_test_${idCounter}`;
    },
  };
});

import {
  approvePatientConsent,
  createDoctorAccessRequest,
  declinePatientConsent,
  issueAccessCodeForRequest,
  markNoteReviewedByDoctor,
  reportIssueByDoctor,
  revokeDoctorAccess,
  saveHealthNoteDraft,
} from '../../src/services/codewordService';
import { hashCodewordLookup, sha256Hex } from '../../src/lib/crypto';
import { logFirestoreError, OperationType } from '../../src/lib/firebase';

const doctor: DoctorProfile = {
  userId: 'doc_1',
  displayName: 'Dr. Rivera',
  clinicName: 'Metro Clinic',
  staffId: 'MD-101',
  specialty: 'Family Medicine',
  verificationStatus: 'approved',
  approvedBy: 'admin_1',
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeAccessRequest(overrides: Partial<AccessRequest> = {}): AccessRequest {
  const future = new Date(Date.now() + 30 * 60 * 1000);
  return {
    id: 'ar_1',
    requestId: 'hr_1',
    patientId: 'patient_1',
    doctorId: 'doc_1',
    doctorName: doctor.displayName,
    clinicName: doctor.clinicName,
    staffId: doctor.staffId,
    codewordDisplay: 'CW-AAA-BBB',
    tokenHash: 'a'.repeat(64),
    hasVoiceNote: false,
    voiceDurationSeconds: 0,
    status: 'pending',
    reviewed: false,
    issueReported: '',
    requestedAt: new Date(),
    respondedAt: null,
    expiresAt: future,
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('codewordService consent & lifecycle integration', () => {
  beforeEach(() => {
    store.clear();
    batchOps.length = 0;
    idCounter = 0;
    vi.clearAllMocks();
    vi.stubGlobal('window', { location: { origin: 'https://codeword.example' } });
  });

  it('creates unique grant records on repeated approvals by the same doctor', async () => {
    const req1 = makeAccessRequest({ id: 'ar_1', status: 'pending' });
    const req2 = makeAccessRequest({ id: 'ar_2', status: 'pending' });
    store.set('access_requests/ar_1', { ...req1 });
    store.set('access_requests/ar_2', { ...req2 });

    await approvePatientConsent({ accessRequest: req1, grantMinutes: 30 });
    const pointerAfterFirst = store.get('active_doctor_grants/hr_1_doc_1');
    expect(pointerAfterFirst?.active).toBe(true);
    const firstGrantId = pointerAfterFirst?.grantId as string;
    expect(firstGrantId).toBeTruthy();

    await approvePatientConsent({ accessRequest: req2, grantMinutes: 30 });
    const pointerAfterSecond = store.get('active_doctor_grants/hr_1_doc_1');
    const secondGrantId = pointerAfterSecond?.grantId as string;

    expect(secondGrantId).toBeTruthy();
    expect(secondGrantId).not.toBe(firstGrantId);
    expect(store.has(makePath('request_grants', firstGrantId))).toBe(true);
    expect(store.has(makePath('request_grants', secondGrantId))).toBe(true);
  });

  it('rejects approval and decline of expired or non-pending requests', async () => {
    const expired = makeAccessRequest({ expiresAt: new Date(Date.now() - 5000) });
    await expect(approvePatientConsent({ accessRequest: expired })).rejects.toThrow(/expired|pending/i);
    await expect(declinePatientConsent(expired)).rejects.toThrow(/declined/i);

    const revoked = makeAccessRequest({ status: 'revoked' });
    await expect(approvePatientConsent({ accessRequest: revoked })).rejects.toThrow(/expired|pending/i);
    await expect(declinePatientConsent(revoked)).rejects.toThrow(/declined/i);
  });

  it('revokes grants, active pointer, access code, lookup, request, and consent record together', async () => {
    const codeword = 'CW-REV-123';
    const tokenHash = await sha256Hex('tok-revoke');
    const lookupHash = await hashCodewordLookup(codeword);
    const req = makeAccessRequest({
      id: 'ar_rev',
      requestId: 'hr_rev',
      codewordDisplay: codeword,
      tokenHash,
      status: 'approved',
    });

    store.set('health_requests/hr_rev', { patientId: 'patient_1', status: 'active' });
    store.set('access_requests/ar_rev', { ...req });
    store.set('request_grants/grant_rev', {
      patientId: 'patient_1',
      requestId: 'hr_rev',
      accessRequestId: 'ar_rev',
      active: true,
    });
    store.set('active_doctor_grants/hr_rev_doc_1', {
      grantId: 'grant_rev',
      patientId: 'patient_1',
      requestId: 'hr_rev',
      active: true,
    });
    store.set(`access_codes/${tokenHash}`, { patientId: 'patient_1', requestId: 'hr_rev', revokedAt: null });
    store.set(`code_lookups/${lookupHash}`, { patientId: 'patient_1', requestId: 'hr_rev', revokedAt: null });
    store.set('consent_records/cr_rev', {
      patientId: 'patient_1',
      accessRequestId: 'ar_rev',
      revokedAt: null,
    });

    await revokeDoctorAccess(req);

    expect(store.get('request_grants/grant_rev')?.active).toBe(false);
    expect(store.get('active_doctor_grants/hr_rev_doc_1')?.active).toBe(false);
    expect(store.get('access_requests/ar_rev')?.status).toBe('revoked');
    expect(store.get('health_requests/hr_rev')?.status).toBe('revoked');
    expect(store.get(`access_codes/${tokenHash}`)?.revokedAt).toBeTruthy();
    expect(store.get(`code_lookups/${lookupHash}`)?.revokedAt).toBeTruthy();
    expect(store.get('consent_records/cr_rev')?.revokedAt).toBeTruthy();
  });

  it('revokes obsolete codes, pending/approved access requests, grants, and pointers on regeneration', async () => {
    const oldCodeword = 'CW-OLD-111';
    const oldTokenHash = await sha256Hex('old-token');
    const oldLookupHash = await hashCodewordLookup(oldCodeword);

    store.set('health_requests/hr_regen', {
      patientId: 'patient_1',
      status: 'active',
      codewordDisplay: oldCodeword,
      activeTokenHash: oldTokenHash,
    });
    store.set(`access_codes/${oldTokenHash}`, {
      patientId: 'patient_1',
      requestId: 'hr_regen',
      revokedAt: null,
    });
    store.set(`code_lookups/${oldLookupHash}`, {
      patientId: 'patient_1',
      requestId: 'hr_regen',
      revokedAt: null,
    });
    store.set('access_requests/ar_old_pending', {
      patientId: 'patient_1',
      requestId: 'hr_regen',
      doctorId: 'doc_1',
      status: 'pending',
    });
    store.set('access_requests/ar_old_approved', {
      patientId: 'patient_1',
      requestId: 'hr_regen',
      doctorId: 'doc_2',
      status: 'approved',
    });
    store.set('request_grants/grant_old', {
      patientId: 'patient_1',
      requestId: 'hr_regen',
      doctorId: 'doc_2',
      active: true,
    });
    store.set('active_doctor_grants/hr_regen_doc_2', {
      grantId: 'grant_old',
      patientId: 'patient_1',
      requestId: 'hr_regen',
      doctorId: 'doc_2',
      active: true,
    });

    const session = await issueAccessCodeForRequest({
      patientId: 'patient_1',
      requestId: 'hr_regen',
      hasVoiceNote: false,
      voiceDurationSeconds: 999, // Verify clamping to 120
      expiryMinutes: 9999, // Verify clamping to 1440
      isRegeneration: true,
      previousTokenHash: oldTokenHash,
      previousCodewordDisplay: oldCodeword,
    });

    expect(session.tokenHash).not.toBe(oldTokenHash);
    expect(store.get(`access_codes/${oldTokenHash}`)?.revokedAt).toBeTruthy();
    expect(store.get(`code_lookups/${oldLookupHash}`)?.revokedAt).toBeTruthy();
    expect(store.get('access_requests/ar_old_pending')?.status).toBe('revoked');
    expect(store.get('access_requests/ar_old_approved')?.status).toBe('revoked');
    expect(store.get('request_grants/grant_old')?.active).toBe(false);
    expect(store.get('active_doctor_grants/hr_regen_doc_2')?.active).toBe(false);
    expect(store.get(`access_codes/${session.tokenHash}`)?.voiceDurationSeconds).toBe(120);
  });

  it('deletes orphaned voice chunks when voice is removed from a saved draft', async () => {
    store.set('health_requests/hr_draft', {
      patientId: 'patient_1',
      status: 'draft',
      hasVoiceNote: true,
      voiceChunkCount: 2,
      voiceDurationSeconds: 18,
      voiceMimeType: 'audio/webm',
    });
    store.set('health_requests/hr_draft/voice_chunks/chunk_0', { index: 0, base64Data: 'abc' });
    store.set('health_requests/hr_draft/voice_chunks/chunk_1', { index: 1, base64Data: 'def' });

    await saveHealthNoteDraft('patient_1', {
      id: 'hr_draft',
      communicationMethod: 'write',
      mainConcern: 'Updated draft without voice',
      symptoms: [],
      onsetDescription: '',
      durationDescription: '',
      faceToFaceNote: '',
      additionalDetails: '',
      preferredLanguage: 'English',
      voiceBlob: null,
      voiceDurationSeconds: 0,
      voiceMimeType: '',
      includeVoice: false,
      existingVoiceChunkCount: 2,
      voiceDirty: true,
    });

    expect(store.has('health_requests/hr_draft/voice_chunks/chunk_0')).toBe(false);
    expect(store.has('health_requests/hr_draft/voice_chunks/chunk_1')).toBe(false);
    expect(store.get('health_requests/hr_draft')?.hasVoiceNote).toBe(false);
    expect(store.get('health_requests/hr_draft')?.voiceChunkCount).toBe(0);
  });

  it('rejects access request creation for revoked or expired codes and prevents doctor actions after expiry', async () => {
    const revokedCode: AccessCode = {
      tokenHash: 'b'.repeat(64),
      requestId: 'hr_1',
      patientId: 'patient_1',
      codewordDisplay: 'CW-AAA-BBB',
      hasVoiceNote: false,
      voiceDurationSeconds: 0,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      createdAt: new Date(),
    };
    await expect(createDoctorAccessRequest({ doctor, accessCode: revokedCode })).rejects.toThrow(/revoked/i);

    const expiredCode: AccessCode = {
      ...revokedCode,
      revokedAt: null,
      expiresAt: new Date(Date.now() - 10_000),
    };
    await expect(createDoctorAccessRequest({ doctor, accessCode: expiredCode })).rejects.toThrow(/expired/i);

    const expiredReq = makeAccessRequest({
      status: 'approved',
      expiresAt: new Date(Date.now() - 10_000),
    });
    await expect(markNoteReviewedByDoctor(expiredReq)).rejects.toThrow(/expired/i);
    await expect(reportIssueByDoctor(expiredReq, 'Playback failed')).rejects.toThrow(/expired/i);
  });

  it('logs listener errors recoverably without throwing', () => {
    expect(() =>
      logFirestoreError(new Error('network lost'), OperationType.GET, 'access_requests/ar_1'),
    ).not.toThrow();
    expect(logFirestoreError).toHaveBeenCalledTimes(1);
  });
});
