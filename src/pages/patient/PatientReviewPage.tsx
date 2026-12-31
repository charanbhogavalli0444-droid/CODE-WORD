import { ArrowLeft, AudioLines, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useDraftNote } from '../../contexts/DraftNoteContext';
import { formatDuration } from '../../lib/audio';
import { formatUserFriendlyError } from '../../lib/firebase';
import { EXPIRY_OPTIONS } from '../../lib/validation';
import { createHealthNoteAndGenerateCode } from '../../services/codewordService';

export function PatientReviewPage() {
  const { user, userProfile } = useAuth();
  const { draft, updateDraft, storeGeneratedSession, resetDraft } = useDraftNote();
  const navigate = useNavigate();

  const [expiryMinutes, setExpiryMinutes] = useState<number>(
    userProfile?.defaultCodeExpiryMinutes || 30,
  );
  const hasEditedExpiryRef = useRef(false);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasEditedExpiryRef.current && userProfile?.defaultCodeExpiryMinutes) {
      setExpiryMinutes(userProfile.defaultCodeExpiryMinutes);
    }
  }, [userProfile?.defaultCodeExpiryMinutes]);

  const hasExistingSavedVoice = Boolean((draft.existingVoiceChunkCount ?? 0) > 0);
  const hasAnyVoice = Boolean(draft.voiceBlob || hasExistingSavedVoice);
  const hasContent = Boolean(draft.mainConcern.trim() || (hasAnyVoice && draft.includeVoice));

  const handleConfirm = async () => {
    if (!user) return;
    if (!hasContent) {
      setError('Please write your concern or record a voice note before continuing.');
      return;
    }
    if (!confirmed) {
      setError('Please confirm that you want to create a private CODEWORD for this note.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const session = await createHealthNoteAndGenerateCode({
        patientId: user.uid,
        draft: {
          ...draft,
          mainConcern: draft.mainConcern.trim() || 'Voice recording shared privately by patient.',
        },
        expiryMinutes,
      });
      storeGeneratedSession(session);
      resetDraft();
      navigate(`/patient/code/${session.requestId}`, { replace: true });
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not generate your CODEWORD right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-lg">
          <header className="flex items-center justify-between">
            <Link
              to="/patient/write"
              aria-label="Back to edit note"
              className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-tangerine" aria-hidden="true" />
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Step 3 of 3 · Review
              </span>
            </div>
          </header>

          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              Review your note
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Your exact words will be preserved without edits or automatic interpretation.
            </p>
          </div>

          <div className="p-4 rounded-md bg-light-primary-container text-light-on-primary-container flex items-start gap-3">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-body text-body-md">
              <strong>Nothing is shared yet.</strong> Generating a code creates a private key—your doctor can only view this after you explicitly approve access.
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          {!hasContent ? (
            <div className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant text-center flex flex-col gap-3">
              <p className="font-body text-body-md text-light-on-surface-variant">
                You haven&apos;t added a health note yet.
              </p>
              <Link
                to="/patient/create"
                className="inline-flex items-center justify-center px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg"
              >
                Start a private note
              </Link>
            </div>
          ) : (
            <article className="p-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Your concern
                </span>
                <p className="font-body text-body-md text-light-on-surface text-pretty whitespace-pre-wrap">
                  &ldquo;{draft.mainConcern || 'Voice recording shared privately by patient.'}&rdquo;
                </p>
              </div>

              <div className="h-px bg-light-outline-variant" />

              {draft.symptoms.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Symptoms
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {draft.symptoms.map((sym) => (
                      <span
                        key={sym}
                        className="px-3 py-1 rounded-full bg-light-surface border border-light-outline-variant font-label text-label-sm text-light-on-surface"
                      >
                        {sym}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(draft.onsetDescription || draft.durationDescription) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {draft.onsetDescription && (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        First noticed
                      </span>
                      <p className="font-body text-body-md text-light-on-surface">
                        {draft.onsetDescription}
                      </p>
                    </div>
                  )}
                  {draft.durationDescription && (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Duration
                      </span>
                      <p className="font-body text-body-md text-light-on-surface">
                        {draft.durationDescription}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {draft.faceToFaceNote && (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Hard to say aloud
                  </span>
                  <p className="font-body text-body-md text-light-on-surface text-pretty whitespace-pre-wrap">
                    &ldquo;{draft.faceToFaceNote}&rdquo;
                  </p>
                </div>
              )}

              {draft.additionalDetails && (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Additional details
                  </span>
                  <p className="font-body text-body-md text-light-on-surface text-pretty whitespace-pre-wrap">
                    {draft.additionalDetails}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-light-on-surface-variant text-xs">
                <span>Language: {draft.preferredLanguage || 'English'}</span>
                <span>Method: {draft.communicationMethod}</span>
              </div>

              {hasAnyVoice && (
                <>
                  <div className="h-px bg-light-outline-variant" />
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div className="flex items-center gap-2.5">
                      <AudioLines className="w-5 h-5 text-light-primary" />
                      <div className="flex flex-col">
                        <span className="font-label text-label-lg text-light-on-surface">
                          Include voice recording
                        </span>
                        <span className="font-code text-code-md tabular-nums text-light-on-surface-variant">
                          {formatDuration(draft.voiceDurationSeconds)}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.includeVoice}
                      onChange={(e) =>
                        updateDraft({
                          includeVoice: e.target.checked,
                          ...(hasExistingSavedVoice && !draft.voiceBlob ? { voiceDirty: true } : {}),
                        })
                      }
                      className="w-5 h-5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                    />
                  </label>
                </>
              )}
            </article>
          )}

          {hasContent && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Code expiration
                </span>
                <select
                  value={expiryMinutes}
                  onChange={(e) => {
                    hasEditedExpiryRef.current = true;
                    setExpiryMinutes(Number(e.target.value));
                  }}
                  className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  {EXPIRY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Expires in {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-start gap-3 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 w-5 h-5 rounded border-light-outline-variant text-cobalt focus:ring-cobalt shrink-0"
                />
                <span className="font-body text-body-md text-light-on-surface">
                  I have reviewed my exact words and want to save this note and generate a private CODEWORD.
                </span>
              </label>
            </div>
          )}
        </div>

        <footer className="flex flex-col gap-3 pt-gutter-sm">
          <button
            type="button"
            disabled={submitting || !hasContent}
            onClick={() => void handleConfirm()}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep disabled:opacity-60"
          >
            <span>{submitting ? 'Saving & generating...' : 'Confirm and generate code'}</span>
          </button>

          <Link
            to="/patient/write"
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low"
          >
            <span>Edit my note</span>
          </Link>
        </footer>
      </div>
    </div>
  );
}
