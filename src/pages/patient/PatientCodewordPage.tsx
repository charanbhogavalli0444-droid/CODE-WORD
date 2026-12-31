import {
  ArrowRight,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CardCornerBrackets } from '../../components/CornerBrackets';
import { QrCodeView } from '../../components/QrCodeView';
import { useAuth } from '../../contexts/AuthContext';
import { useDraftNote } from '../../contexts/DraftNoteContext';
import { formatCountdown } from '../../lib/audio';
import {
  canApproveAccessRequest,
  getEffectiveHealthRequestStatus,
  getPatientRequestRoute,
} from '../../lib/consentState';
import {
  db,
  formatUserFriendlyError,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  getHealthRequestById,
  issueAccessCodeForRequest,
  mapAccessRequest,
} from '../../services/codewordService';
import type { AccessRequest, HealthRequest } from '../../types/codeword';

export function PatientCodewordPage() {
  const { id } = useParams<{ id: string }>();
  const { user, userProfile } = useAuth();
  const { getGeneratedSession, storeGeneratedSession } = useDraftNote();

  const [request, setRequest] = useState<HealthRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [pendingAccessRequest, setPendingAccessRequest] = useState<AccessRequest | null>(null);

  const session = id ? getGeneratedSession(id) : undefined;
  const codeword = session?.codewordDisplay || request?.codewordDisplay || '';
  const expiresAt = session?.expiresAt || request?.expiresAt || null;
  const qrUrl = session?.qrUrl || '';
  const effectiveRequestStatus = request
    ? getEffectiveHealthRequestStatus(
        { status: request.status, expiresAt },
        nowMs,
      )
    : undefined;
  const isRevoked = effectiveRequestStatus === 'revoked';
  const isExpired = effectiveRequestStatus === 'expired' || (expiresAt ? expiresAt.getTime() <= nowMs : false);
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  useEffect(() => {
    if (isRevoked || isExpired) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [isRevoked, isExpired]);

  useEffect(() => {
    let active = true;
    if (!id) return;
    setLoading(true);
    getHealthRequestById(id)
      .then((docData) => {
        if (!active) return;
        setRequest(docData);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserFriendlyError(err, 'Could not load your CODEWORD.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  // Real-time listener for doctor access requests targeting this note
  useEffect(() => {
    if (!user || !id) return;
    const path = 'access_requests';
    const q = query(
      collection(db, path),
      where('patientId', '==', user.uid),
      where('requestId', '==', id),
      limit(10),
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const mapped = snap.docs
          .map((d) => mapAccessRequest(d.id, d.data()))
          .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
        const pending = mapped.find((r) => canApproveAccessRequest(r)) || null;
        setPendingAccessRequest(pending);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, path);
        setError('Live request notifications were interrupted. Use "Check access requests" to refresh.');
      },
    );
    return unsubscribe;
  }, [user, id]);

  const handleCopy = async () => {
    if (!codeword) return;
    try {
      await navigator.clipboard.writeText(codeword);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !codeword) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `CODEWORD-${codeword}.png`;
    link.click();
  };

  const handleRegenerate = async () => {
    if (!user || !request) return;
    setRegenerating(true);
    setError(null);
    try {
      const nextSession = await issueAccessCodeForRequest({
        patientId: user.uid,
        requestId: request.id,
        hasVoiceNote: request.hasVoiceNote,
        voiceDurationSeconds: request.voiceDurationSeconds,
        expiryMinutes: userProfile?.defaultCodeExpiryMinutes || 30,
        isRegeneration: true,
        previousTokenHash: request.activeTokenHash || undefined,
        previousCodewordDisplay: request.codewordDisplay || undefined,
      });
      storeGeneratedSession(nextSession);
      setRequest((prev) =>
        prev
          ? {
              ...prev,
              status: 'active',
              codewordDisplay: nextSession.codewordDisplay,
              activeTokenHash: nextSession.tokenHash,
              expiresAt: nextSession.expiresAt,
            }
          : prev,
      );
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not regenerate CODEWORD.'));
    } finally {
      setRegenerating(false);
    }
  };

  const handleDataUrlReady = useCallback((url: string) => {
    setQrDataUrl(url);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-cobalt text-on-cobalt flex items-center justify-center p-6">
        <span className="font-label text-label-lg">Loading your CODEWORD...</span>
      </div>
    );
  }

  if (error && !request) {
    return (
      <div className="min-h-screen bg-cobalt text-on-cobalt flex items-center justify-center p-6">
        <div className="max-w-sm w-full p-6 rounded-md bg-light-surface text-light-on-surface flex flex-col gap-4">
          <h1 className="font-headline text-headline-md">Could not load code</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">{error}</p>
          <Link
            to="/patient/dashboard"
            className="w-full inline-flex items-center justify-center px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
          >
            Back to my notes
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cobalt text-on-cobalt font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        {/* Top Brand Header */}
        <header className="flex items-center justify-between gap-3">
          <Link to="/patient/dashboard" className="flex items-center gap-2 shrink-0">
            <span className="w-3 h-3 rounded-full bg-tangerine inline-block" aria-hidden="true" />
            <span className="font-display text-title-md text-on-cobalt">CODEWORD</span>
          </Link>

          <span
            role="status"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm tabular-nums ${
              isExpired || isRevoked
                ? 'bg-error-container text-on-error-container'
                : 'bg-warning-container text-on-warning-container'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isExpired || isRevoked ? 'bg-error' : 'bg-warning'
              }`}
              aria-hidden="true"
            />
            <span>
              {isRevoked
                ? 'Revoked'
                : isExpired
                  ? 'Expired'
                  : `Expires in ${formatCountdown(expiresAt, nowMs)}`}
            </span>
          </span>
        </header>

        {/* Signature CODEWORD Display */}
        <main className="flex flex-col gap-gutter-lg my-auto">
          {pendingAccessRequest && canApproveAccessRequest(pendingAccessRequest, nowMs) && (
            <Link
              to={getPatientRequestRoute(pendingAccessRequest, nowMs)}
              className="p-4 rounded-md bg-tangerine text-on-cobalt flex items-center justify-between gap-3 hover:opacity-95 transition-opacity"
            >
              <div className="flex flex-col">
                <span className="font-label text-label-sm">Consent requested</span>
                <span className="font-title text-title-md">
                  {pendingAccessRequest.doctorName} wants to view your note
                </span>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </Link>
          )}

          <h1 className="font-headline text-headline-lg-mobile text-on-cobalt text-balance">
            Your CODEWORD is ready.
          </h1>

          {error && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          {/* Framed White Code Card with Tangerine Brackets */}
          <div className="relative p-1">
            <CardCornerBrackets />

            <section className="p-gutter-lg rounded-md bg-light-surface text-light-on-surface flex flex-col items-center gap-gutter-md text-center">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Private Access Code
              </span>
              <p className="font-code text-code-lg-mobile text-cobalt tabular-nums select-all">
                {codeword || 'Unavailable'}
              </p>

              {/* Real Machine-Readable QR Code */}
              {qrUrl ? (
                <div className="p-3 rounded bg-light-surface border border-light-outline-variant">
                  <QrCodeView
                    value={qrUrl}
                    size={160}
                    label={`QR code for ${codeword}`}
                    onDataUrlReady={handleDataUrlReady}
                  />
                </div>
              ) : (
                <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant max-w-[260px] flex flex-col gap-2">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    For security, the raw QR token is only held in memory when created. Regenerate to display a fresh scannable QR.
                  </p>
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={() => void handleRegenerate()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-cobalt text-on-cobalt font-label text-label-sm hover:bg-cobalt-deep disabled:opacity-60"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{regenerating ? 'Regenerating...' : 'Regenerate QR'}</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 w-full">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep"
                >
                  <Copy className="w-4 h-4" />
                  <span>{copied ? 'Copied' : 'Copy code'}</span>
                </button>

                <button
                  type="button"
                  disabled={!qrUrl}
                  onClick={() => setQrModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container disabled:opacity-50"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Show QR</span>
                </button>
              </div>

              {qrUrl && (
                <div className="flex items-center justify-center gap-4 pt-1 w-full border-t border-light-outline-variant">
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="inline-flex items-center gap-1.5 font-label text-label-sm text-cobalt hover:underline"
                  >
                    <Download className="w-4 h-4" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={() => void handleRegenerate()}
                    className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Regenerate
                  </button>
                </div>
              )}
            </section>
          </div>

          <div className="flex flex-col gap-2 px-1">
            <p className="font-body text-body-md text-on-cobalt text-pretty">
              You don&apos;t need to explain your concern at reception. Simply share this code with your doctor.
            </p>
            <p className="font-label text-label-sm text-tangerine-soft">
              This code alone reveals no health information.
            </p>
            {isLocalhost && qrUrl && (
              <p className="font-body text-xs text-on-cobalt/80">
                Note: On localhost, another phone cannot reach this URL unless both devices share the network or use the deployed app URL.
              </p>
            )}
          </div>
        </main>

        <footer className="flex flex-col gap-2.5 pt-2">
          <Link
            to="/patient/requests"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded border border-on-cobalt/35 text-on-cobalt font-label text-label-lg transition-colors duration-state-change hover:bg-on-cobalt/10"
          >
            <span>Check access requests</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/patient/dashboard"
            className="w-full text-center font-label text-label-sm text-on-cobalt/85 hover:text-on-cobalt py-1"
          >
            Go to my dashboard
          </Link>
        </footer>
      </div>

      {/* Show Full QR Modal */}
      {qrModalOpen && qrUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          className="fixed inset-0 z-50 bg-cobalt-deep/80 flex items-center justify-center p-4"
        >
          <div className="p-6 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant max-w-xs w-full flex flex-col gap-4">
            <header className="flex items-start justify-between gap-4">
              <div>
                <h2 id="qr-modal-title" className="font-title text-title-lg text-light-on-surface">
                  Show QR code
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                  Let your doctor scan to request access.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setQrModalOpen(false)}
                className="w-9 h-9 rounded flex items-center justify-center bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex flex-col items-center gap-3 py-2">
              <QrCodeView value={qrUrl} size={220} label={`Large QR code for ${codeword}`} />
              <span className="font-code text-code-md text-cobalt tabular-nums">{codeword}</span>
            </div>

            <button
              type="button"
              onClick={handleDownloadQr}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep"
            >
              <Download className="w-4 h-4" />
              <span>Download QR PNG</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
