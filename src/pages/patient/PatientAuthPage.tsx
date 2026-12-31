import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { formatUserFriendlyError } from '../../lib/firebase';

export function PatientAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { signInWithGoogle, user, error: authError } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const nextPath = searchParams.get('next') || '/patient/dashboard';
  const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/patient/dashboard';

  if (user) {
    return <Navigate to={safeNext} replace />;
  }

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
      navigate(safeNext, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setLocalError(formatUserFriendlyError(err, 'Could not sign in right now.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-lg">
          <header className="flex items-center justify-between">
            <Link
              to="/"
              aria-label="Back to welcome"
              className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-tangerine inline-block" aria-hidden="true" />
              <span className="font-display text-title-md text-cobalt">CODEWORD</span>
            </div>
          </header>

          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm text-light-primary">
              {mode === 'register' ? 'Private patient account' : 'Patient sign in'}
            </span>
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
              {mode === 'register'
                ? 'Keep your notes private and under your control.'
                : 'Sign in to access your private notes.'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              We only ask for your Google account so you can approve or revoke doctor requests from your own session.
            </p>
          </div>

          <div className="p-gutter-md rounded-md bg-light-primary-container text-light-on-primary-container flex items-start gap-3">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-body text-body-md">
              We do not collect phone numbers, addresses, or unnecessary medical profiles. Only your exact words and optional voice note are stored.
            </p>
          </div>

          {(localError || authError) && (
            <div
              role="alert"
              className="p-4 rounded-md bg-error-container text-on-error-container font-body text-body-md"
            >
              {localError || authError}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded bg-cobalt text-on-cobalt font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep disabled:opacity-60"
            >
              <ShieldCheck className="w-5 h-5" />
              <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <p className="text-center font-body text-body-md text-light-on-surface-variant pt-1">
              {mode === 'register' ? (
                <>
                  Already have an account?{' '}
                  <Link
                    to={`/patient/login?next=${encodeURIComponent(safeNext)}`}
                    className="text-cobalt font-semibold hover:underline"
                  >
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  New to CODEWORD?{' '}
                  <Link
                    to={`/patient/register?next=${encodeURIComponent(safeNext)}`}
                    className="text-cobalt font-semibold hover:underline"
                  >
                    Create private account
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>

        <footer className="border-t border-light-outline-variant pt-4 flex flex-col gap-2 text-center">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            No AI diagnosis · No automated interpretation · Consent required
          </p>
          <Link
            to="/doctor/login"
            className="font-label text-label-sm text-cobalt hover:underline"
          >
            Are you a verified clinician? Go to Doctor Portal
          </Link>
        </footer>
      </div>
    </div>
  );
}
