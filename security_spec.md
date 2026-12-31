# CODEWORD Security Specification & Data Invariants

## 1. Core Data Invariants

1. **Patient Ownership Isolation**: A `health_requests/{requestId}` document and its `voice_chunks` subcollection can only be created, updated, or deleted by the authenticated owner (`patientId == request.auth.uid`). Reading requires owner ownership or an active, unexpired doctor grant.
2. **Zero-Disclosure Token Lookup**: `access_codes/{tokenHash}` stores only the 64-char SHA-256 hex digest of a 256-bit cryptographically random token — never the raw token or medical content. Listing `access_codes` is restricted to `patientId == request.auth.uid`. Listing `code_lookups` is completely forbidden (`allow list: if false`). Existence checks (`resource == null`) are permitted only on those two 256-bit hash-keyed collections.
3. **Admin-Controlled Doctor Onboarding**: Users cannot self-assign `verificationStatus: 'approved'` in `doctor_profiles`. Only a verified administrator (a doc in `/admins/{uid}` or the existing bootstrap admin fallback pending `/admins/{uid}` seeding) can approve, reject, or suspend doctor profiles.
4. **Verified Doctor Identity Binding**: When an approved doctor creates an `access_requests` document, Firestore rules verify against `doctor_profiles/{uid}` that `doctorName`, `clinicName`, and `staffId` match the verified profile verbatim, `status` must be `'pending'`, and `expiresAt > request.time`.
5. **Unique Consent Grants & Active Pointer Check**: Each explicit patient consent approval atomically creates a unique `/request_grants/{grantId}` document, a `/consent_records/{consentId}` ledger entry, and updates `/active_doctor_grants/{requestId}_{doctorId}` to point at that `grantId`. A doctor can `get` a `health_requests/{requestId}` document or list/get its `voice_chunks` **only** when both the pointer AND the referenced unique grant exist with `active == true`, `revokedAt == null`, matching `doctorId`, and `expiresAt > request.time`.
6. **Non-Self-Approval & No Resurrection**: Doctors cannot create `request_grants`, `active_doctor_grants`, or `consent_records`, and cannot transition an `access_requests` document to `'approved'`. Terminal statuses (`declined`, `revoked`, `ended`, `expired`) cannot transition back to active states, and `deleted` notes cannot be resurrected.
7. **Server-Time Expiry Enforcement**: `access_requests` creation, consent approval (`isValidPendingApproval`), active `health_requests` activation (`existsAfter`/`getAfter` on unrevoked unexpired `access_codes`), doctor review/issue updates, and grant reads all compare `expiresAt > request.time`.
8. **Immediate Revocation & Safe Regeneration**: Revoking consent or regenerating a CODEWORD deactivates active `request_grants`, deactivates `active_doctor_grants`, marks pending/approved `access_requests` as `'revoked'`, and revokes obsolete `access_codes` and `code_lookups` so old QR codes cannot retain access.
9. **Immutable Scoped Audit Logs**: `access_logs` entries contain no health concern text or voice content, enforce `actorId == request.auth.uid`, `timestamp == request.time`, strict role-specific action allowlists, ownership/grant scoping, and reject all `update`/`delete` operations.
10. **Bounded Payloads & Media Limits**: Every document ID path variable is guarded by `isValidId()`, all strings enforce bounded lengths, all 20 symptom slots (`0..19`) are validated for string type and length `1..100`, and `voiceDurationSeconds` is capped at `120` seconds across client, service, and Firestore rules.

## 2. Adversarial Scenarios

| # | Attack Scenario | Collection | Expected Result |
|---|----------------|------------|-----------------|
| 1 | Unauthenticated read of patient note | `health_requests/{id}` | PERMISSION_DENIED |
| 2 | Doctor attempts to `list` all `health_requests` | `health_requests` | PERMISSION_DENIED |
| 3 | Doctor reads patient note with valid code but no consent grant | `health_requests/{id}` | PERMISSION_DENIED |
| 4 | Doctor reads patient note after `expiresAt <= request.time` | `health_requests/{id}` | PERMISSION_DENIED |
| 5 | Doctor reads note after pointer is active but referenced `request_grants/{grantId}` is revoked | `health_requests/{id}` | PERMISSION_DENIED |
| 6 | Patient attempts to self-approve doctor profile | `doctor_profiles/{uid}` | PERMISSION_DENIED |
| 7 | Doctor attempts to create `request_grants` or `active_doctor_grants` | `request_grants/{id}` | PERMISSION_DENIED |
| 8 | Approving an expired or already-declined `access_requests` doc | `access_requests/{id}` | PERMISSION_DENIED |
| 9 | Reactivating a `revoked`, `declined`, `ended`, or `expired` request | `access_requests/{id}` | PERMISSION_DENIED |
| 10 | Forging an audit log for another user's patientId or wrong role action | `access_logs/{id}` | PERMISSION_DENIED |
| 11 | Exceeding `voiceDurationSeconds > 120` or injecting non-string symptom at index 15 | `health_requests/{id}` | PERMISSION_DENIED |
| 12 | Activating `health_requests` without a valid unrevoked unexpired `access_codes` doc | `health_requests/{id}` | PERMISSION_DENIED |
