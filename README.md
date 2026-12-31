# CODEWORD

**Say it without saying it.**

CODEWORD is a private, consent-first communication tool that helps patients share sensitive health concerns with their doctor using a written note, structured symptoms, or a short voice recording—without having to explain the problem out loud at reception or in a crowded waiting room.

---

## The Real Problems

Getting medical help often fails before the examination even begins—not because doctors can't help, but because patients can't comfortably say what's wrong.

- **Public reception desks erase privacy.** Patients are routinely asked "What are you here for today?" in front of strangers, family members, or neighbors.
- **Embarrassment and stigma silence people.** Sensitive concerns—sexual health, mental health, abuse, urinary or bowel symptoms, skin conditions, anxiety, or reproductive issues—are hard to say aloud, even one-on-one.
- **Anxiety breaks down explanations.** Under time pressure or emotional stress, people forget key symptoms, downplay severity, or leave out the hardest part of the story.
- **People delay or avoid care altogether.** When speaking up feels overwhelming, many patients postpone visits until minor problems become serious or chronic.
- **Fear of being judged or overheard.** Patients who live in tight-knit communities or attend appointments with family often stay silent rather than risk exposure.
- **Verbal summaries lose nuance.** Paraphrasing a patient's concern through front-desk staff or rushed notes can distort what the patient actually experienced.

---

## Why This Is Important

Healthcare depends on honest, complete information. When communication feels unsafe, diagnosis is slower, treatment is worse, and people avoid clinics when they need help most.

CODEWORD lowers the barrier to starting the hardest conversation in healthcare:

- **Dignity first.** Nobody should have to whisper an intimate symptom across a reception counter to earn a doctor's attention.
- **Earlier care.** Making it easier to disclose uncomfortable symptoms helps patients seek help sooner instead of waiting out of fear or shame.
- **Better clinical clarity.** Doctors see the patient's exact, unedited words, selected symptoms, onset timeframe, and optional voice recording—nothing lost in translation.
- **Patient control at every step.** A code alone reveals zero medical information. Patients explicitly approve who sees their note, for how long, and can revoke access instantly.
- **No AI standing between patient and doctor.** CODEWORD does not diagnose, interpret, rewrite, or give automated medical advice. It preserves the patient's voice and gets out of the way so a real human consultation can begin.

---

## How It Works

### For Patients
1. **Sign in privately** and choose how to express your concern: free writing, guided questions, or a voice recording (up to 2 minutes).
2. **Save drafts or review** your exact words, symptoms, onset/duration, preferred language, and optional audio attachment.
3. **Generate a CODEWORD & QR code.** The app creates a human-friendly code (`CW-XXX-XXX`) and a scannable QR code backed by a cryptographically random 256-bit token (only its SHA-256 hash is stored in the database).
4. **Share only the code or QR** at the clinic—never your symptoms out loud.
5. **Approve or decline** when a verified doctor requests access. You see the doctor's name, clinic, and staff ID before releasing anything.
6. **Stay in control.** Track active access, regenerate your code (which immediately invalidates previous codes, requests, and grants), revoke access at any time, or delete your note permanently.

### For Doctors
1. **Apply & get verified.** Clinicians submit their clinic details and Staff/Medical Council ID. Unverified accounts cannot look up or request access to patient notes.
2. **Enter the CODEWORD or scan the QR** using the built-in camera scanner or manual entry. Zero health information appears during lookup.
3. **Request explicit patient consent.** The request updates in real time on both devices and survives page refreshes.
4. **Read the note once approved.** View the patient's exact wording, reported symptoms, onset/duration, face-to-face note, and optional authorized voice recording.
5. **Close the loop.** Mark the note reviewed, report an access issue while consent is active, or end access when the consultation finishes.

---

## Security & Privacy Design

CODEWORD enforces consent and privacy in **both** application logic and server-side Cloud Firestore security rules (`firestore.rules`):

