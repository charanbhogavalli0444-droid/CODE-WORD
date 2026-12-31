import { ArrowLeft, Shield } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { formatUserFriendlyError } from '../../lib/firebase';
import { EXPIRY_OPTIONS, LANGUAGE_OPTIONS } from '../../lib/validation';
import { listPatientAuditLogs, updateUserPreferences } from '../../services/codewordService';
import type { AccessLog } from '../../types/codeword';

export function PatientSettingsPage() {
  const { user, userProfile, refreshProfiles } = useAuth();
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [preferredLanguage, setPreferredLanguage] = useState(userProfile?.preferredLanguage || 'English');
  const [defaultCodeExpiryMinutes, setDefaultCodeExpiryMinutes] = useState(
    userProfile?.defaultCodeExpiryMinutes || 30,
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<AccessLog[]>([]);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName);
      setPreferredLanguage(userProfile.preferredLanguage);
      setDefaultCodeExpiryMinutes(userProfile.defaultCodeExpiryMinutes);
    }
  }, [userProfile]);

  useEffect(() => {
    if (!user) return;
    listPatientAuditLogs(user.uid)
      .then(setLogs)
      .catch(() => {});
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateUserPreferences(user.uid, {
        displayName: displayName.trim() || 'Patient',
        preferredLanguage,
        defaultCodeExpiryMinutes,
      });
      await refreshProfiles();
      setMessage('Privacy preferences saved.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not update settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="max-w-2xl mx-auto px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between">
          <Link
            to={user ? '/patient/dashboard' : '/'}
            aria-label="Back"
            className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <span className="font-display text-title-md text-cobalt">CODEWORD</span>
        </header>

        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Privacy &amp; settings
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Clear rules for code expiry, consent, and how your words are protected.
          </p>
        </div>

        <section className="p-gutter-lg rounded-md bg-light-primary-container text-light-on-primary-container flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 shrink-0" />
            <h2 className="font-title text-title-md">Privacy notice</h2>
          </div>
          <p className="font-body text-body-md">
            Code expiry controls how long a QR code or CODEWORD can be looked up. Consent expiry controls how long an approved doctor can read your note. Deleting a note removes its written text and voice recording chunks from active storage, while minimal non-sensitive audit logs remain append-only.
          </p>
          <p className="font-body text-body-md">
            CODEWORD preserves your exact wording with no AI chatbot, diagnosis, or automated medical interpretation.
          </p>
        </section>

        {user && (
          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-gutter-md">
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

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Display label</span>
              <input
                type="text"
                value={displayName}
                maxLength={120}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-cobalt focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Preferred language</span>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-cobalt focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Default code &amp; consent expiry</span>
              <select
                value={defaultCodeExpiryMinutes}
                onChange={(e) => setDefaultCodeExpiryMinutes(Number(e.target.value))}
                className="w-full px-4 py-3 rounded bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-cobalt focus:outline-none"
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full px-6 py-4 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save preferences'}
            </button>
          </form>
        )}

        {user && logs.length > 0 && (
          <section className="flex flex-col gap-2 border-t border-light-outline-variant pt-4">
            <h2 className="font-title text-title-md">Your activity log (no health content)</h2>
            <div className="flex flex-col divide-y divide-light-outline-variant border border-light-outline-variant rounded-md bg-light-surface">
              {logs.slice(0, 12).map((log) => (
                <div key={log.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                  <span className="font-label text-label-sm capitalize">
                    {log.action.replace(/_/g, ' ')} · {log.actorRole}
                  </span>
                  <span className="font-code text-xs tabular-nums text-light-on-surface-variant">
                    {log.timestamp.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
