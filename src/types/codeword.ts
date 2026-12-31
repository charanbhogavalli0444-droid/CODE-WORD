export type UserRole = 'patient' | 'doctor' | 'admin';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type CommunicationMethod = 'write' | 'voice' | 'guided';

export type HealthRequestStatus = 'draft' | 'active' | 'revoked' | 'expired' | 'deleted';

export type AccessRequestStatus = 'pending' | 'approved' | 'declined' | 'expired' | 'revoked' | 'ended';

export type ConsentMethod = 'in_app_explicit' | 'clinic_assisted_patient_verified';

export type AuditAction =
  | 'note_created'
  | 'code_generated'
  | 'code_regenerated'
  | 'code_lookup'
  | 'access_requested'
  | 'consent_approved'
  | 'consent_declined'
  | 'note_viewed'
  | 'voice_played'
  | 'note_reviewed'
  | 'access_ended'
  | 'access_revoked'
  | 'issue_reported'
  | 'note_deleted'
  | 'doctor_approved'
  | 'doctor_rejected'
  | 'doctor_suspended';

export interface UserProfile {
  authUserId: string;
  role: 'patient';
  displayName: string;
  preferredLanguage: string;
  defaultCodeExpiryMinutes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DoctorProfile {
  userId: string;
  displayName: string;
  clinicName: string;
  staffId: string;
  specialty: string;
  verificationStatus: VerificationStatus;
  approvedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface HealthRequest {
  id: string;
  patientId: string;
  mainConcern: string;
  symptoms: string[];
  onsetDescription: string;
  durationDescription: string;
  faceToFaceNote: string;
  additionalDetails: string;
  preferredLanguage: string;
  communicationMethod: CommunicationMethod;
  hasVoiceNote: boolean;
  voiceMimeType: string;
  voiceDurationSeconds: number;
  voiceChunkCount: number;
  status: HealthRequestStatus;
  codewordDisplay: string;
  activeTokenHash: string;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccessCode {
  tokenHash: string;
  requestId: string;
  patientId: string;
  codewordDisplay: string;
  hasVoiceNote: boolean;
  voiceDurationSeconds: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface AccessRequest {
  id: string;
  requestId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  clinicName: string;
  staffId: string;
  codewordDisplay: string;
  tokenHash: string;
  hasVoiceNote: boolean;
  voiceDurationSeconds: number;
  status: AccessRequestStatus;
  reviewed: boolean;
  issueReported: string;
  requestedAt: Date;
  respondedAt: Date | null;
  expiresAt: Date;
  updatedAt: Date;
}

export interface RequestGrant {
  id: string;
  requestId: string;
  patientId: string;
  doctorId: string;
  accessRequestId: string;
  active: boolean;
  expiresAt: Date;
  approvedAt: Date;
  revokedAt: Date | null;
  updatedAt: Date;
}

export interface ActiveDoctorGrant {
  id: string;
  grantId: string;
  requestId: string;
  patientId: string;
  doctorId: string;
  accessRequestId: string;
  active: boolean;
  expiresAt: Date;
  approvedAt: Date;
  revokedAt: Date | null;
  updatedAt: Date;
}

export interface ConsentRecord {
  id: string;
  accessRequestId: string;
  requestId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  clinicName: string;
  consentMethod: ConsentMethod;
  approvedAt: Date;
  revokedAt: Date | null;
}

export interface AccessLog {
  id: string;
  actorId: string;
  actorRole: UserRole;
  requestId: string;
  patientId: string;
  action: AuditAction;
  timestamp: Date;
}

export interface DraftNoteInput {
  id?: string;
  mainConcern: string;
  symptoms: string[];
  onsetDescription: string;
  durationDescription: string;
  faceToFaceNote: string;
  additionalDetails: string;
  preferredLanguage: string;
  communicationMethod: CommunicationMethod;
  voiceBlob: Blob | null;
  voiceMimeType: string;
  voiceDurationSeconds: number;
  includeVoice: boolean;
  existingVoiceChunkCount?: number;
  voiceDirty?: boolean;
}

export interface GeneratedCodeSession {
  requestId: string;
  codewordDisplay: string;
  tokenHash: string;
  rawToken: string;
  expiresAt: Date;
  qrUrl: string;
}
