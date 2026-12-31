import { ArrowLeft, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { getEffectiveHealthRequestStatus } from '../../lib/consentState';
import { formatUserFriendlyError } from '../../lib/firebase';
import {
  deleteHealthRequestCompletely,
  listConsentRecordsForPatient,
  listPatientHealthRequests,
} from '../../services/codewordService';
import type { ConsentRecord, HealthRequest } from '../../types/codeword';

export function PatientHistoryPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<HealthRequest[]>([]);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) return;
    Promise.all([
      listPatientHealthRequests(user.uid),
      listConsentRecordsForPatient(user.uid),
    ])
      .then(([n, c]) => {
        if (!active) return;
        setNotes(n);
        setConsents(c);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserFriendlyError(err, 'Could not load your history.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleDelete = async (note: HealthRequest) => {
    if (!user) return;
    setDeletingId(note.id);
    setError(null);
    try {
      await deleteHealthRequestCompletely(user.uid, note);
      setNotes((prev) => prev.filter((item) => item.id !== note.id));
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not delete note.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="max-w-3xl mx-auto px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between">
          <Link
            to="/patient/dashboard"
            aria-label="Back to dashboard"
            className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <span className="font-display text-title-md text-cobalt">CODEWORD</span>
        </header>

        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Your note history
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Manage saved health notes, active codes, and past consent approvals.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-title text-title-lg">Saved notes</h2>
          {loading ? (
            <p className="font-body text-body-md text-light-on-surface-variant">Loading...</p>
          ) : notes.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant">No saved notes.</p>
          ) : (
            notes.map((note) => {
              const effectiveStatus = getEffectiveHealthRequestStatus(note, nowMs);
              return (
                <article
                  key={note.id}
                  className="p-gutter-md rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-label text-label-sm text-light-on-surface-variant capitalize">
                        {effectiveStatus} · {note.codewordDisplay || 'No code yet'} ·{' '}
                        {note.createdAt.toLocaleDateString()}
                      </span>
                      <p className="font-body text-body-md text-light-on-surface whitespace-pre-wrap">
                        {note.mainConcern}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === note.id}
                      onClick={() => void handleDelete(note)}
                      aria-label="Delete note"
                      className="inline-flex items-center justify-center w-9 h-9 rounded border border-error/40 text-error hover:bg-error-container shrink-0 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {effectiveStatus === 'draft' && (
                    <Link
                      to={`/patient/write?draftId=${note.id}`}
                      className="font-label text-label-sm text-cobalt hover:underline self-start"
                    >
                      Edit draft
                    </Link>
                  )}
                  {effectiveStatus === 'active' && (
                    <Link
                      to={`/patient/code/${note.id}`}
                      className="font-label text-label-sm text-cobalt hover:underline self-start"
                    >
                      Open CODEWORD &amp; QR
                    </Link>
                  )}
                  {(effectiveStatus === 'expired' || effectiveStatus === 'revoked') && (
                    <Link
                      to={`/patient/code/${note.id}`}
                      className="font-label text-label-sm text-cobalt hover:underline self-start"
                    >
                      Regenerate CODEWORD
                    </Link>
                  )}
                </article>
              );
            })
          )}
        </section>

        <section className="flex flex-col gap-3 border-t border-light-outline-variant pt-4">
          <h2 className="font-title text-title-lg">Consent ledger</h2>
          {consents.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant">
              No consent approvals recorded yet.
            </p>
          ) : (
            consents.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-md bg-light-surface-container-low flex flex-col gap-1"
              >
                <span className="font-title text-title-md text-light-on-surface">
                  {c.doctorName} · {c.clinicName}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Approved {c.approvedAt.toLocaleString()}
                  {c.revokedAt ? ` · Revoked ${c.revokedAt.toLocaleString()}` : ' · Active / Completed'}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
