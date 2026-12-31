import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  buildQrRetrievalUrl,
  generateCodewordDisplay,
  generateDocumentId,
  generateSecureToken,
  hashAccessToken,
  hashCodewordLookup,
} from '../lib/crypto';
import {
  MAX_VOICE_SECONDS,
  reconstructAudioBlobFromChunks,
  splitAudioBlobToChunks,
} from '../lib/audio';
import {
  canApproveAccessRequest,
  canDeclineAccessRequest,
  isAccessRequestActive,
} from '../lib/consentState';
import {
  db,
  handleFirestoreError,
  logFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  AccessCode,
  AccessLog,
  AccessRequest,
  AuditAction,
  ConsentMethod,
  ConsentRecord,
  DoctorProfile,
  DraftNoteInput,
  GeneratedCodeSession,
  HealthRequest,
  RequestGrant,
  UserProfile,
  UserRole,
  VerificationStatus,
} from '../types/codeword';

function toDate(val: unknown): Date {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') return new Date(val);
  return new Date();
}

function toNullableDate(val: unknown): Date | null {
  if (val === null || val === undefined) return null;
  return toDate(val);
}

function mapUserProfile(data: DocumentData): UserProfile {
  return {
    authUserId: String(data.authUserId ?? ''),
    role: 'patient',
    displayName: String(data.displayName ?? ''),
    preferredLanguage: String(data.preferredLanguage ?? 'English'),
    defaultCodeExpiryMinutes: Number(data.defaultCodeExpiryMinutes ?? 30),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapDoctorProfile(data: DocumentData): DoctorProfile {
  return {
    userId: String(data.userId ?? ''),
    displayName: String(data.displayName ?? ''),
    clinicName: String(data.clinicName ?? ''),
    staffId: String(data.staffId ?? ''),
    specialty: String(data.specialty ?? ''),
    verificationStatus: (data.verificationStatus as VerificationStatus) ?? 'pending',
    approvedBy: data.approvedBy ? String(data.approvedBy) : null,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapHealthRequest(id: string, data: DocumentData): HealthRequest {
  return {
    id,
    patientId: String(data.patientId ?? ''),
    mainConcern: String(data.mainConcern ?? ''),
    symptoms: Array.isArray(data.symptoms) ? data.symptoms.map(String) : [],
    onsetDescription: String(data.onsetDescription ?? ''),
    durationDescription: String(data.durationDescription ?? ''),
    faceToFaceNote: String(data.faceToFaceNote ?? ''),
    additionalDetails: String(data.additionalDetails ?? ''),
    preferredLanguage: String(data.preferredLanguage ?? 'English'),
    communicationMethod: (data.communicationMethod as HealthRequest['communicationMethod']) ?? 'write',
    hasVoiceNote: Boolean(data.hasVoiceNote),
    voiceMimeType: String(data.voiceMimeType ?? ''),
    voiceDurationSeconds: Number(data.voiceDurationSeconds ?? 0),
    voiceChunkCount: Number(data.voiceChunkCount ?? 0),
    status: (data.status as HealthRequest['status']) ?? 'draft',
    codewordDisplay: String(data.codewordDisplay ?? ''),
    activeTokenHash: String(data.activeTokenHash ?? ''),
    expiresAt: toNullableDate(data.expiresAt),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapAccessCode(data: DocumentData): AccessCode {
  return {
    tokenHash: String(data.tokenHash ?? ''),
    requestId: String(data.requestId ?? ''),
    patientId: String(data.patientId ?? ''),
    codewordDisplay: String(data.codewordDisplay ?? ''),
    hasVoiceNote: Boolean(data.hasVoiceNote),
    voiceDurationSeconds: Number(data.voiceDurationSeconds ?? 0),
    expiresAt: toDate(data.expiresAt),
    revokedAt: toNullableDate(data.revokedAt),
    createdAt: toDate(data.createdAt),
  };
}

export function mapAccessRequest(id: string, data: DocumentData): AccessRequest {
  return {
    id,
    requestId: String(data.requestId ?? ''),
    patientId: String(data.patientId ?? ''),
    doctorId: String(data.doctorId ?? ''),
    doctorName: String(data.doctorName ?? ''),
    clinicName: String(data.clinicName ?? ''),
    staffId: String(data.staffId ?? ''),
    codewordDisplay: String(data.codewordDisplay ?? ''),
    tokenHash: String(data.tokenHash ?? ''),
    hasVoiceNote: Boolean(data.hasVoiceNote),
    voiceDurationSeconds: Number(data.voiceDurationSeconds ?? 0),
    status: (data.status as AccessRequest['status']) ?? 'pending',
    reviewed: Boolean(data.reviewed),
    issueReported: String(data.issueReported ?? ''),
    requestedAt: toDate(data.requestedAt),
    respondedAt: toNullableDate(data.respondedAt),
    expiresAt: toDate(data.expiresAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapRequestGrant(id: string, data: DocumentData): RequestGrant {
  return {
    id,
    requestId: String(data.requestId ?? ''),
    patientId: String(data.patientId ?? ''),
    doctorId: String(data.doctorId ?? ''),
    accessRequestId: String(data.accessRequestId ?? ''),
    active: Boolean(data.active),
    expiresAt: toDate(data.expiresAt),
    approvedAt: toDate(data.approvedAt),
    revokedAt: toNullableDate(data.revokedAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapConsentRecord(id: string, data: DocumentData): ConsentRecord {
  return {
    id,
    accessRequestId: String(data.accessRequestId ?? ''),
    requestId: String(data.requestId ?? ''),
    patientId: String(data.patientId ?? ''),
    doctorId: String(data.doctorId ?? ''),
    doctorName: String(data.doctorName ?? ''),
    clinicName: String(data.clinicName ?? ''),
    consentMethod: (data.consentMethod as ConsentMethod) ?? 'in_app_explicit',
    approvedAt: toDate(data.approvedAt),
    revokedAt: toNullableDate(data.revokedAt),
  };
}

function mapAccessLog(id: string, data: DocumentData): AccessLog {
  return {
    id,
    actorId: String(data.actorId ?? ''),
    actorRole: (data.actorRole as UserRole) ?? 'patient',
    requestId: String(data.requestId ?? ''),
    patientId: String(data.patientId ?? ''),
    action: data.action as AuditAction,
    timestamp: toDate(data.timestamp),
  };
}

// ------------------------------------------------------------
// AUDIT LOGGING (Zero health content ever)
// ------------------------------------------------------------
export async function recordAuditLog(params: {
  actorId: string;
  actorRole: UserRole;
  requestId: string;
  patientId: string;
  action: AuditAction;
}): Promise<void> {
  const logId = generateDocumentId('log');
  const path = `access_logs/${logId}`;
  try {
    await setDoc(doc(db, 'access_logs', logId), {
      actorId: params.actorId,
      actorRole: params.actorRole,
      requestId: params.requestId,
      patientId: params.patientId,
      action: params.action,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Best-effort audit logger for view/playback events so a transient logging failure
 * never triggers an unhandled promise rejection or blocks viewing consented content.
 */
export async function recordAuditLogSafe(params: {
  actorId: string;
  actorRole: UserRole;
  requestId: string;
  patientId: string;
  action: AuditAction;
}): Promise<void> {
  const logId = generateDocumentId('log');
  const path = `access_logs/${logId}`;
  try {
    await setDoc(doc(db, 'access_logs', logId), {
      actorId: params.actorId,
      actorRole: params.actorRole,
      requestId: params.requestId,
      patientId: params.patientId,
      action: params.action,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, path);
  }
}

// ------------------------------------------------------------
// USER & DOCTOR PROFILES
// ------------------------------------------------------------
const inFlightEnsureUser = new Map<string, Promise<UserProfile>>();

export async function ensureUserProfile(
  uid: string,
  displayName: string,
): Promise<UserProfile> {
  const active = inFlightEnsureUser.get(uid);
  if (active) {
    return active;
  }

  const task = (async (): Promise<UserProfile> => {
    const path = `users/${uid}`;
    const ref = doc(db, 'users', uid);

    let exists = false;
    let existingData: DocumentData | undefined;
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      existingData = snap.data();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (exists && existingData) {
      return mapUserProfile(existingData);
    }

    const safeName = (displayName || 'Patient').trim().slice(0, 120) || 'Patient';
    try {
      await setDoc(ref, {
        authUserId: uid,
        role: 'patient',
        displayName: safeName,
        preferredLanguage: 'English',
        defaultCodeExpiryMinutes: 30,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    const now = new Date();
    return {
      authUserId: uid,
      role: 'patient',
      displayName: safeName,
      preferredLanguage: 'English',
      defaultCodeExpiryMinutes: 30,
      createdAt: now,
      updatedAt: now,
    };
  })();

  inFlightEnsureUser.set(uid, task);
  try {
    return await task;
  } finally {
    inFlightEnsureUser.delete(uid);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { displayName: string; preferredLanguage: string; defaultCodeExpiryMinutes: number },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 120),
      preferredLanguage: updates.preferredLanguage.trim().slice(0, 40),
      defaultCodeExpiryMinutes: updates.defaultCodeExpiryMinutes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getDoctorProfile(uid: string): Promise<DoctorProfile | null> {
  const path = `doctor_profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'doctor_profiles', uid));
    if (!snap.exists()) return null;
    return mapDoctorProfile(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitDoctorApplication(
  uid: string,
  payload: { displayName: string; clinicName: string; staffId: string; specialty: string },
): Promise<DoctorProfile> {
  const path = `doctor_profiles/${uid}`;
  try {
    const ref = doc(db, 'doctor_profiles', uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: payload.displayName.trim().slice(0, 120),
        clinicName: payload.clinicName.trim().slice(0, 160),
        staffId: payload.staffId.trim().slice(0, 40),
        specialty: payload.specialty.trim().slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        displayName: payload.displayName.trim().slice(0, 120),
        clinicName: payload.clinicName.trim().slice(0, 160),
        staffId: payload.staffId.trim().slice(0, 40),
        specialty: payload.specialty.trim().slice(0, 100),
        verificationStatus: 'pending',
        approvedBy: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    return mapDoctorProfile(fresh.data() ?? {});
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listDoctorProfilesForAdmin(): Promise<DoctorProfile[]> {
  const path = 'doctor_profiles';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDoctorProfile(d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setDoctorVerificationStatus(
  adminUid: string,
  doctorUserId: string,
  status: VerificationStatus,
): Promise<void> {
  const path = `doctor_profiles/${doctorUserId}`;
  try {
    await updateDoc(doc(db, 'doctor_profiles', doctorUserId), {
      verificationStatus: status,
      approvedBy: status === 'approved' ? adminUid : null,
      updatedAt: serverTimestamp(),
    });
    const action: AuditAction =
      status === 'approved'
        ? 'doctor_approved'
        : status === 'suspended'
          ? 'doctor_suspended'
          : 'doctor_rejected';
    await recordAuditLog({
      actorId: adminUid,
      actorRole: 'admin',
      requestId: doctorUserId,
      patientId: '',
      action,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------
// PATIENT: HEALTH REQUESTS, VOICE CHUNKS & CODE GENERATION
// ------------------------------------------------------------
export async function saveHealthNoteDraft(
  patientId: string,
  draft: DraftNoteInput,
): Promise<string> {
  const isExistingDraft = Boolean(draft.id && draft.id.trim().length > 0);
  const requestId = isExistingDraft ? draft.id!.trim() : generateDocumentId('hr');
  const path = `health_requests/${requestId}`;

  const hasNewBlob = Boolean(draft.includeVoice && draft.voiceBlob);
  const keepExistingVoice = Boolean(
    isExistingDraft &&
      draft.includeVoice &&
      !draft.voiceBlob &&
      (draft.existingVoiceChunkCount ?? 0) > 0,
  );
  const shouldUploadNewVoice = hasNewBlob && (draft.voiceDirty !== false || !isExistingDraft);
  const effectiveHasVoice = hasNewBlob || keepExistingVoice;

  const safeMainConcern = (draft.mainConcern.trim() || 'Voice recording shared privately by patient.').slice(0, 4000);
  const safeSymptoms = draft.symptoms
    .map((s) => s.trim().slice(0, 100))
    .filter((s) => s.length > 0)
    .slice(0, 20);
  const safeOnset = draft.onsetDescription.trim().slice(0, 500);
  const safeDuration = draft.durationDescription.trim().slice(0, 200);
  const safeFaceToFace = draft.faceToFaceNote.trim().slice(0, 2000);
  const safeAdditional = draft.additionalDetails.trim().slice(0, 2000);
  const safeLanguage = (draft.preferredLanguage.trim() || 'English').slice(0, 40);
  const safeVoiceMime = (effectiveHasVoice ? draft.voiceMimeType : '').trim().slice(0, 80);
  const safeVoiceDuration = effectiveHasVoice
    ? Math.max(0, Math.min(MAX_VOICE_SECONDS, Math.round(draft.voiceDurationSeconds)))
    : 0;

  const existingRef = doc(db, 'health_requests', requestId);
  let existingData: DocumentData | null = null;

  if (isExistingDraft) {
    try {
      const existingSnap = await getDoc(existingRef);
      if (existingSnap.exists()) {
        existingData = existingSnap.data();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const preserveChunkCount =
    existingData && effectiveHasVoice && !shouldUploadNewVoice
      ? Number(existingData.voiceChunkCount || 0)
      : 0;

  if (existingData) {
    try {
      await updateDoc(existingRef, {
        mainConcern: safeMainConcern,
        symptoms: safeSymptoms,
        onsetDescription: safeOnset,
        durationDescription: safeDuration,
        faceToFaceNote: safeFaceToFace,
        additionalDetails: safeAdditional,
        preferredLanguage: safeLanguage,
        communicationMethod: draft.communicationMethod,
        hasVoiceNote: effectiveHasVoice,
        voiceMimeType: safeVoiceMime || (effectiveHasVoice ? String(existingData.voiceMimeType || '') : ''),
        voiceDurationSeconds: effectiveHasVoice
          ? safeVoiceDuration || Number(existingData.voiceDurationSeconds || 0)
          : 0,
        voiceChunkCount: effectiveHasVoice
          ? shouldUploadNewVoice
            ? Number(existingData.voiceChunkCount || 0)
            : preserveChunkCount
          : 0,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(existingRef, {
        patientId,
        mainConcern: safeMainConcern,
        symptoms: safeSymptoms,
        onsetDescription: safeOnset,
        durationDescription: safeDuration,
        faceToFaceNote: safeFaceToFace,
        additionalDetails: safeAdditional,
        preferredLanguage: safeLanguage,
        communicationMethod: draft.communicationMethod,
        hasVoiceNote: hasNewBlob,
        voiceMimeType: safeVoiceMime,
        voiceDurationSeconds: hasNewBlob ? safeVoiceDuration : 0,
        voiceChunkCount: 0,
        status: 'draft',
        codewordDisplay: '',
        activeTokenHash: '',
        expiresAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const chunkCol = collection(db, 'health_requests', requestId, 'voice_chunks');

  // Remove orphaned voice chunks whenever voice is disabled/removed on an existing draft.
  if (existingData && !effectiveHasVoice && Number(existingData.voiceChunkCount || 0) > 0) {
    try {
      const oldChunks = await getDocs(query(chunkCol, limit(12)));
      for (const oldDoc of oldChunks.docs) {
        await deleteDoc(oldDoc.ref);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${path}/voice_chunks`);
    }
  }

  // Upload voice chunks only if a new blob is provided and marked dirty (or brand-new).
  if (shouldUploadNewVoice && draft.voiceBlob) {
    try {
      const chunks = await splitAudioBlobToChunks(draft.voiceBlob);
      const oldChunks = await getDocs(query(chunkCol, limit(12)));
      for (const oldDoc of oldChunks.docs) {
        await deleteDoc(oldDoc.ref);
      }
      for (let i = 0; i < chunks.length; i += 1) {
        const chunkId = `chunk_${i}`;
        await setDoc(doc(db, 'health_requests', requestId, 'voice_chunks', chunkId), {
          patientId,
          requestId,
          chunkIndex: i,
          totalChunks: chunks.length,
          mimeType: safeVoiceMime || 'audio/webm',
          dataBase64: chunks[i],
          createdAt: serverTimestamp(),
        });
      }
      await updateDoc(existingRef, {
        voiceChunkCount: chunks.length,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${path}/voice_chunks`);
    }
  }

  return requestId;
}

export async function createHealthNoteAndGenerateCode(params: {
  patientId: string;
  draft: DraftNoteInput;
  expiryMinutes: number;
}): Promise<GeneratedCodeSession> {
  const { patientId, draft, expiryMinutes } = params;
  const requestId = await saveHealthNoteDraft(patientId, draft);

  await recordAuditLogSafe({
    actorId: patientId,
    actorRole: 'patient',
    requestId,
    patientId,
    action: 'note_created',
  });

  const hasVoice = Boolean(
    (draft.includeVoice && draft.voiceBlob) ||
      (draft.includeVoice && (draft.existingVoiceChunkCount ?? 0) > 0),
  );
  const voiceDurationSeconds = hasVoice
    ? Math.max(0, Math.min(MAX_VOICE_SECONDS, Math.round(draft.voiceDurationSeconds)))
    : 0;

  const session = await issueAccessCodeForRequest({
    patientId,
    requestId,
    hasVoiceNote: hasVoice,
    voiceDurationSeconds,
    expiryMinutes,
    isRegeneration: false,
  });

  return session;
}

export async function issueAccessCodeForRequest(params: {
  patientId: string;
  requestId: string;
  hasVoiceNote: boolean;
  voiceDurationSeconds: number;
  expiryMinutes: number;
  isRegeneration?: boolean;
  previousTokenHash?: string;
  previousCodewordDisplay?: string;
}): Promise<GeneratedCodeSession> {
  const {
    patientId,
    requestId,
    hasVoiceNote,
    voiceDurationSeconds,
    expiryMinutes,
    isRegeneration = false,
    previousTokenHash,
    previousCodewordDisplay,
  } = params;

  const rawToken = generateSecureToken();
  const tokenHash = await hashAccessToken(rawToken);
  const codewordDisplay = generateCodewordDisplay();
  const lookupHash = await hashCodewordLookup(codewordDisplay);
  const expiresAt = new Date(Date.now() + Math.max(5, Math.min(1440, expiryMinutes)) * 60 * 1000);
  const expiresTimestamp = Timestamp.fromDate(expiresAt);
  const safeDuration = Math.max(0, Math.min(MAX_VOICE_SECONDS, Math.round(voiceDurationSeconds)));

  const path = `access_codes/${tokenHash}`;
  try {
    const batch = writeBatch(db);

    if (previousTokenHash && /^[a-f0-9]{64}$/.test(previousTokenHash)) {
      const prevCodeRef = doc(db, 'access_codes', previousTokenHash);
      const prevCodeSnap = await getDoc(prevCodeRef);
      if (prevCodeSnap.exists() && !prevCodeSnap.data().revokedAt) {
        batch.update(prevCodeRef, {
          revokedAt: serverTimestamp(),
        });
      }
    }
    if (previousCodewordDisplay) {
      const oldLookupHash = await hashCodewordLookup(previousCodewordDisplay);
      const oldLookupSnap = await getDoc(doc(db, 'code_lookups', oldLookupHash));
      if (oldLookupSnap.exists() && !oldLookupSnap.data().revokedAt) {
        batch.update(doc(db, 'code_lookups', oldLookupHash), {
          revokedAt: serverTimestamp(),
        });
      }
    }

    // Regenerating a CODEWORD immediately invalidates all pending/approved access requests
    // and active doctor grants issued under previous codes for this note.
    if (isRegeneration) {
      const reqsQ = query(
        collection(db, 'access_requests'),
        where('patientId', '==', patientId),
        where('requestId', '==', requestId),
        limit(50),
      );
      const reqsSnap = await getDocs(reqsQ);
      for (const reqDoc of reqsSnap.docs) {
        const status = reqDoc.data().status;
        if (status === 'pending' || status === 'approved') {
          batch.update(reqDoc.ref, {
            status: 'revoked',
            updatedAt: serverTimestamp(),
          });
        }
        const oldToken = String(reqDoc.data().tokenHash || '');
        if (/^[a-f0-9]{64}$/.test(oldToken) && oldToken !== previousTokenHash) {
          const oldCodeSnap = await getDoc(doc(db, 'access_codes', oldToken));
          if (oldCodeSnap.exists() && !oldCodeSnap.data().revokedAt) {
            batch.update(oldCodeSnap.ref, { revokedAt: serverTimestamp() });
          }
        }
      }

      const grantsQ = query(
        collection(db, 'request_grants'),
        where('patientId', '==', patientId),
        where('requestId', '==', requestId),
        limit(50),
      );
      const grantsSnap = await getDocs(grantsQ);
      for (const gDoc of grantsSnap.docs) {
        if (gDoc.data().active === true) {
          batch.update(gDoc.ref, {
            active: false,
            revokedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const pointersQ = query(
        collection(db, 'active_doctor_grants'),
        where('patientId', '==', patientId),
        where('requestId', '==', requestId),
        limit(50),
      );
      const pointersSnap = await getDocs(pointersQ);
      for (const pDoc of pointersSnap.docs) {
        if (pDoc.data().active === true) {
          batch.update(pDoc.ref, {
            active: false,
            revokedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    batch.set(doc(db, 'access_codes', tokenHash), {
      tokenHash,
      requestId,
      patientId,
      codewordDisplay,
      hasVoiceNote,
      voiceDurationSeconds: safeDuration,
      expiresAt: expiresTimestamp,
      revokedAt: null,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'code_lookups', lookupHash), {
      lookupHash,
      tokenHash,
      requestId,
      patientId,
      codewordDisplay,
      expiresAt: expiresTimestamp,
      revokedAt: null,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'health_requests', requestId), {
      status: 'active',
      codewordDisplay,
      activeTokenHash: tokenHash,
      expiresAt: expiresTimestamp,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    await recordAuditLogSafe({
      actorId: patientId,
      actorRole: 'patient',
      requestId,
      patientId,
      action: isRegeneration ? 'code_regenerated' : 'code_generated',
    });

    return {
      requestId,
      codewordDisplay,
      tokenHash,
      rawToken,
      expiresAt,
      qrUrl: buildQrRetrievalUrl(rawToken),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getHealthRequestById(requestId: string): Promise<HealthRequest | null> {
  const path = `health_requests/${requestId}`;
  try {
    const snap = await getDoc(doc(db, 'health_requests', requestId));
    if (!snap.exists()) return null;
    return mapHealthRequest(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listPatientHealthRequests(patientId: string): Promise<HealthRequest[]> {
  const path = 'health_requests';
  try {
    const q = query(
      collection(db, path),
      where('patientId', '==', patientId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapHealthRequest(d.id, d.data()))
      .filter((r) => r.status !== 'deleted')
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteHealthRequestCompletely(
  patientId: string,
  request: HealthRequest,
): Promise<void> {
  const path = `health_requests/${request.id}`;
  try {
    // Delete voice chunks first while parent exists
    const chunkCol = collection(db, 'health_requests', request.id, 'voice_chunks');
    const chunks = await getDocs(query(chunkCol, limit(12)));
    for (const c of chunks.docs) {
      await deleteDoc(c.ref);
    }

    // Revoke any active grants and pointers for this request
    const grantsQ = query(
      collection(db, 'request_grants'),
      where('patientId', '==', patientId),
      where('requestId', '==', request.id),
      limit(50),
    );
    const grantsSnap = await getDocs(grantsQ);
    for (const g of grantsSnap.docs) {
      if (g.data().active === true) {
        await updateDoc(g.ref, {
          active: false,
          revokedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const pointersQ = query(
      collection(db, 'active_doctor_grants'),
      where('patientId', '==', patientId),
      where('requestId', '==', request.id),
      limit(50),
    );
    const pointersSnap = await getDocs(pointersQ);
    for (const p of pointersSnap.docs) {
      if (p.data().active === true) {
        await updateDoc(p.ref, {
          active: false,
          revokedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Revoke active/pending access requests and delete obsolete codes/lookups tied to them
    const codesToDelete = new Set<string>();
    const lookupsToDelete = new Set<string>();
    if (request.activeTokenHash && /^[a-f0-9]{64}$/.test(request.activeTokenHash)) {
      codesToDelete.add(request.activeTokenHash);
    }
    if (request.codewordDisplay) {
      lookupsToDelete.add(request.codewordDisplay);
    }

    const accessReqQ = query(
      collection(db, 'access_requests'),
      where('patientId', '==', patientId),
      where('requestId', '==', request.id),
      limit(50),
    );
    const accessReqSnap = await getDocs(accessReqQ);
    for (const arDoc of accessReqSnap.docs) {
      const arData = arDoc.data();
      if (arData.status === 'pending' || arData.status === 'approved') {
        await updateDoc(arDoc.ref, {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      }
      if (typeof arData.tokenHash === 'string' && /^[a-f0-9]{64}$/.test(arData.tokenHash)) {
        codesToDelete.add(arData.tokenHash);
      }
      if (typeof arData.codewordDisplay === 'string' && arData.codewordDisplay) {
        lookupsToDelete.add(arData.codewordDisplay);
      }
    }

    for (const tokenHash of codesToDelete) {
      const codeRef = doc(db, 'access_codes', tokenHash);
      const codeSnap = await getDoc(codeRef);
      if (codeSnap.exists()) {
        await deleteDoc(codeRef);
      }
    }
    for (const codeDisplay of lookupsToDelete) {
      const lookupHash = await hashCodewordLookup(codeDisplay);
      const lookupRef = doc(db, 'code_lookups', lookupHash);
      const lookupSnap = await getDoc(lookupRef);
      if (lookupSnap.exists()) {
        await deleteDoc(lookupRef);
      }
    }

    await deleteDoc(doc(db, 'health_requests', request.id));
    await recordAuditLogSafe({
      actorId: patientId,
      actorRole: 'patient',
      requestId: request.id,
      patientId,
      action: 'note_deleted',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAuthorizedVoiceBlob(
  requestId: string,
  mimeType: string,
): Promise<Blob | null> {
  const path = `health_requests/${requestId}/voice_chunks`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(12)));
    if (snap.empty) return null;
    const chunks = snap.docs.map((d) => ({
      chunkIndex: Number(d.data().chunkIndex ?? 0),
      dataBase64: String(d.data().dataBase64 ?? ''),
    }));
    return reconstructAudioBlobFromChunks(chunks, mimeType);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------
// DOCTOR: ZERO-DISCLOSURE CODE LOOKUP & ACCESS REQUESTS
// ------------------------------------------------------------
export interface LookupOutcome {
  status: 'valid' | 'not_found' | 'expired' | 'revoked';
  accessCode?: AccessCode;
}

export async function lookupAccessCodeByToken(rawToken: string): Promise<LookupOutcome> {
  const tokenHash = await hashAccessToken(rawToken);
  return lookupAccessCodeByHash(tokenHash);
}

export async function lookupAccessCodeByCodeword(codeword: string): Promise<LookupOutcome> {
  const lookupHash = await hashCodewordLookup(codeword);
  const path = `code_lookups/${lookupHash}`;
  try {
    const lookupSnap = await getDoc(doc(db, 'code_lookups', lookupHash));
    if (!lookupSnap.exists()) return { status: 'not_found' };
    const data = lookupSnap.data();
    if (data.revokedAt) return { status: 'revoked' };
    const expiresAt = toDate(data.expiresAt);
    if (expiresAt.getTime() <= Date.now()) return { status: 'expired' };
    return lookupAccessCodeByHash(String(data.tokenHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupAccessCodeByHash(tokenHash: string): Promise<LookupOutcome> {
  const path = `access_codes/${tokenHash}`;
  try {
    const snap = await getDoc(doc(db, 'access_codes', tokenHash));
    if (!snap.exists()) return { status: 'not_found' };
    const code = mapAccessCode(snap.data());
    if (code.revokedAt) return { status: 'revoked', accessCode: code };
    if (code.expiresAt.getTime() <= Date.now()) return { status: 'expired', accessCode: code };
    return { status: 'valid', accessCode: code };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function findExistingDoctorAccessRequest(params: {
  doctorId: string;
  requestId: string;
  tokenHash: string;
}): Promise<AccessRequest | null> {
  const { doctorId, requestId, tokenHash } = params;
  const path = 'access_requests';
  try {
    const existingQ = query(
      collection(db, path),
      where('doctorId', '==', doctorId),
      where('requestId', '==', requestId),
      limit(20),
    );
    const existingSnap = await getDocs(existingQ);
    const matches = existingSnap.docs
      .map((d) => mapAccessRequest(d.id, d.data()))
      .filter((r) => r.tokenHash === tokenHash)
      .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
    return matches[0] ?? null;
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, path);
    return null;
  }
}

export async function createDoctorAccessRequest(params: {
  doctor: DoctorProfile;
  accessCode: AccessCode;
}): Promise<string> {
  const { doctor, accessCode } = params;
  if (accessCode.revokedAt) {
    throw new Error('This CODEWORD was revoked by the patient.');
  }
  if (accessCode.expiresAt.getTime() <= Date.now()) {
    throw new Error('This CODEWORD has expired. Ask the patient to generate a new code.');
  }

  const accessRequestId = generateDocumentId('ar');
  const path = `access_requests/${accessRequestId}`;

  try {
    // Reuse an existing pending or unexpired approved request for this exact code token.
    const existingQ = query(
      collection(db, 'access_requests'),
      where('doctorId', '==', doctor.userId),
      where('requestId', '==', accessCode.requestId),
      limit(20),
    );
    const existingSnap = await getDocs(existingQ);
    const nowMs = Date.now();
    const activeExisting = existingSnap.docs.find((d) => {
      const data = d.data();
      if (data.tokenHash !== accessCode.tokenHash) return false;
      const st = data.status;
      const exp = toDate(data.expiresAt).getTime();
      return (st === 'pending' || st === 'approved') && exp > nowMs;
    });
    if (activeExisting) {
      return activeExisting.id;
    }

    const safeDuration = Math.max(0, Math.min(MAX_VOICE_SECONDS, Math.round(accessCode.voiceDurationSeconds)));
    await setDoc(doc(db, 'access_requests', accessRequestId), {
      requestId: accessCode.requestId,
      patientId: accessCode.patientId,
      doctorId: doctor.userId,
      doctorName: doctor.displayName,
      clinicName: doctor.clinicName,
      staffId: doctor.staffId,
      codewordDisplay: accessCode.codewordDisplay,
      tokenHash: accessCode.tokenHash,
      hasVoiceNote: accessCode.hasVoiceNote,
      voiceDurationSeconds: safeDuration,
      status: 'pending',
      reviewed: false,
      issueReported: '',
      requestedAt: serverTimestamp(),
      respondedAt: null,
      expiresAt: Timestamp.fromDate(accessCode.expiresAt),
      updatedAt: serverTimestamp(),
    });

    await recordAuditLogSafe({
      actorId: doctor.userId,
      actorRole: 'doctor',
      requestId: accessCode.requestId,
      patientId: accessCode.patientId,
      action: 'access_requested',
    });

    return accessRequestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getAccessRequestById(accessRequestId: string): Promise<AccessRequest | null> {
  const path = `access_requests/${accessRequestId}`;
  try {
    const snap = await getDoc(doc(db, 'access_requests', accessRequestId));
    if (!snap.exists()) return null;
    return mapAccessRequest(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listPatientAccessRequests(patientId: string): Promise<AccessRequest[]> {
  const path = 'access_requests';
  try {
    const q = query(
      collection(db, path),
      where('patientId', '==', patientId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAccessRequest(d.id, d.data()))
      .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listDoctorAccessRequests(doctorId: string): Promise<AccessRequest[]> {
  const path = 'access_requests';
  try {
    const q = query(
      collection(db, path),
      where('doctorId', '==', doctorId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAccessRequest(d.id, d.data()))
      .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------
// PATIENT: CONSENT APPROVAL, DECLINE & REVOCATION
// ------------------------------------------------------------
export async function approvePatientConsent(params: {
  accessRequest: AccessRequest;
  consentMethod?: ConsentMethod;
  grantMinutes?: number;
}): Promise<string> {
  const { accessRequest, consentMethod = 'in_app_explicit', grantMinutes = 30 } = params;
  if (!canApproveAccessRequest(accessRequest)) {
    throw new Error('This access request is no longer pending or has already expired.');
  }

  // Unique grant record per explicit approval so repeated approvals by the same doctor always succeed.
  const grantId = generateDocumentId('grant');
  const pointerId = `${accessRequest.requestId}_${accessRequest.doctorId}`;
  const consentId = generateDocumentId('cr');
  const expiresAt = new Date(Date.now() + Math.max(5, Math.min(1440, grantMinutes)) * 60 * 1000);
  const expiresTs = Timestamp.fromDate(expiresAt);

  const path = `access_requests/${accessRequest.id}`;
  try {
    const batch = writeBatch(db);

    batch.update(doc(db, 'access_requests', accessRequest.id), {
      status: 'approved',
      respondedAt: serverTimestamp(),
      expiresAt: expiresTs,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'request_grants', grantId), {
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      doctorId: accessRequest.doctorId,
      accessRequestId: accessRequest.id,
      active: true,
      expiresAt: expiresTs,
      approvedAt: serverTimestamp(),
      revokedAt: null,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'active_doctor_grants', pointerId), {
      grantId,
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      doctorId: accessRequest.doctorId,
      accessRequestId: accessRequest.id,
      active: true,
      expiresAt: expiresTs,
      approvedAt: serverTimestamp(),
      revokedAt: null,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'consent_records', consentId), {
      accessRequestId: accessRequest.id,
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      doctorId: accessRequest.doctorId,
      doctorName: accessRequest.doctorName,
      clinicName: accessRequest.clinicName,
      consentMethod,
      approvedAt: serverTimestamp(),
      revokedAt: null,
    });

    await batch.commit();

    await recordAuditLogSafe({
      actorId: accessRequest.patientId,
      actorRole: 'patient',
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      action: 'consent_approved',
    });

    return consentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function declinePatientConsent(accessRequest: AccessRequest): Promise<void> {
  if (!canDeclineAccessRequest(accessRequest)) {
    throw new Error('This access request can no longer be declined.');
  }
  const path = `access_requests/${accessRequest.id}`;
  try {
    await updateDoc(doc(db, 'access_requests', accessRequest.id), {
      status: 'declined',
      respondedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLogSafe({
      actorId: accessRequest.patientId,
      actorRole: 'patient',
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      action: 'consent_declined',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeDoctorAccess(accessRequest: AccessRequest): Promise<void> {
  const pointerId = `${accessRequest.requestId}_${accessRequest.doctorId}`;
  const path = `active_doctor_grants/${pointerId}`;
  try {
    const batch = writeBatch(db);

    // Deactivate all active unique grants for this access request
    const grantsQ = query(
      collection(db, 'request_grants'),
      where('patientId', '==', accessRequest.patientId),
      where('requestId', '==', accessRequest.requestId),
      limit(50),
    );
    const grantsSnap = await getDocs(grantsQ);
    for (const gDoc of grantsSnap.docs) {
      if (gDoc.data().active === true && gDoc.data().accessRequestId === accessRequest.id) {
        batch.update(gDoc.ref, {
          active: false,
          revokedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Deactivate the per-pair active pointer if it points to an active grant
    const pointerRef = doc(db, 'active_doctor_grants', pointerId);
    const pointerSnap = await getDoc(pointerRef);
    if (pointerSnap.exists() && pointerSnap.data().active === true) {
      batch.update(pointerRef, {
        active: false,
        revokedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (accessRequest.status === 'pending' || accessRequest.status === 'approved') {
      batch.update(doc(db, 'access_requests', accessRequest.id), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
    }

    // Also revoke the code so it can't be reused
    const codeRef = doc(db, 'access_codes', accessRequest.tokenHash);
    const codeSnap = await getDoc(codeRef);
    if (codeSnap.exists() && !codeSnap.data().revokedAt) {
      batch.update(codeRef, {
        revokedAt: serverTimestamp(),
      });
    }

    const lookupHash = await hashCodewordLookup(accessRequest.codewordDisplay);
    const lookupRef = doc(db, 'code_lookups', lookupHash);
    const lookupSnap = await getDoc(lookupRef);
    if (lookupSnap.exists() && !lookupSnap.data().revokedAt) {
      batch.update(lookupRef, {
        revokedAt: serverTimestamp(),
      });
    }

    // Update health request status to revoked
    batch.update(doc(db, 'health_requests', accessRequest.requestId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Update consent record revocation timestamp if found
    const consentQ = query(
      collection(db, 'consent_records'),
      where('patientId', '==', accessRequest.patientId),
      where('accessRequestId', '==', accessRequest.id),
      limit(5),
    );
    const consentSnap = await getDocs(consentQ);
    for (const cDoc of consentSnap.docs) {
      if (!cDoc.data().revokedAt) {
        await updateDoc(cDoc.ref, { revokedAt: serverTimestamp() });
      }
    }

    await recordAuditLogSafe({
      actorId: accessRequest.patientId,
      actorRole: 'patient',
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      action: 'access_revoked',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getRequestGrant(
  requestId: string,
  doctorId: string,
): Promise<RequestGrant | null> {
  const pointerId = `${requestId}_${doctorId}`;
  const path = `active_doctor_grants/${pointerId}`;
  try {
    const snap = await getDoc(doc(db, 'active_doctor_grants', pointerId));
    if (!snap.exists()) return null;
    return mapRequestGrant(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ------------------------------------------------------------
// DOCTOR: MARK REVIEWED, END ACCESS, REPORT ISSUE
// ------------------------------------------------------------
export async function markNoteReviewedByDoctor(accessRequest: AccessRequest): Promise<void> {
  if (!isAccessRequestActive(accessRequest)) {
    throw new Error('Access has expired or is no longer active.');
  }
  const path = `access_requests/${accessRequest.id}`;
  try {
    await updateDoc(doc(db, 'access_requests', accessRequest.id), {
      reviewed: true,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLogSafe({
      actorId: accessRequest.doctorId,
      actorRole: 'doctor',
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      action: 'note_reviewed',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reportIssueByDoctor(
  accessRequest: AccessRequest,
  issueText: string,
): Promise<void> {
  if (!isAccessRequestActive(accessRequest)) {
    throw new Error('Access has expired or is no longer active.');
  }
  const path = `access_requests/${accessRequest.id}`;
  try {
    await updateDoc(doc(db, 'access_requests', accessRequest.id), {
      issueReported: issueText.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLogSafe({
      actorId: accessRequest.doctorId,
      actorRole: 'doctor',
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      action: 'issue_reported',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endAccessByDoctor(accessRequest: AccessRequest): Promise<void> {
  const pointerId = `${accessRequest.requestId}_${accessRequest.doctorId}`;
  const path = `active_doctor_grants/${pointerId}`;
  try {
    const batch = writeBatch(db);
    const pointerRef = doc(db, 'active_doctor_grants', pointerId);
    const pointerSnap = await getDoc(pointerRef);
    if (pointerSnap.exists()) {
      const pData = pointerSnap.data();
      if (pData.active === true) {
        batch.update(pointerRef, {
          active: false,
          revokedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (typeof pData.grantId === 'string' && pData.grantId) {
        const grantRef = doc(db, 'request_grants', pData.grantId);
        const grantSnap = await getDoc(grantRef);
        if (grantSnap.exists() && grantSnap.data().active === true) {
          batch.update(grantRef, {
            active: false,
            revokedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    if (accessRequest.status === 'approved') {
      batch.update(doc(db, 'access_requests', accessRequest.id), {
        status: 'ended',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await recordAuditLogSafe({
      actorId: accessRequest.doctorId,
      actorRole: 'doctor',
      requestId: accessRequest.requestId,
      patientId: accessRequest.patientId,
      action: 'access_ended',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listConsentRecordsForPatient(patientId: string): Promise<ConsentRecord[]> {
  const path = 'consent_records';
  try {
    const q = query(
      collection(db, path),
      where('patientId', '==', patientId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapConsentRecord(d.id, d.data()))
      .sort((a, b) => b.approvedAt.getTime() - a.approvedAt.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAuditLogsForAdmin(): Promise<AccessLog[]> {
  const path = 'access_logs';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAccessLog(d.id, d.data()))
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listPatientAuditLogs(patientId: string): Promise<AccessLog[]> {
  const path = 'access_logs';
  try {
    const q = query(
      collection(db, path),
      where('patientId', '==', patientId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAccessLog(d.id, d.data()))
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