- **Zero-disclosure lookup.** `access_codes` and `code_lookups` store SHA-256 hashes only—never raw tokens or medical text. Listing `code_lookups` is completely blocked, and listing `access_codes` is restricted to the owning patient.
- **Synchronous consent enforcement.** Each approval creates a unique `/request_grants/{grantId}` record, an append-only `/consent_records` entry, and an `/active_doctor_grants/{requestId}_{doctorId}` pointer. Doctor reads of a health note or its voice chunks succeed only when both the pointer and the unique grant are `active`, unrevoked, owned by that doctor, and unexpired (`expiresAt > request.time`).
- **No self-approval or resurrection.** Doctors cannot approve their own requests, create grants, or approve doctor profiles. Terminal statuses (`declined`, `revoked`, `ended`, `expired`) cannot transition back to active, and deleted notes cannot be restored.
- **Immediate revocation & safe regeneration.** Revoking consent or regenerating a code invalidates old codes, lookup hashes, pending/approved access requests, unique grants, and active pointers in the same workflow.
- **Scoped, immutable audit logs.** `access_logs` record minimal non-medical events (no symptom text or audio) with server timestamps, role-specific action allowlists, and no update/delete permissions.
- **Strict payload validation.** Document IDs, string lengths, all 20 symptom entries (`0..19`), and voice duration (`<= 120` seconds) are validated on both client and Firestore rules.

See [`security_spec.md`](./security_spec.md) and [`firebase-blueprint.json`](./firebase-blueprint.json) for full data invariants and schema documentation.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, React Router, Tailwind CSS v4, Lucide icons, Zod
- **QR & Media**: `qrcode` (generation & PNG export), `@zxing/browser` (camera scanning with lifecycle cleanup), browser `MediaRecorder` API (chunked audio storage up to 2 minutes / 900 KB)
- **Backend & Security**: Firebase Authentication (Google Sign-In), Cloud Firestore, `@firebase/eslint-plugin-security-rules`
- **Testing**: Vitest (unit, rules contract, and mocked service integration tests)

---

## Running Locally

```bash
npm install
npm run dev
```

The app runs on port `3000`. Configure Firebase in `firebase-applet-config.json` and review `.env.example` for environment variables.

> **QR Scanning Note:** When running on `localhost`, generated QR codes point to `http://localhost:3000/doctor/retrieve?t=...`, which a separate phone on another network cannot reach. Use an HTTPS deployed URL for cross-device QR scanning, camera access, and microphone permissions.

---

## Verification & Testing

Run the automated test suite:

```bash
npx vitest run
```

Lint Firestore security rules:

```bash
npx eslint firestore.rules
```

Type-check and build for production:

```bash
npm run lint
npm run build
```

---

## Deploy to Vercel

`vercel.json` is preconfigured for Vite SPA routing (so deep links like `/doctor/retrieve?t=...` and `/patient/consent/:id` do not 404 on refresh), camera/microphone self permissions, popup-safe COOP headers for Google Sign-In, and immutable asset caching.

1. Push this repository to GitHub (confirm `firebase-applet-config.json` is included or provide the Firebase config appropriately).
2. In Vercel, import the repository—build command (`npm run build`) and output directory (`dist`) are detected automatically from `vercel.json`.
3. Deploy the project.
4. **Required for Google Sign-In:** In **Firebase Console → Authentication → Settings → Authorized domains**, add your deployed Vercel domain (e.g., `your-app.vercel.app`) and any custom domain.

---

## Before Broad Clinical Rollout

1. **Test on real devices.** Verify camera QR scanning, microphone recording/playback, approval, expiry, revocation, and code regeneration across separate phones and desktops over HTTPS.
2. **Run Firestore Emulator tests.** Install a Java JDK and execute live rule simulations against `firestore.rules` with the Firebase Emulator Suite.
3. **Use `/admins/{uid}` exclusively.** Seed your administrator document under `/admins/{uid}` in Firestore and remove any temporary bootstrap admin email fallback before opening the app broadly.
4. **Review compliance requirements.** If deploying inside a regulated healthcare setting, verify regional data residency, retention policies, and clinical privacy requirements (e.g., HIPAA, GDPR, or local equivalents).
