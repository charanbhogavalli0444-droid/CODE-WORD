import { ArrowLeft, ArrowRight } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatAccessRequestStatusLabel,
  getEffectiveAccessRequestStatus,
  getPatientRequestRoute,
} from '../../lib/consentState';
import { db, logFirestoreError, OperationType } from '../../lib/firebase';
import { mapAccessRequest } from '../../services/codewordService';
import type { AccessRequest } from '../../types/codeword';

export function PatientRequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) return;
    const path = 'access_requests';
    const q = query(
      collection(db, path),
      where('patientId', '==', user.uid),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setRequests(
          snap.docs
            .map((d) => mapAccessRequest(d.id, d.data()))
            .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime()),
        );
        setError(null);
        setLoading(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, path);
        setError('Could not load live access requests. Please refresh this page.');
        setLoading(false);
      },
    );
    return unsub;
  }, [user]);

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="max-w-2xl mx-auto px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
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
            Access requests
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Every doctor request appears here in real time. Nothing is visible until you approve.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {loading ? (
          <p className="font-body text-body-md text-light-on-surface-variant">Loading requests...</p>
        ) : requests.length === 0 ? (
          <div className="p-gutter-xl rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <p className="font-body text-body-md text-light-on-surface-variant">
              No doctors have requested access to your notes yet.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {requests.map((req) => {
              const effective = getEffectiveAccessRequestStatus(req, nowMs);
              return (
                <Link
                  key={req.id}
                  to={getPatientRequestRoute(req, nowMs)}
                  className="p-gutter-md rounded-md bg-light-surface border border-light-outline-variant flex items-center justify-between gap-4 hover:border-cobalt transition-colors"
                >
                  <div className="flex flex-col gap-1">
                    <span className="font-title text-title-md text-light-on-surface">
                      {req.doctorName}
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant">
                      {req.clinicName} · {req.codewordDisplay}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Status: {formatAccessRequestStatusLabel(effective)} · {req.requestedAt.toLocaleString()}
                    </span>
                  </div>
                  <ArrowRight className="w-5 h-5 text-cobalt shrink-0" />
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
