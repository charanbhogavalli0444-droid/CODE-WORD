import { ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DoctorShell } from '../../components/DoctorShell';
import { useAuth } from '../../contexts/AuthContext';
import { formatCountdown, formatDuration } from '../../lib/audio';
import {
  formatAccessRequestStatusLabel,
  getEffectiveAccessRequestStatus,
  isTerminalAccessRequestStatus,
  isTimestampExpired,
} from '../../lib/consentState';
import {
  db,
  formatUserFriendlyError,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  createDoctorAccessRequest,
  findExistingDoctorAccessRequest,
  lookupAccessCodeByHash,
  mapAccessRequest,
} from '../../services/codewordService';
import type { AccessCode, AccessRequest } from '../../types/codeword';

export function DoctorAccessRequestPage() {
  const { id } = useParams<{ id: string }>(); // tokenHash
  const { doctorProfile } = useAuth();

  const [accessCode, setAccessCode] = useState<AccessCode | null>(null);
  const [accessRequestId, setAccessRequestId] = useState<string | null>(null);
  const [accessRequest, setAccessRequest] = useState<AccessRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const effectiveStatus = accessRequest
    ? getEffectiveAccessRequestStatus(accessRequest, nowMs)
    : accessCode && isTimestampExpired(accessCode.expiresAt, nowMs)
      ? 'expired'
      : undefined;
  const codeExpired = accessCode ? isTimestampExpired(accessCode.expiresAt, nowMs) : false;
  const shouldTick = Boolean(
    accessCode &&
      !codeExpired &&
      (!effectiveStatus || !isTerminalAccessRequestStatus(effectiveStatus)),
  );

  useEffect(() => {
    if (!shouldTick) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [shouldTick]);

  useEffect(() => {
    let active = true;
    if (!id) return;
    setLoading(true);
    setError(null);
    setAccessRequestId(null);
    setAccessRequest(null);
    lookupAccessCodeByHash(id)
      .then((res) => {
        if (!active) return;
        if (res.status !== 'valid' || !res.accessCode) {
          setError(
            res.status === 'expired'
              ? 'This CODEWORD has expired.'
              : res.status === 'revoked'
                ? 'This CODEWORD was revoked by the patient.'
                : 'This CODEWORD could not be found.',
          );
          setAccessCode(null);
        } else {
          setAccessCode(res.accessCode);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserFriendlyError(err, 'Could not validate this CODEWORD.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  // Restore any existing access request for this doctor + code token across refreshes
  useEffect(() => {
    let active = true;
    if (!doctorProfile || !accessCode) return;
    findExistingDoctorAccessRequest({
      doctorId: doctorProfile.userId,
      requestId: accessCode.requestId,
      tokenHash: accessCode.tokenHash,
    })
      .then((existing) => {
        if (!active || !existing) return;
        setAccessRequest(existing);
        setAccessRequestId(existing.id);
      })
      .catch((err) => {
        if (!active) return;
        logFirestoreError(err, OperationType.LIST, 'access_requests');
      });
    return () => {
      active = false;
    };
  }, [doctorProfile, accessCode]);

  // Real-time consent status listener
  useEffect(() => {
    if (!accessRequestId) return;
    const path = `access_requests/${accessRequestId}`;
    const unsub = onSnapshot(
      doc(db, 'access_requests', accessRequestId),
      (snap) => {
        if (snap.exists()) {
          setAccessRequest(mapAccessRequest(snap.id, snap.data()));
        } else {
          setAccessRequest(null);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, path);
        setError('Lost live connection to consent updates. Refresh this page to check the latest status.');
      },
    );
    return unsub;
  }, [accessRequestId]);

  const handleRequestPermission = async () => {
    if (!doctorProfile || !accessCode) return;
    if (isTimestampExpired(accessCode.expiresAt)) {
      setError('This CODEWORD has expired. Ask the patient to regenerate a fresh code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const reqId = await createDoctorAccessRequest({
        doctor: doctorProfile,
        accessCode,
      });
      setAccessRequestId(reqId);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not send permission request.'));
    } finally {
      setBusy(false);
    }
  };

  const isTerminal = effectiveStatus ? isTerminalAccessRequestStatus(effectiveStatus) : false;

  return (
    <DoctorShell>
      <main className="flex-1 max-w-xl w-full mx-auto px-gutter-lg py-section flex flex-col justify-center gap-gutter-lg">
        <div>
          <Link
            to="/doctor/retrieve"
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-light-primary hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to code lookup</span>
          </Link>
        </div>

        {loading ? (
          <p className="font-body text-body-md text-light-on-surface-variant">
            Verifying CODEWORD...
          </p>
        ) : !accessCode ? (
          <div role="alert" className="p-gutter-xl rounded-md bg-error-container text-on-error-container flex flex-col gap-4">
            <h1 className="font-headline text-headline-md">CODEWORD unavailable</h1>
            <p className="font-body text-body-md">{error}</p>
            <Link
              to="/doctor/retrieve"
              className="self-start px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
            >
              Try another code
            </Link>
          </div>
        ) : (
          <article className="p-gutter-lg sm:p-gutter-xl rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-lg">
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  CODEWORD found
                </span>
                <h1 className="font-code text-code-lg-mobile sm:text-code-lg text-cobalt tabular-nums">
                  {accessCode.codewordDisplay}
                </h1>
              </div>

              <span
                role="status"
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${
                  effectiveStatus === 'approved'
                    ? 'bg-success-container text-on-success-container'
                    : isTerminal
                      ? 'bg-error-container text-on-error-container'
                      : 'bg-warning-container text-on-warning-container'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    effectiveStatus === 'approved'
                      ? 'bg-success'
                      : isTerminal
                        ? 'bg-error'
                        : 'bg-warning'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {effectiveStatus
                    ? formatAccessRequestStatusLabel(effectiveStatus)
                    : 'Consent required'}
                </span>
              </span>
            </header>

            {error && (
              <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
                {error}
              </div>
            )}

            <div className="p-4 rounded bg-light-surface border border-light-outline-variant flex items-start gap-3">
              <Lock className="w-5 h-5 text-cobalt shrink-0 mt-0.5" />
              <p className="font-body text-body-md text-light-on-surface text-pretty">
                {effectiveStatus === 'approved'
                  ? 'The patient approved your request. You can now open the private patient note.'
                  : effectiveStatus === 'declined'
                    ? 'The patient declined this access request. No health information was shared.'
                    : effectiveStatus === 'revoked'
                      ? 'The patient revoked access for this CODEWORD. No health details are available.'
                      : effectiveStatus === 'ended'
                        ? 'This consultation access session has been ended. Ask the patient for a new code if needed.'
                        : effectiveStatus === 'expired'
                          ? 'This CODEWORD or consent request has expired. Ask the patient to regenerate their code.'
                          : effectiveStatus === 'pending'
                            ? 'Waiting for the patient to approve this request on their device. This screen updates automatically.'
                            : 'Health concerns, symptoms, and audio are locked. Request permission below so the patient can approve sharing from their device.'}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 pt-1">
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-sm text-light-on-surface-variant">Contents</dt>
                <dd className="font-label text-label-lg text-light-on-surface">
                  {accessCode.hasVoiceNote
                    ? `Written note + Voice (${formatDuration(accessCode.voiceDurationSeconds)})`
                    : 'Written note'}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-sm text-light-on-surface-variant">
                  Code valid for
                </dt>
                <dd className="font-code text-code-md text-light-on-surface tabular-nums">
                  {codeExpired ? 'Expired' : formatCountdown(accessCode.expiresAt, nowMs)}
                </dd>
              </div>
            </dl>

            <footer className="flex flex-col gap-3 pt-2">
              {effectiveStatus === 'approved' && accessRequest ? (
                <Link
                  to={`/doctor/patient-note/${accessRequest.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-success text-on-success font-label text-label-lg hover:opacity-95"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Consent approved — Open patient note</span>
                </Link>
              ) : effectiveStatus === 'pending' ? (
                <button
                  type="button"
                  disabled
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg opacity-65"
                >
                  <span>Waiting for patient approval...</span>
                </button>
              ) : isTerminal ? (
                <Link
                  to="/doctor/retrieve"
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-surface border border-light-outline-variant text-light-on-surface font-label text-label-lg"
                >
                  <span>Return to code lookup</span>
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={busy || codeExpired}
                  onClick={() => void handleRequestPermission()}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep disabled:opacity-60"
                >
                  <span>{busy ? 'Sending request...' : 'Request patient permission'}</span>
                </button>
              )}
            </footer>
          </article>
        )}
      </main>
    </DoctorShell>
  );
}
