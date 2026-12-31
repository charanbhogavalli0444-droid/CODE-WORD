import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

function extractMatchBlock(collectionName: string): string {
  const start = rules.indexOf(`match /${collectionName}/`);
  if (start === -1) {
    throw new Error(`Missing match block for ${collectionName}`);
  }
  const rest = rules.slice(start);
  const nextMatch = rest.indexOf('\n    match /', 10);
  return nextMatch === -1 ? rest : rest.slice(0, nextMatch);
}

describe('Firestore security rules contract', () => {
  it('enforces default deny catch-all at bottom of ruleset', () => {
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('validates all 20 symptom slots (0..19) against type and length', () => {
    expect(rules).toContain('function isValidSymptomAt(listVal, idx)');
    for (let i = 0; i < 20; i += 1) {
      expect(rules).toContain(`isValidSymptomAt(listVal, ${i})`);
    }
  });

  it('enforces 120-second voice duration cap across all note/code/request schemas', () => {
    const matches = rules.match(/voiceDurationSeconds\s*<=\s*120/g) ?? [];
    expect(matches.length).toBeGreaterThanOrEqual(3);
  });

  it('double-checks active_doctor_grants pointer and unique request_grants doc in hasActiveDoctorGrant', () => {
    expect(rules).toContain('function hasActiveDoctorGrant(requestId)');
    expect(rules).toContain('/active_doctor_grants/');
    expect(rules).toContain('/request_grants/');
    expect(rules).toMatch(/\.data\.active == true/);
    expect(rules).toMatch(/\.data\.revokedAt == null/);
    expect(rules).toMatch(/\.data\.expiresAt > request\.time/);
    expect(rules).toMatch(/\.data\.doctorId == request\.auth\.uid/);
  });

  it('prevents resource == null probing on sensitive collections while keeping hash lookups safe', () => {
    for (const col of [
      'health_requests',
      'access_requests',
      'request_grants',
      'active_doctor_grants',
      'consent_records',
      'access_logs',
    ]) {
      expect(extractMatchBlock(col)).not.toContain('resource == null');
    }
    expect(extractMatchBlock('access_codes')).toContain('resource == null');
    expect(extractMatchBlock('code_lookups')).toContain('resource == null');
    expect(extractMatchBlock('code_lookups')).toContain('allow list: if false');
  });

  it('enforces expiry and atomic post-batch checks on approval and health_request activation', () => {
    expect(rules).toContain('function isValidPendingApproval(');
    expect(rules).toContain('existing().expiresAt > request.time');
    expect(rules).toContain("getAfter(/databases/$(database)/documents/access_requests/$(accessRequestId)).data.status == 'approved'");
    expect(extractMatchBlock('health_requests')).toContain('existsAfter(/databases/$(database)/documents/access_codes/');
    expect(extractMatchBlock('health_requests')).toContain("existing().status != 'deleted'");
    expect(extractMatchBlock('access_requests')).toContain('incoming().expiresAt > request.time');
  });

  it('enforces append-only, role-scoped ownership on access_logs and consent_records', () => {
    const auditBlock = extractMatchBlock('access_logs');
    expect(auditBlock).toContain('allow update, delete: if false');
    expect(auditBlock).toContain("incoming().actorRole == 'patient'");
    expect(auditBlock).toContain("incoming().actorRole == 'doctor'");
    expect(auditBlock).toContain("incoming().actorRole == 'admin'");
    expect(auditBlock).toContain('hasActiveDoctorGrant(incoming().requestId)');

    const consentBlock = extractMatchBlock('consent_records');
    expect(consentBlock).toContain('allow delete: if false');
    expect(consentBlock).toContain('isValidPendingApproval(');
  });

  it('blocks self-approval of doctor profiles and ensures unique re-grant IDs', () => {
    const doctorBlock = extractMatchBlock('doctor_profiles');
    expect(doctorBlock).toContain("incoming().verificationStatus == 'pending'");

    const pointerBlock = extractMatchBlock('active_doctor_grants');
    expect(pointerBlock).toContain('incoming().grantId != existing().grantId');
  });
});
