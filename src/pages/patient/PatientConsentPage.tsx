import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { formatDuration } from '../../lib/audio';
import {
  canApproveAccessRequest,
  canDeclineAccessRequest,
  formatAccessRequestStatusLabel,
  getEffectiveAccessRequestStatus,
  isAccessRequestActive,
  isTerminalAccessRequestStatus,
} from '../../lib/consentState';
import {
  db,
  formatUserFriendlyError,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  approvePatientConsent,
  declinePatientConsent,
  mapAccessRequest,
} from '../../services/codewordService';
import type { AccessRequest } from '../../types/codeword';

export function PatientConsentPage() {
  const { id } = useParams<{ id: string }>();
  const { userProfile } = useAuth();
  const navigate = useNavigate();

  const [request, setRequest] = useState<AccessRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const effectiveStatus = request ? getEffectiveAccessRequestStatus(request, nowMs) : null;
  const shouldTick = Boolean(
    effectiveStatus && !isTerminalAccessRequestStatus(effectiveStatus),
  );

  useEffect(() => {
    if (!shouldTick) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [shouldTick]);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    const path = `access_requests/${id}`;
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'access_requests', id),
      (snap) => {
        if (snap.exists()) {
          setRequest(mapAccessRequest(snap.id, snap.data()));
        } else {
          setRequest(null);
        }
        setLoading(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, path);
        setError('Could not load live consent request updates.');
        setLoading(false);
      },
    );
    return unsub;
  }, [id]);

  const handleApprove = async () => {
    if (!request) return;
    if (!canApproveAccessRequest(request)) {
      setError('This consent request is no longer pending or has expired.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await approvePatientConsent({
        accessRequest: request,
        consentMethod: 'in_app_explicit',
        grantMinutes: userProfile?.defaultCodeExpiryMinutes || 30,
      });
      navigate(`/patient/success/${request.id}`, { replace: true });
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not approve access.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!request) return;
    if (!canDeclineAccessRequest(request)) {
      setError('This consent request is no longer pending or has expired.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await declinePatientConsent(request);
      navigate('/patient/requests', { replace: true });
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not decline access.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <span className="font-label text-label-lg text-light-on-surface-variant">
          Loading request...
        </span>
      </div>
    );
  }

  if (!request || !effectiveStatus) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <div className="max-w-sm w-full p-6 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-4">
          <h1 className="font-headline text-headline-md">Request not found</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {error || 'This access request does not exist or belongs to another account.'}
          </p>
          <Link
            to="/patient/requests"
            className="w-full inline-flex items-center justify-center px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
          >
            Back to requests
          </Link>
        </div>
      </div>
    );
  }

  const isPending = canApproveAccessRequest(request, nowMs);
  const isApprovedActive = isAccessRequestActive(request, nowMs);
  const isTerminal = isTerminalAccessRequestStatus(effectiveStatus);

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-lg">
          <header className="flex items-center justify-between gap-3">
            <Link to="/patient/requests" className="flex items-center gap-2 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-tangerine inline-block" aria-hidden="true" />
              <span className="font-display text-title-md text-cobalt">CODEWORD</span>
            </Link>
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${
                isApprovedActive
                  ? 'bg-success-container text-on-success-container'
                  : isTerminal
                    ? 'bg-error-container text-on-error-container'
                    : 'bg-warning-container text-on-warning-container'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isApprovedActive ? 'bg-success' : isTerminal ? 'bg-error' : 'bg-warning'
                }`}
                aria-hidden="true"
              />
              <span>
                {isPending ? 'Consent needed' : formatAccessRequestStatusLabel(effectiveStatus)}
              </span>
            </span>
          </header>

          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
              {isPending
                ? 'Your doctor wants to view your note.'
                : effectiveStatus === 'expired'
                  ? 'This access request expired.'
                  : isApprovedActive
                    ? 'Access is currently active.'
                    : 'This access request is closed.'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {isPending
                ? 'Confirm the clinic and doctor details below before releasing your note.'
                : effectiveStatus === 'expired'
                  ? 'No health details were shared. Generate a fresh CODEWORD if you still want to share your note.'
                  : isApprovedActive
                    ? 'Manage or revoke this doctor’s access at any time.'
                    : 'No clinician can view your note under this closed request.'}
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          {/* Requesting Doctor Identity Card */}
          <article className="p-gutter-lg rounded-md bg-light-surface-container-low border-2 border-light-primary flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  {request.doctorName}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {request.clinicName}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm shrink-0">
                <ShieldCheck className="w-4 h-4" />
                Verified
              </span>
            </div>

            <div className="h-px bg-light-outline-variant" />

            <div className="flex items-center justify-between text-light-on-surface-variant gap-2">
              <span className="font-label text-label-sm">Staff ID: {request.staffId}</span>
              <span className="font-code text-label-sm tabular-nums text-cobalt">
                {request.codewordDisplay}
              </span>
            </div>
          </article>

          {/* What Will Be Shared */}
          <section className="flex flex-col gap-2.5">
            <h3 className="font-label text-label-lg text-light-on-surface">What will be shared</h3>
            <ul className="flex flex-col gap-2 text-light-on-surface-variant">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" />
                <span className="font-body text-body-md">
                  Your written concern in your exact words
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" />
                <span className="font-body text-body-md">
                  Selected symptoms &amp; onset timeframe
                </span>
              </li>
              {request.hasVoiceNote && (
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" />
                  <span className="font-body text-body-md">
                    Optional voice recording ({formatDuration(request.voiceDurationSeconds)})
                  </span>
                </li>
              )}
            </ul>
          </section>
        </div>

        <footer className="flex flex-col gap-3 pt-gutter-sm">
          {isPending ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleApprove()}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep disabled:opacity-60"
              >
                <span>{busy ? 'Approving...' : 'Approve access'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecline()}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded bg-light-surface text-error border border-error/40 font-label text-label-lg transition-colors duration-state-change hover:bg-error-container disabled:opacity-60"
              >
                <span>Decline</span>
              </button>
            </>
          ) : (
            <Link
              to={isApprovedActive ? `/patient/success/${request.id}` : '/patient/requests'}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
            >
              <span>{isApprovedActive ? 'Manage active access' : 'Back to requests'}</span>
            </Link>
          )}
        </footer>
      </div>
    </div>
  );
}
