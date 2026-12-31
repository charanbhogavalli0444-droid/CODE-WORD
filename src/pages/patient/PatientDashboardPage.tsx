import { ArrowRight, Bell, FilePlus2, History, Settings } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  canApproveAccessRequest,
  getEffectiveHealthRequestStatus,
} from '../../lib/consentState';
import {
  db,
  formatUserFriendlyError,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import { listPatientHealthRequests, mapAccessRequest } from '../../services/codewordService';
import type { AccessRequest, HealthRequest } from '../../types/codeword';

export function PatientDashboardPage() {
  const { user, userProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const [notes, setNotes] = useState<HealthRequest[]>([]);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) return;
    listPatientHealthRequests(user.uid)
      .then((data) => {
        if (!active) return;
        setNotes(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserFriendlyError(err, 'Could not load your notes.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const path = 'access_requests';
    const q = query(
      collection(db, path),
      where('patientId', '==', user.uid),
      limit(30),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => mapAccessRequest(d.id, d.data()))
          .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
        setRequests(items);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, path);
        setError('Live consent notifications were interrupted. Open Requests to refresh.');
      },
    );
    return unsub;
  }, [user]);

  const pendingRequests = requests.filter((r) => canApproveAccessRequest(r, nowMs));

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="max-w-3xl mx-auto px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-tangerine inline-block" aria-hidden="true" />
            <span className="font-display text-title-md text-cobalt">CODEWORD</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link to="/patient/requests" className="font-label text-label-sm text-light-on-surface-variant hover:text-cobalt">
              Requests
            </Link>
            <Link to="/patient/history" className="font-label text-label-sm text-light-on-surface-variant hover:text-cobalt">
              History
            </Link>
            <Link to="/patient/settings" className="font-label text-label-sm text-light-on-surface-variant hover:text-cobalt">
              Settings
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
            >
              Sign out
            </button>
          </div>
        </header>

        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Patient space · {userProfile?.displayName || user?.displayName || 'Private account'}
            </span>
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">
              Your private notes
            </h1>
          </div>
          <Link
            to="/patient/create"
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>New private note</span>
          </Link>
        </section>

        {error && (
          <div role="alert" className="p-4 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {pendingRequests.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-warning">
              <Bell className="w-4 h-4" />
              <h2 className="font-title text-title-md">
                {pendingRequests.length} consent {pendingRequests.length === 1 ? 'request' : 'requests'} waiting
              </h2>
            </div>
            {pendingRequests.map((req) => (
              <Link
                key={req.id}
                to={`/patient/consent/${req.id}`}
                className="p-gutter-md rounded-md bg-warning-container text-on-warning-container flex items-center justify-between gap-4 hover:opacity-95"
              >
                <div className="flex flex-col">
                  <span className="font-title text-title-md">{req.doctorName}</span>
                  <span className="font-body text-body-md">
                    {req.clinicName} · {req.codewordDisplay}
                  </span>
                </div>
                <ArrowRight className="w-5 h-5 shrink-0" />
              </Link>
            ))}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-title text-title-lg text-light-on-surface">Recent notes</h2>
          {loading ? (
            <p className="font-body text-body-md text-light-on-surface-variant">Loading your notes...</p>
          ) : notes.length === 0 ? (
            <div className="p-gutter-xl rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col items-start gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">No notes yet</h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                When you&apos;re ready, write down your concern or record a voice note privately.
              </p>
              <Link
                to="/patient/create"
                className="inline-flex items-center gap-2 px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
              >
                <span>Start privately</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {notes.slice(0, 6).map((note) => {
                const effectiveNoteStatus = getEffectiveHealthRequestStatus(note, nowMs);
                const noteLink =
                  effectiveNoteStatus === 'draft'
                    ? `/patient/write?draftId=${note.id}`
                    : effectiveNoteStatus === 'active'
                      ? `/patient/code/${note.id}`
                      : '/patient/history';
                const noteLinkLabel =
                  effectiveNoteStatus === 'draft'
                    ? 'Edit draft'
                    : effectiveNoteStatus === 'active'
                      ? 'View CODEWORD'
                      : 'Details';
                return (
                  <article
                    key={note.id}
                    className="p-gutter-md rounded-md bg-light-surface border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-light-on-surface-variant">
                        <span className="capitalize">{effectiveNoteStatus}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-code tabular-nums">
                          {note.codewordDisplay || 'Draft'}
                        </span>
                        {note.hasVoiceNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Voice attached</span>
                          </>
                        )}
                      </div>
                      <p className="font-body text-body-md text-light-on-surface truncate">
                        {note.mainConcern}
                      </p>
                    </div>
                    <Link
                      to={noteLink}
                      className="inline-flex items-center gap-1.5 font-label text-label-sm text-cobalt hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>{noteLinkLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <nav className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-light-outline-variant">
          <Link
            to="/patient/requests"
            className="p-4 rounded-md bg-light-surface-container-low flex items-center gap-3 hover:bg-light-surface-container"
          >
            <Bell className="w-5 h-5 text-cobalt" />
            <span className="font-label text-label-lg">Access requests</span>
          </Link>
          <Link
            to="/patient/history"
            className="p-4 rounded-md bg-light-surface-container-low flex items-center gap-3 hover:bg-light-surface-container"
          >
            <History className="w-5 h-5 text-cobalt" />
            <span className="font-label text-label-lg">Note history</span>
          </Link>
          <Link
            to="/patient/settings"
            className="p-4 rounded-md bg-light-surface-container-low flex items-center gap-3 hover:bg-light-surface-container"
          >
            <Settings className="w-5 h-5 text-cobalt" />
            <span className="font-label text-label-lg">Privacy settings</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
