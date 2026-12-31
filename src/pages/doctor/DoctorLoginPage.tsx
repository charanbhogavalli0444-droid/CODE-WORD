import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SplitCornerBrackets } from '../../components/CornerBrackets';
import { useAuth } from '../../contexts/AuthContext';
import { formatUserFriendlyError } from '../../lib/firebase';
import { doctorApplicationSchema } from '../../lib/validation';
import { submitDoctorApplication } from '../../services/codewordService';

export function DoctorLoginPage() {
  const { user, doctorProfile, isApprovedDoctor, isAdmin, signInWithGoogle, refreshProfiles, error: authError } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const nextParam = searchParams.get('next') || '/doctor/retrieve';
  const safeNext = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/doctor/retrieve';

  useEffect(() => {
    if (doctorProfile) {
      setDisplayName(doctorProfile.displayName);
      setClinicName(doctorProfile.clinicName);
      setStaffId(doctorProfile.staffId);
      setSpecialty(doctorProfile.specialty);
    } else if (user?.displayName && !displayName) {
      setDisplayName(user.displayName);
    }
  }, [doctorProfile, user]);

  useEffect(() => {
    if (user && isApprovedDoctor) {
      navigate(safeNext, { replace: true });
    }
  }, [user, isApprovedDoctor, navigate, safeNext]);

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setError(formatUserFriendlyError(err, 'Could not sign in right now.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await handleSignIn();
      return;
    }
    setError(null);
    setSubmittedNotice(null);
    const parsed = doctorApplicationSchema.safeParse({
      displayName,
      clinicName,
      staffId,
      specialty,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check your clinic details.');
      return;
    }
    setBusy(true);
    try {
      await submitDoctorApplication(user.uid, parsed.data);
      await refreshProfiles();
      setSubmittedNotice('Your clinician verification request has been submitted for administrator approval.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not submit clinician verification request.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-light-surface text-light-on-surface font-body antialiased">
      {/* Left Cobalt Brand Panel */}
      <aside className="lg:col-span-5 bg-cobalt text-on-cobalt p-gutter-xl lg:p-section flex flex-col justify-between min-h-[320px] lg:min-h-screen">
        <div className="flex items-center gap-2.5">
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="w-3 h-3 rounded-full bg-tangerine inline-block" aria-hidden="true" />
            <span className="font-display text-title-lg text-on-cobalt">CODEWORD</span>
          </Link>
          <span className="font-label text-label-sm text-on-cobalt/80 ml-1 whitespace-nowrap">
            · Doctor Portal
          </span>
        </div>

        <div className="relative p-gutter-md my-gutter-xl">
          <SplitCornerBrackets />
          <h1 className="font-display text-display-lg-mobile sm:text-display-lg text-on-cobalt text-balance">
            Listen before they have to speak.
          </h1>
        </div>

        <div className="flex flex-col gap-3">
          <p className="font-body text-body-md text-on-cobalt/85 max-w-md text-pretty">
            Authenticated healthcare staff portal. Patient notes remain locked and inaccessible until the patient grants explicit consent.
          </p>
          <Link
            to="/"
            className="font-label text-label-sm text-tangerine-soft hover:underline self-start"
          >
            Switch to Patient Welcome
          </Link>
        </div>
      </aside>

      {/* Right Staff Authentication Form */}
      <main className="lg:col-span-7 flex items-center justify-center p-gutter-lg lg:p-section">
        <div className="w-full max-w-md flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm text-light-primary">
              Verified staff access
            </span>
            <h2 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">
              Sign in to Doctor Portal
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Only administrator-approved clinician accounts can retrieve patient CODEWORD notes.
            </p>
          </div>

          {(error || authError) && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error || authError}
            </div>
          )}

          {submittedNotice && (
            <div role="status" className="p-3.5 rounded bg-success-container text-on-success-container font-body text-body-md">
              {submittedNotice}
            </div>
          )}

          {!user ? (
            <div className="flex flex-col gap-4 p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Sign in with your verified Google account first. If your clinic profile is not yet approved, you can submit your Staff ID for verification next.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSignIn()}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep disabled:opacity-60"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleApply(e)} className="flex flex-col gap-gutter-md">
              <div className="p-3.5 rounded bg-warning-container text-on-warning-container flex flex-col gap-1">
                <span className="font-label text-label-sm">
                  Account status: {doctorProfile?.verificationStatus || 'Not submitted'}
                </span>
                <p className="font-body text-body-md">
                  {doctorProfile?.verificationStatus === 'pending'
                    ? 'Your application is waiting for administrator approval. You cannot retrieve patient notes until approved.'
                    : doctorProfile?.verificationStatus === 'suspended'
                      ? 'This clinician account is currently suspended.'
                      : 'Submit your clinic details below to request Doctor Portal access.'}
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Clinician name &amp; title
                </span>
                <input
                  type="text"
                  required
                  value={displayName}
                  maxLength={120}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Dr. Kavitha Rao, MD"
                  className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Clinic or hospital name
                </span>
                <input
                  type="text"
                  required
                  value={clinicName}
                  maxLength={160}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="Hyderabad General Clinic"
                  className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Staff / Medical Council ID
                </span>
                <input
                  type="text"
                  required
                  value={staffId}
                  maxLength={40}
                  onChange={(e) => setStaffId(e.target.value)}
                  placeholder="HGC-4092"
                  className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-code text-code-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Specialty (optional)
                </span>
                <input
                  type="text"
                  value={specialty}
                  maxLength={100}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="General Medicine"
                  className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep disabled:opacity-60"
              >
                <span>
                  {busy
                    ? 'Submitting...'
                    : doctorProfile
                      ? 'Update verification application'
                      : 'Submit for verification'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {isAdmin && (
                <Link
                  to="/admin/doctors"
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded border border-cobalt text-cobalt font-label text-label-lg hover:bg-light-primary-container"
                >
                  Open Admin Doctor Approvals
                </Link>
              )}
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
