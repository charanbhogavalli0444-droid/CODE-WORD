import { Check, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DoctorShell } from '../../components/DoctorShell';
import { useAuth } from '../../contexts/AuthContext';
import { formatUserFriendlyError } from '../../lib/firebase';
import {
  listAuditLogsForAdmin,
  listDoctorProfilesForAdmin,
  setDoctorVerificationStatus,
} from '../../services/codewordService';
import type { AccessLog, DoctorProfile, VerificationStatus } from '../../types/codeword';

export function AdminDoctorsPage() {
  const { user, refreshProfiles } = useAuth();
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [logs, setLogs] = useState<AccessLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [docsList, auditList] = await Promise.all([
        listDoctorProfilesForAdmin(),
        listAuditLogsForAdmin(),
      ]);
      setDoctors(docsList);
      setLogs(auditList);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not load admin data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleStatusChange = async (doctorUserId: string, status: VerificationStatus) => {
    if (!user) return;
    setBusyId(doctorUserId);
    setError(null);
    try {
      await setDoctorVerificationStatus(user.uid, doctorUserId, status);
      setDoctors((prev) =>
        prev.map((d) =>
          d.userId === doctorUserId
            ? { ...d, verificationStatus: status, approvedBy: status === 'approved' ? user.uid : null }
            : d,
        ),
      );
      if (doctorUserId === user.uid) {
        await refreshProfiles();
      }
      const freshLogs = await listAuditLogsForAdmin();
      setLogs(freshLogs);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not update doctor status.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DoctorShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-primary">
            Administrator console
          </span>
          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">
            Doctor verification &amp; audit logs
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Approve or suspend clinician accounts. Administrators do not receive access to patient health content or voice recordings.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-title text-title-lg">Clinician applications</h2>
          {loading ? (
            <p className="font-body text-body-md text-light-on-surface-variant">Loading...</p>
          ) : doctors.length === 0 ? (
            <div className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No clinician applications yet. Submit one from the Doctor Profile page to approve it here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {doctors.map((docItem) => (
                <article
                  key={docItem.userId}
                  className="p-gutter-md rounded-md bg-light-surface border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-title-md text-light-on-surface">
                      {docItem.displayName}
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant">
                      {docItem.clinicName} · {docItem.staffId}
                      {docItem.specialty ? ` · ${docItem.specialty}` : ''}
                    </span>
                    <span className="font-label text-label-sm capitalize text-light-on-surface-variant">
                      Status: {docItem.verificationStatus}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {docItem.verificationStatus !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === docItem.userId}
                        onClick={() => void handleStatusChange(docItem.userId, 'approved')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-success text-on-success font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        Approve
                      </button>
                    )}
                    {docItem.verificationStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === docItem.userId}
                        onClick={() => void handleStatusChange(docItem.userId, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-error/40 text-error font-label text-label-sm hover:bg-error-container disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                        Reject
                      </button>
                    )}
                    {docItem.verificationStatus === 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === docItem.userId}
                        onClick={() => void handleStatusChange(docItem.userId, 'suspended')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-error/40 text-error font-label text-label-sm hover:bg-error-container disabled:opacity-50"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        Suspend
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 border-t border-light-outline-variant pt-4">
          <h2 className="font-title text-title-lg">Recent audit events (zero health content)</h2>
          <div className="border border-light-outline-variant rounded-md overflow-hidden bg-light-surface">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">Action</th>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">Role</th>
                  <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {logs.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-label text-label-sm capitalize">
                      {log.action.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-2.5 font-body text-body-md capitalize text-light-on-surface-variant">
                      {log.actorRole}
                    </td>
                    <td className="px-4 py-2.5 font-code text-xs tabular-nums text-light-on-surface-variant">
                      {log.timestamp.toLocaleString()}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-4 font-body text-body-md text-light-on-surface-variant">
                      No audit events logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </DoctorShell>
  );
}
