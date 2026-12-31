import { CheckCircle2, Flag, Pause, Play, XCircle } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DoctorShell } from '../../components/DoctorShell';
import { formatCountdown, formatDuration } from '../../lib/audio';
import { isAccessRequestActive } from '../../lib/consentState';
import {
  db,
  formatUserFriendlyError,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import { attemptAudioPlayback } from '../../lib/mediaLifecycle';
import { issueReportSchema } from '../../lib/validation';
import {
  endAccessByDoctor,
  fetchAuthorizedVoiceBlob,
  getAccessRequestById,
  getHealthRequestById,
  mapAccessRequest,
  markNoteReviewedByDoctor,
  recordAuditLogSafe,
  reportIssueByDoctor,
} from '../../services/codewordService';
import type { AccessRequest, HealthRequest } from '../../types/codeword';

export function DoctorPatientNotePage() {
  const { id } = useParams<{ id: string }>(); // accessRequestId
  const [accessRequest, setAccessRequest] = useState<AccessRequest | null>(null);
  const [note, setNote] = useState<HealthRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // Audio playback
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingAutoPlayRef = useRef(false);
  const mountedRef = useRef(true);

  // Actions
  const [busyAction, setBusyAction] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const isActive = isAccessRequestActive(accessRequest, nowMs);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!accessRequest || !isActive) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [accessRequest, isActive]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  // Immediately clear sensitive note & audio when consent expires or is no longer active
  useEffect(() => {
    if (accessRequest && !isActive) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setNote(null);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [accessRequest, isActive]);

  // Start playback only after the newly created audio URL mounts
  useEffect(() => {
    if (!audioUrl || !pendingAutoPlayRef.current || !audioRef.current) return;
    pendingAutoPlayRef.current = false;
    void attemptAudioPlayback(audioRef.current).then((res) => {
      if (!mountedRef.current) return;
      setIsPlaying(res.playing);
      if (res.error) setError(res.error);
    });
  }, [audioUrl]);

  // Listen to access request status in real time so revocation locks immediately!
  useEffect(() => {
    if (!id) return;
    const path = `access_requests/${id}`;
    const unsub = onSnapshot(
      doc(db, 'access_requests', id),
      (snap) => {
        if (snap.exists()) {
          const updated = mapAccessRequest(snap.id, snap.data());
          setAccessRequest(updated);
          if (!isAccessRequestActive(updated)) {
            if (audioRef.current) {
              audioRef.current.pause();
            }
            setIsPlaying(false);
            setNote(null);
            setAudioUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return null;
            });
          }
        } else {
          setAccessRequest(null);
          setNote(null);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, path);
        setError('Live consent status connection was interrupted. Refresh before continuing.');
      },
    );
    return unsub;
  }, [id]);

  useEffect(() => {
    let active = true;
    if (!id) return;
    setLoading(true);
    setError(null);
    getAccessRequestById(id)
      .then(async (req) => {
        if (!active) return;
        if (!req) {
          setError('Access request not found.');
          setLoading(false);
          return;
        }
        setAccessRequest(req);
        if (!isAccessRequestActive(req)) {
          setError(
            req.status === 'approved'
              ? 'Access for this patient note has expired.'
              : 'Patient consent is not active for this note.',
          );
          setLoading(false);
          return;
        }
        const fetchedNote = await getHealthRequestById(req.requestId);
        if (!active) return;
        if (!fetchedNote) {
          setError('Note could not be retrieved or access has expired.');
          setLoading(false);
          return;
        }
        setNote(fetchedNote);
        setAudioDuration(fetchedNote.voiceDurationSeconds || 0);
        setLoading(false);
        void recordAuditLogSafe({
          actorId: req.doctorId,
          actorRole: 'doctor',
          requestId: req.requestId,
          patientId: req.patientId,
          action: 'note_viewed',
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserFriendlyError(err, 'Access denied or consent expired.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleTogglePlay = async () => {
    if (!note || !accessRequest || !isActive) return;
    if (!audioUrl) {
      setLoadingAudio(true);
      setError(null);
      try {
        const blob = await fetchAuthorizedVoiceBlob(note.id, note.voiceMimeType);
        if (!mountedRef.current) return;
        if (!blob) {
          setError('No voice recording chunks found for this note.');
          return;
        }
        const url = URL.createObjectURL(blob);
        pendingAutoPlayRef.current = true;
        setAudioUrl(url);
        void recordAuditLogSafe({
          actorId: accessRequest.doctorId,
          actorRole: 'doctor',
          requestId: note.id,
          patientId: note.patientId,
          action: 'voice_played',
        });
      } catch (err) {
        setError(formatUserFriendlyError(err, 'Could not load authorized audio recording.'));
      } finally {
        if (mountedRef.current) setLoadingAudio(false);
      }
      return;
    }

    if (!audioRef.current) return;
    setError(null);
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      const res = await attemptAudioPlayback(audioRef.current);
      if (!mountedRef.current) return;
      setIsPlaying(res.playing);
      if (res.error) setError(res.error);
    }
  };

  const handleMarkReviewed = async () => {
    if (!accessRequest || accessRequest.reviewed || !isActive) return;
    setBusyAction(true);
    setError(null);
    try {
      await markNoteReviewedByDoctor(accessRequest);
      setAccessRequest((prev) => (prev ? { ...prev, reviewed: true } : prev));
      setActionMessage('Note marked as reviewed.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not mark note as reviewed.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleEndAccess = async () => {
    if (!accessRequest) return;
    setBusyAction(true);
    setError(null);
    try {
      await endAccessByDoctor(accessRequest);
      setNote(null);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setIsPlaying(false);
      setAccessRequest((prev) => (prev ? { ...prev, status: 'ended' } : prev));
      setActionMessage('Access ended. The note is now locked again.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not end access.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessRequest || !isActive) return;
    const parsed = issueReportSchema.safeParse(issueText);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Describe the access issue.');
      return;
    }
    setBusyAction(true);
    setError(null);
    try {
      await reportIssueByDoctor(accessRequest, parsed.data);
      setReportOpen(false);
      setIssueText('');
      setActionMessage('Access issue reported.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not report issue.'));
    } finally {
      setBusyAction(false);
    }
  };

  const progressPct =
    audioDuration > 0 ? Math.min(100, Math.round((audioTime / audioDuration) * 100)) : 0;

  if (loading) {
    return (
      <DoctorShell>
        <main className="flex-1 flex items-center justify-center p-8">
          <span className="font-label text-label-lg text-light-on-surface-variant">
            Checking consent and loading patient note...
          </span>
        </main>
      </DoctorShell>
    );
  }

  if (!note || !accessRequest || !isActive) {
    const lockedReason =
      actionMessage ||
      error ||
      'Consent has been revoked, ended, or expired. You can no longer view this patient note.';
    return (
      <DoctorShell>
        <main className="flex-1 max-w-xl mx-auto px-gutter-lg py-section flex flex-col justify-center gap-4">
          <div role="alert" className="p-gutter-xl rounded-md bg-error-container text-on-error-container flex flex-col gap-3">
            <h1 className="font-headline text-headline-md">Access unavailable</h1>
            <p className="font-body text-body-md">{lockedReason}</p>
            <Link
              to="/doctor/retrieve"
              className="self-start mt-2 px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
            >
              Retrieve another note
            </Link>
          </div>
        </main>
      </DoctorShell>
    );
  }

  return (
    <DoctorShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left 8 Columns: Patient's Original Words & Details */}
        <section className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span
                role="status"
                className="self-start inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm"
              >
                <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                <span>Consent approved · Unedited original words</span>
              </span>
              <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface mt-2">
                Patient Note
              </h1>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          {actionMessage && (
            <div role="status" className="p-3.5 rounded bg-success-container text-on-success-container font-body text-body-md">
              {actionMessage}
            </div>
          )}

          {/* Verbatim Patient Concern */}
          <article className="p-gutter-lg sm:p-gutter-xl rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Primary concern (patient&apos;s exact words)
            </span>
            <blockquote className="font-body text-body-lg text-light-on-surface text-pretty whitespace-pre-wrap">
              &ldquo;{note.mainConcern}&rdquo;
            </blockquote>
          </article>

          {/* Structured Patient-Entered Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <article className="p-gutter-lg rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Reported symptoms
              </span>
              {note.symptoms.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {note.symptoms.map((sym) => (
                    <span
                      key={sym}
                      className="px-3 py-1 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                    >
                      {sym}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  None specified
                </p>
              )}
            </article>

            <article className="p-gutter-lg rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                First noticed &amp; duration
              </span>
              <p className="font-title text-title-lg text-light-on-surface">
                {note.onsetDescription || 'Not specified'}
              </p>
              {note.durationDescription && (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Duration: {note.durationDescription}
                </p>
              )}
            </article>
          </div>

          {note.faceToFaceNote && (
            <article className="p-gutter-lg rounded-md bg-tangerine-soft border border-light-secondary/30 flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-secondary-container">
                Note on face-to-face discussion
              </span>
              <p className="font-body text-body-md text-light-on-secondary-container text-pretty whitespace-pre-wrap">
                &ldquo;{note.faceToFaceNote}&rdquo;
              </p>
            </article>
          )}

          {note.additionalDetails && (
            <article className="p-gutter-lg rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Additional details
              </span>
              <p className="font-body text-body-md text-light-on-surface text-pretty whitespace-pre-wrap">
                {note.additionalDetails}
              </p>
            </article>
          )}

          {/* Voice Recording Playback */}
          {note.hasVoiceNote && (
            <section
              className="p-gutter-lg rounded-md bg-light-surface border border-light-outline-variant flex items-center gap-4"
              aria-label="Patient voice recording"
            >
              {audioUrl && (
                <audio
                  ref={audioRef}
                  src={audioUrl}
                  onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => {
                    if (Number.isFinite(e.currentTarget.duration)) {
                      setAudioDuration(e.currentTarget.duration);
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  onError={() => {
                    setIsPlaying(false);
                    setError('Could not play back this voice recording in your browser.');
                  }}
                  className="hidden"
                />
              )}
              <button
                type="button"
                disabled={loadingAudio}
                onClick={() => void handleTogglePlay()}
                aria-label={isPlaying ? 'Pause patient voice note' : 'Play patient voice note'}
                className="w-12 h-12 rounded-full bg-cobalt text-on-cobalt inline-flex items-center justify-center shrink-0 hover:bg-cobalt-deep transition-colors duration-state-change disabled:opacity-60"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>
              <div className="flex-1 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-lg text-light-on-surface">
                    {loadingAudio ? 'Loading authorized audio...' : 'Patient voice recording'}
                  </span>
                  <span className="font-code text-code-md tabular-nums text-light-on-surface-variant">
                    {formatDuration(audioTime)} / {formatDuration(audioDuration || note.voiceDurationSeconds)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                  <div
                    className="h-full bg-tangerine rounded-full transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </section>
          )}
        </section>

        {/* Right 4 Columns: Metadata & Clinical Review Action */}
        <aside className="lg:col-span-4 p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Session details
            </span>
            <p className="font-code text-code-md text-cobalt tabular-nums">
              {accessRequest.codewordDisplay}
            </p>
          </div>

          <dl className="flex flex-col gap-3 text-light-on-surface border-t border-light-outline-variant pt-4">
            <div className="flex items-center justify-between gap-2">
              <dt className="font-label text-label-sm text-light-on-surface-variant">Submitted</dt>
              <dd className="font-label text-label-sm tabular-nums text-right">
                {note.createdAt.toLocaleString()}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="font-label text-label-sm text-light-on-surface-variant">
                Access expires
              </dt>
              <dd className="font-code text-code-md text-warning tabular-nums">
                {formatCountdown(accessRequest.expiresAt, nowMs)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="font-label text-label-sm text-light-on-surface-variant">Language</dt>
              <dd className="font-label text-label-lg">{note.preferredLanguage}</dd>
            </div>
          </dl>

          <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              disabled={busyAction || accessRequest.reviewed}
              onClick={() => void handleMarkReviewed()}
              className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded font-label text-label-lg transition-colors duration-state-change ${
                accessRequest.reviewed
                  ? 'bg-success text-on-success'
                  : 'bg-light-primary text-light-on-primary hover:bg-cobalt-deep'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{accessRequest.reviewed ? 'Reviewed' : 'Mark as reviewed'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleEndAccess()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-surface text-error border border-error/40 font-label text-label-lg hover:bg-error-container"
            >
              <XCircle className="w-4 h-4" />
              <span>End access</span>
            </button>

            <button
              type="button"
              onClick={() => setReportOpen((prev) => !prev)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container"
            >
              <Flag className="w-4 h-4" />
              <span>Report an access issue</span>
            </button>

            {reportOpen && (
              <form onSubmit={(e) => void handleReportIssue(e)} className="flex flex-col gap-2 pt-2">
                <textarea
                  rows={2}
                  value={issueText}
                  maxLength={500}
                  onChange={(e) => setIssueText(e.target.value)}
                  placeholder="Describe the technical or access issue..."
                  className="w-full p-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md"
                />
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded bg-cobalt text-on-cobalt font-label text-label-sm"
                >
                  Submit report
                </button>
              </form>
            )}

            <Link
              to="/doctor/retrieve"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container"
            >
              <span>Retrieve another note</span>
            </Link>
          </div>
        </aside>
      </main>
    </DoctorShell>
  );
}
