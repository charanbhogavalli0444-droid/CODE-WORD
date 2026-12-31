import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DoctorProfile, DraftNoteInput } from '../../src/types/codeword';

type StoreMap = Map<string, Record<string, unknown>>;
const store: StoreMap = new Map();
let seq = 0;

const { MockTimestamp } = vi.hoisted(() => {
  class HoistedTimestamp {
    seconds: number;
    nanoseconds: number;
    private readonly date: Date;

    constructor(date: Date) {
      this.date = date;
      this.seconds = Math.floor(date.getTime() / 1000);
      this.nanoseconds = 0;
    }

    toDate(): Date {
      return this.date;
    }

    static fromDate(d: Date): HoistedTimestamp {
      return new HoistedTimestamp(d);
    }

    static now(): HoistedTimestamp {
      return new HoistedTimestamp(new Date());
    }
  }
  return { MockTimestamp: HoistedTimestamp };
});

function makeTs(date: Date) {
  return new MockTimestamp(date);
}

function resolveVal(val: unknown): unknown {
  if (val && typeof val === 'object' && (val as { __serverTimestamp?: boolean }).__serverTimestamp) {
    return makeTs(new Date());
  }
  return val;
}

function makeSnap(path: string, data: Record<string, unknown> | undefined) {
  const parts = path.split('/');
  return {
    id: parts[parts.length - 1],
    ref: { path, id: parts[parts.length - 1] },
    exists: () => data !== undefined,
    data: () => (data ? { ...data } : undefined),
  };
}

vi.mock('../../src/lib/firebase', () => ({
  db: { __mockDb: true },
  auth: { currentUser: { uid: 'patient_e2e', email: 'patient@example.com' } },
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
  Timestamp: MockTimestamp,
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
  query: (
    col: { path: string },
    ...constraints: Array<{ __kind: string; field?: string; value?: unknown }>
  ) => ({
    __kind: 'query',
    path: col.path,
    constraints,
  }),
  getDoc: async (ref: { path: string }) => makeSnap(ref.path, store.get(ref.path)),
  getDocs: async (q: {
    path: string;
    constraints?: Array<{ __kind: string; field?: string; value?: unknown }>;
  }) => {
    const prefix = `${q.path}/`;
    const docs: ReturnType<typeof makeSnap>[] = [];
    for (const [key, data] of store.entries()) {
      if (!key.startsWith(prefix)) continue;
      if (key.slice(prefix.length).includes('/')) continue;
      let match = true;
      for (const c of q.constraints ?? []) {
        if (c.__kind === 'where' && c.field && data[c.field] !== c.value) {
          match = false;
          break;
        }
      }
      if (match) docs.push(makeSnap(key, data));
    }
    return { docs, empty: docs.length === 0, size: docs.length };
  },
  setDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) next[k] = resolveVal(v);
    store.set(ref.path, next);
  },
  updateDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
    const next = { ...(store.get(ref.path) ?? {}) };
    for (const [k, v] of Object.entries(data)) next[k] = resolveVal(v);
    store.set(ref.path, next);
  },
  deleteDoc: async (ref: { path: string }) => {
    store.delete(ref.path);
  },
  writeBatch: () => {
    const ops: Array<
      | { type: 'set'; path: string; data: Record<string, unknown> }
      | { type: 'update'; path: string; data: Record<string, unknown> }
      | { type: 'delete'; path: string }
    > = [];
    return {
      set(ref: { path: string }, data: Record<string, unknown>) {
        ops.push({ type: 'set', path: ref.path, data });
      },
      update(ref: { path: string }, data: Record<string, unknown>) {
        ops.push({ type: 'update', path: ref.path, data });
      },
      delete(ref: { path: string }) {
        ops.push({ type: 'delete', path: ref.path });
      },
      async commit() {
        for (const op of ops) {
          if (op.type === 'set') {
            const next: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(op.data)) next[k] = resolveVal(v);
            store.set(op.path, next);
          } else if (op.type === 'update') {
            const next = { ...(store.get(op.path) ?? {}) };
            for (const [k, v] of Object.entries(op.data)) next[k] = resolveVal(v);
            store.set(op.path, next);
          } else {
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
      seq += 1;
      return `${prefix}_e2e_${seq}`;
    },
  };
});

