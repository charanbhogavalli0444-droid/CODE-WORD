import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DoctorShell } from '../../components/DoctorShell';
import { useAuth } from '../../contexts/AuthContext';
import { formatUserFriendlyError } from '../../lib/firebase';
import { doctorApplicationSchema } from '../../lib/validation';
import { submitDoctorApplication } from '../../services/codewordService';

export function DoctorProfilePage() {
  const { user, doctorProfile, isAdmin, refreshProfiles } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (doctorProfile) {
      setDisplayName(doctorProfile.displayName);
      setClinicName(doctorProfile.clinicName);
      setStaffId(doctorProfile.staffId);
      setSpecialty(doctorProfile.specialty);
    } else if (user?.displayName) {
      setDisplayName(user.displayName);
    }
  }, [doctorProfile, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setMessage(null);
    setError(null);
    const parsed = doctorApplicationSchema.safeParse({
      displayName,
      clinicName,
      staffId,
      specialty,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your profile details.');
      return;
    }
    setSaving(true);
    try {
      await submitDoctorApplication(user.uid, parsed.data);
      await refreshProfiles();
      setMessage('Clinician profile saved.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not save clinician profile.'));
    } finally {
      setSaving(false);
    }
  };

  const status = doctorProfile?.verificationStatus || 'not_submitted';

  return (
    <DoctorShell>
      <main className="flex-1 max-w-2xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">
            Clinician profile &amp; verification
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Account approval is controlled by a CODEWORD administrator. Clinicians cannot self-approve access.
          </p>
        </div>

        <div
          className={`p-4 rounded-md flex items-center justify-between gap-4 ${
            status === 'approved'
              ? 'bg-success-container text-on-success-container'
              : status === 'suspended' || status === 'rejected'
                ? 'bg-error-container text-on-error-container'
                : 'bg-warning-container text-on-warning-container'
          }`}
        >
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <div className="flex flex-col">
              <span className="font-label text-label-lg capitalize">
                Verification status: {status.replace('_', ' ')}
              </span>
              <span className="font-body text-body-md">
                {status === 'approved'
                  ? 'You are authorized to look up patient CODEWORDs and request consent.'
                  : 'Submit your clinic credentials below and wait for administrator approval.'}
              </span>
            </div>
          </div>
          {isAdmin && (
            <Link
              to="/admin/doctors"
              className="px-3.5 py-2 rounded bg-cobalt text-on-cobalt font-label text-label-sm whitespace-nowrap shrink-0"
            >
              Approve doctors
            </Link>
          )}
        </div>

        {message && (
          <div role="status" className="p-3.5 rounded bg-success-container text-on-success-container font-body text-body-md">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg">Display name &amp; title</span>
            <input
              type="text"
              required
              value={displayName}
              maxLength={120}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-cobalt focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg">Clinic / organisation</span>
            <input
              type="text"
              required
              value={clinicName}
              maxLength={160}
              onChange={(e) => setClinicName(e.target.value)}
              className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-cobalt focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg">Staff / Medical Council ID</span>
            <input
              type="text"
              required
              value={staffId}
              maxLength={40}
              onChange={(e) => setStaffId(e.target.value)}
              className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-code text-code-md focus:border-cobalt focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg">Specialty</span>
            <input
              type="text"
              value={specialty}
              maxLength={100}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-cobalt focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full px-6 py-4 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save clinician profile'}
          </button>
        </form>
      </main>
    </DoctorShell>
  );
}
