import { ArrowRight, QrCode, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DoctorShell } from '../../components/DoctorShell';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatAccessRequestStatusLabel,
  getDoctorRequestRoute,
  getEffectiveAccessRequestStatus,
  isAccessRequestActive,
} from '../../lib/consentState';
import { formatUserFriendlyError } from '../../lib/firebase';
import { listDoctorAccessRequests } from '../../services/codewordService';
import type { AccessRequest } from '../../types/codeword';

export function DoctorDashboardPage() {
  const { user, doctorProfile } = useAuth();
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
    listDoctorAccessRequests(user.uid)
      .then((data) => {
        if (!active) return;
        setRequests(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserFriendlyError(err, 'Could not load your recent requests.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const approvedCount = requests.filter((r) => isAccessRequestActive(r, nowMs)).length;
  const pendingCount = requests.filter((r) => getEffectiveAccessRequestStatus(r, nowMs) === 'pending').length;

  return (
    <DoctorShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {doctorProfile?.clinicName} · {doctorProfile?.staffId}
            </span>
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">
              Doctor dashboard
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/doctor/scan"
              className="inline-flex items-center gap-2 px-5 py-3 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              <span>Scan QR</span>
            </Link>
            <Link
              to="/doctor/retrieve"
              className="inline-flex items-center gap-2 px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>Enter code</span>
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Active consented notes
            </span>
            <p className="font-code text-code-lg text-cobalt tabular-nums mt-1">{approvedCount}</p>
          </div>
          <div className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Pending patient consent
            </span>
            <p className="font-code text-code-lg text-warning tabular-nums mt-1">{pendingCount}</p>
          </div>
          <div className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Total requests
            </span>
            <p className="font-code text-code-lg text-light-on-surface tabular-nums mt-1">
              {requests.length}
            </p>
          </div>
        </section>

        {error && (
          <div role="alert" className="p-4 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-title text-title-lg text-light-on-surface">Recent access requests</h2>
          {loading ? (
            <p className="font-body text-body-md text-light-on-surface-variant">Loading...</p>
          ) : requests.length === 0 ? (
            <div className="p-gutter-xl rounded-md bg-light-surface-container-low border border-light-outline-variant">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No access requests yet. Scan a patient QR code or enter a CODEWORD to begin.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {requests.slice(0, 10).map((req) => {
                const effective = getEffectiveAccessRequestStatus(req, nowMs);
                return (
                  <Link
                    key={req.id}
                    to={getDoctorRequestRoute(req, nowMs)}
                    className="p-gutter-md rounded-md bg-light-surface border border-light-outline-variant flex items-center justify-between gap-4 hover:border-cobalt transition-colors"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-code text-code-md text-cobalt tabular-nums">
                        {req.codewordDisplay}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Status: {formatAccessRequestStatusLabel(effective)} · {req.requestedAt.toLocaleString()}
                        {req.reviewed ? ' · Reviewed' : ''}
                      </span>
                    </div>
                    <ArrowRight className="w-5 h-5 text-cobalt shrink-0" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </DoctorShell>
  );
}