import {
  approvePatientConsent,
  createDoctorAccessRequest,
  createHealthNoteAndGenerateCode,
  deleteHealthRequestCompletely,
  endAccessByDoctor,
  fetchAuthorizedVoiceBlob,
  findExistingDoctorAccessRequest,
  getAccessRequestById,
  getHealthRequestById,
  getRequestGrant,
  issueAccessCodeForRequest,
  lookupAccessCodeByCodeword,
  lookupAccessCodeByToken,
  markNoteReviewedByDoctor,
  reportIssueByDoctor,
  revokeDoctorAccess,
  saveHealthNoteDraft,
} from '../../src/services/codewordService';
import {
  canApproveAccessRequest,
  getEffectiveAccessRequestStatus,
  isAccessRequestActive,
} from '../../src/lib/consentState';
import { extractTokenFromQrPayload } from '../../src/lib/crypto';

const doctor: DoctorProfile = {
  userId: 'doc_e2e',
  displayName: 'Dr. Ananya Rao',
  clinicName: 'Harbor Health Clinic',
  staffId: 'MD-9021',
  specialty: 'General Medicine',
  verificationStatus: 'approved',
  approvedBy: 'admin_1',
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('E2E patient-to-doctor CODEWORD lifecycle', () => {
  beforeEach(() => {
    store.clear();
    seq = 0;
    vi.clearAllMocks();
    vi.stubGlobal('window', { location: { origin: 'https://codeword.vercel.app' } });
  });

  it('completes draft -> voice -> QR -> request -> approve -> read -> end -> re-approve -> revoke -> regen -> delete', async () => {
    // 1. Patient saves initial draft with voice audio
    const audioBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const voiceBlob = new Blob([audioBytes], { type: 'audio/webm' });

    const draft1: DraftNoteInput = {
      communicationMethod: 'write',
      mainConcern: 'Having persistent sleep anxiety for two weeks.',
      symptoms: ['Anxiety', 'Poor sleep'],
      onsetDescription: '2 weeks ago',
      durationDescription: 'Most nights',
      faceToFaceNote: 'Please read this first before asking questions aloud.',
      additionalDetails: 'No new medications.',
      preferredLanguage: 'English',
      voiceBlob,
      voiceDurationSeconds: 14,
      voiceMimeType: 'audio/webm',
      includeVoice: true,
      existingVoiceChunkCount: 0,
      voiceDirty: true,
    };
    const draftId = await saveHealthNoteDraft('patient_e2e', draft1);
    expect(draftId).toBeTruthy();
    expect(store.has(`health_requests/${draftId}/voice_chunks/chunk_0`)).toBe(true);

    // 2. Patient edits text only (voiceDirty: false) -> voice chunks preserved
    await saveHealthNoteDraft('patient_e2e', {
      ...draft1,
      id: draftId,
      mainConcern: 'Having persistent sleep anxiety for nearly three weeks.',
      voiceBlob: null,
      existingVoiceChunkCount: 1,
      voiceDirty: false,
    });
    const savedDraft = await getHealthRequestById(draftId);
    expect(savedDraft?.hasVoiceNote).toBe(true);
    expect(savedDraft?.voiceChunkCount).toBe(1);
    expect(savedDraft?.mainConcern).toContain('three weeks');

    // 3. Patient generates CODEWORD & QR URL from the saved draft
    const session1 = await createHealthNoteAndGenerateCode({
      patientId: 'patient_e2e',
      draft: {
        ...draft1,
        id: draftId,
        mainConcern: savedDraft!.mainConcern,
        voiceBlob: null,
        existingVoiceChunkCount: 1,
        voiceDirty: false,
      },
      expiryMinutes: 30,
    });
    expect(session1.codewordDisplay).toMatch(/^CW-[A-Z0-9]{3}-[A-Z0-9]{3}$/);
    expect(session1.qrUrl).toContain('https://codeword.vercel.app/doctor/retrieve?t=');

    // 4. Doctor scans QR and confirms manual code lookup resolves to the same tokenHash
    const scannedToken = extractTokenFromQrPayload(session1.qrUrl);
    expect(scannedToken).toBeTruthy();
    const qrLookup = await lookupAccessCodeByToken(scannedToken!);
    const manualLookup = await lookupAccessCodeByCodeword(session1.codewordDisplay);
    expect(qrLookup.status).toBe('valid');
    expect(manualLookup.status).toBe('valid');
    expect(manualLookup.accessCode?.tokenHash).toBe(qrLookup.accessCode?.tokenHash);

    // 5. Doctor submits access request and simulates page refresh persistence
    const arId1 = await createDoctorAccessRequest({
      doctor,
      accessCode: qrLookup.accessCode!,
    });
    const restoredAfterRefresh = await findExistingDoctorAccessRequest({
      doctorId: doctor.userId,
      requestId: draftId,
      tokenHash: session1.tokenHash,
    });
    expect(restoredAfterRefresh?.id).toBe(arId1);
    expect(canApproveAccessRequest(restoredAfterRefresh!)).toBe(true);

    // 6. Patient approves consent -> unique grant & active pointer created
    await approvePatientConsent({
      accessRequest: restoredAfterRefresh!,
      grantMinutes: 30,
    });
    const grant1 = await getRequestGrant(draftId, doctor.userId);
    expect(grant1?.active).toBe(true);
    const firstPointer = store.get(`active_doctor_grants/${draftId}_${doctor.userId}`);
    const firstGrantId = firstPointer?.grantId as string;
    expect(firstGrantId).toBeTruthy();

    // 7. Doctor views note, downloads & reconstructs audio, marks reviewed, reports issue
    const approvedReq1 = await getAccessRequestById(arId1);
    expect(isAccessRequestActive(approvedReq1)).toBe(true);
    const loadedNote = await getHealthRequestById(draftId);
    expect(loadedNote?.mainConcern).toContain('three weeks');

    const rebuiltAudio = await fetchAuthorizedVoiceBlob(draftId, 'audio/webm');
    expect(rebuiltAudio).not.toBeNull();
    expect(Array.from(new Uint8Array(await rebuiltAudio!.arrayBuffer()))).toEqual(
      Array.from(audioBytes),
    );

    await markNoteReviewedByDoctor(approvedReq1!);
    await reportIssueByDoctor(approvedReq1!, 'Minor audio delay at start.');
    const afterReview = await getAccessRequestById(arId1);
    expect(afterReview?.reviewed).toBe(true);
    expect(afterReview?.issueReported).toBe('Minor audio delay at start.');

    // 8. Doctor ends access -> grant and pointer deactivated
    await endAccessByDoctor(afterReview!);
    const afterEnd = await getAccessRequestById(arId1);
    expect(getEffectiveAccessRequestStatus(afterEnd!)).toBe('ended');
    expect(store.get(`request_grants/${firstGrantId}`)?.active).toBe(false);
    expect(store.get(`active_doctor_grants/${draftId}_${doctor.userId}`)?.active).toBe(false);

    // 9. Doctor requests access again on the same code, patient approves with a NEW unique grantId
    const arId2 = await createDoctorAccessRequest({
      doctor,
      accessCode: qrLookup.accessCode!,
    });
    expect(arId2).not.toBe(arId1);
    const pendingReq2 = await getAccessRequestById(arId2);
    await approvePatientConsent({ accessRequest: pendingReq2!, grantMinutes: 30 });
    const secondGrantId = store.get(`active_doctor_grants/${draftId}_${doctor.userId}`)
      ?.grantId as string;
    expect(secondGrantId).toBeTruthy();
    expect(secondGrantId).not.toBe(firstGrantId);

    // 10. Patient revokes access -> locks request, grants, pointer, code, and lookup immediately
    const approvedReq2 = await getAccessRequestById(arId2);
    await revokeDoctorAccess(approvedReq2!);
    expect(store.get(`request_grants/${secondGrantId}`)?.active).toBe(false);
    expect(store.get(`active_doctor_grants/${draftId}_${doctor.userId}`)?.active).toBe(false);
    expect(store.get(`access_requests/${arId2}`)?.status).toBe('revoked');

    const oldLookupAfterRevoke = await lookupAccessCodeByToken(scannedToken!);
    expect(oldLookupAfterRevoke.status).toBe('revoked');

    // 11. Patient regenerates CODEWORD -> new QR works, old remains revoked
    const session2 = await issueAccessCodeForRequest({
      patientId: 'patient_e2e',
      requestId: draftId,
      hasVoiceNote: true,
      voiceDurationSeconds: 14,
      expiryMinutes: 30,
      isRegeneration: true,
      previousTokenHash: session1.tokenHash,
      previousCodewordDisplay: session1.codewordDisplay,
    });
    const newScannedToken = extractTokenFromQrPayload(session2.qrUrl);
    const newLookup = await lookupAccessCodeByToken(newScannedToken!);
    expect(newLookup.status).toBe('valid');
    expect((await lookupAccessCodeByToken(scannedToken!)).status).toBe('revoked');

    // 12. Patient permanently deletes the note -> cleans note, chunks, all codes, and all lookups
    const noteBeforeDelete = await getHealthRequestById(draftId);
    await deleteHealthRequestCompletely('patient_e2e', noteBeforeDelete!);
    expect(store.has(`health_requests/${draftId}`)).toBe(false);
    expect(store.has(`health_requests/${draftId}/voice_chunks/chunk_0`)).toBe(false);
    expect(store.has(`access_codes/${session1.tokenHash}`)).toBe(false);
    expect(store.has(`access_codes/${session2.tokenHash}`)).toBe(false);
  });
});
