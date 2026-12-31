import { Ban, CheckCircle2, Clock } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatCountdown } from '../../lib/audio';
import {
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
import { mapAccessRequest, revokeDoctorAccess } from '../../services/codewordService';
import type { AccessRequest } from '../../types/codeword';

export function PatientSuccessPage() {
  const { id } = useParams<{ id: string }>();
  const [request, setRequest] = useState<AccessRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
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
        setError('Could not load live access status updates.');
        setLoading(false);
      },
    );
    return unsub;
  }, [id]);

  const handleConfirmRevoke = async () => {
    if (!request) return;
    setRevoking(true);
    setError(null);
    try {
      await revokeDoctorAccess(request);
      setRequest((prev) => (prev ? { ...prev, status: 'revoked' } : prev));
      setDialogOpen(false);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not revoke access.'));
    } finally {
      setRevoking(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <span className="font-label text-label-lg text-light-on-surface-variant">
          Loading access status...
        </span>
      </div>
    );
  }

  if (!request || !effectiveStatus) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <div className="max-w-sm w-full p-6 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-4">
          <h1 className="font-headline text-headline-md">Record not found</h1>
          {error && (
            <p className="font-body text-body-md text-light-on-surface-variant">{error}</p>
          )}
          <Link
            to="/patient/dashboard"
            className="w-full inline-flex items-center justify-center px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
          >
            Return to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const isActive = isAccessRequestActive(request, nowMs);
  const isPending = effectiveStatus === 'pending';
  const isTerminal = isTerminalAccessRequestStatus(effectiveStatus);

  const headingText = isActive
    ? 'Your note has been shared.'
    : isPending
      ? 'Awaiting your consent.'
      : effectiveStatus === 'declined'
        ? 'Access request declined.'
        : effectiveStatus === 'ended'
          ? 'Doctor ended access.'
          : effectiveStatus === 'expired'
            ? 'Access has expired.'
            : 'Access has been revoked.';

  const descriptionText = isActive
    ? `${request.doctorName} can now read your note in their private consultation view. You don't have to repeat it out loud.`
    : isPending
      ? 'Review the request before deciding whether to share your note.'
      : effectiveStatus === 'declined'
        ? 'No health details were shared with this doctor.'
        : effectiveStatus === 'ended'
          ? 'The consultation session ended and your note is locked again.'
          : 'Your note is private again. No clinician can view it.';

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-lg">
          <header className="flex items-center justify-between gap-3">
            <Link to="/patient/dashboard" className="flex items-center gap-2 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-tangerine inline-block" aria-hidden="true" />
              <span className="font-display text-title-md text-cobalt">CODEWORD</span>
            </Link>
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${
                isActive
                  ? 'bg-success-container text-on-success-container'
                  : isPending
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-error-container text-on-error-container'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isActive ? 'bg-success' : isPending ? 'bg-warning' : 'bg-error'
                }`}
                aria-hidden="true"
              />
              <span>{formatAccessRequestStatusLabel(effectiveStatus)}</span>
            </span>
          </header>

          {error && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <div
              className={`w-12 h-12 rounded-md inline-flex items-center justify-center mb-1 ${
                isActive
                  ? 'bg-success-container text-on-success-container'
                  : isPending
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-error-container text-on-error-container'
              }`}
            >
              {isActive ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : isPending ? (
                <Clock className="w-6 h-6" />
              ) : (
                <Ban className="w-6 h-6" />
              )}
            </div>
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
              {headingText}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {descriptionText}
            </p>
          </div>

          <article className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">CODEWORD</span>
              <span className="font-code text-code-md text-cobalt tabular-nums">
                {request.codewordDisplay}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {isPending ? 'Requested by' : 'Doctor'}
              </span>
              <span className="font-label text-label-lg text-light-on-surface text-right">
                {request.doctorName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {isTerminal ? 'Status' : 'Auto-expires in'}
              </span>
              <span className="font-code text-code-md text-light-on-surface tabular-nums">
                {isTerminal
                  ? formatAccessRequestStatusLabel(effectiveStatus)
                  : formatCountdown(request.expiresAt, nowMs)}
              </span>
            </div>
          </article>
        </div>

        <footer className="flex flex-col gap-3 pt-gutter-sm">
          {isActive && (
            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-error text-on-error font-label text-label-lg transition-colors duration-state-change hover:opacity-90"
            >
              <Ban className="w-4 h-4" />
              <span>Revoke access now</span>
            </button>
          )}
          {isPending && (
            <Link
              to={`/patient/consent/${request.id}`}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep"
            >
              <span>Review &amp; respond</span>
            </Link>
          )}
          <Link
            to="/patient/dashboard"
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low"
          >
            <span>Return to dashboard</span>
          </Link>
        </footer>
      </div>

      {dialogOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="revoke-dialog-title"
          className="fixed inset-0 z-50 bg-cobalt-deep/75 flex items-center justify-center p-4"
        >
          <div className="p-6 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant max-w-sm w-full flex flex-col gap-4">
            <h2 id="revoke-dialog-title" className="font-title text-title-lg text-light-on-surface">
              Revoke doctor access?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {request.doctorName} will immediately lose access to your written note and voice recording.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="px-4 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-lg"
              >
                Keep active
              </button>
              <button
                type="button"
                disabled={revoking}
                onClick={() => void handleConfirmRevoke()}
                className="px-4 py-2.5 rounded bg-error text-on-error font-label text-label-lg disabled:opacity-60"
              >
                {revoking ? 'Revoking...' : 'Revoke now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
