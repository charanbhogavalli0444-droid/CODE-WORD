import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DoctorShell } from '../../components/DoctorShell';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatAccessRequestStatusLabel,
  getEffectiveAccessRequestStatus,
  isAccessRequestActive,
} from '../../lib/consentState';
import { formatUserFriendlyError } from '../../lib/firebase';
import { listDoctorAccessRequests } from '../../services/codewordService';
import type { AccessRequest } from '../../types/codeword';

export function DoctorHistoryPage() {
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
        setError(formatUserFriendlyError(err, 'Could not load access history.'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <DoctorShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">
            Access history
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Minimal log of CODEWORD requests made by your verified account. Revoked and expired health notes are never retained here.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {loading ? (
          <p className="font-body text-body-md text-light-on-surface-variant">Loading history...</p>
        ) : requests.length === 0 ? (
          <p className="font-body text-body-md text-light-on-surface-variant">No past requests.</p>
        ) : (
          <div className="border border-light-outline-variant rounded-md overflow-hidden bg-light-surface">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">CODEWORD</th>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">Status</th>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">Requested</th>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {requests.map((req) => {
                  const effective = getEffectiveAccessRequestStatus(req, nowMs);
                  const activeAccess = isAccessRequestActive(req, nowMs);
                  return (
                    <tr key={req.id}>
                      <td className="px-4 py-3 font-code text-code-md text-cobalt tabular-nums">
                        {req.codewordDisplay}
                      </td>
                      <td className="px-4 py-3 font-label text-label-sm text-light-on-surface">
                        {formatAccessRequestStatusLabel(effective)}
                        {req.reviewed ? ' · Reviewed' : ''}
                      </td>
                      <td className="px-4 py-3 font-body text-body-md tabular-nums text-light-on-surface-variant">
                        {req.requestedAt.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        {activeAccess ? (
                          <Link
                            to={`/doctor/patient-note/${req.id}`}
                            className="inline-flex items-center gap-1 font-label text-label-sm text-cobalt hover:underline"
                          >
                            Open note <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        ) : (
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            Locked
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </DoctorShell>
  );
}
