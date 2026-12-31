import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { VoiceRecorderCard } from '../../components/VoiceRecorderCard';
import { useDraftNote } from '../../contexts/DraftNoteContext';

export function PatientRecordPage() {
  const { draft, updateDraft } = useDraftNote();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const handleContinue = () => {
    setError(null);
    const hasSavedVoice = Boolean(draft.includeVoice && (draft.existingVoiceChunkCount ?? 0) > 0);
    if (!draft.voiceBlob && !hasSavedVoice && !draft.mainConcern.trim()) {
      setError('Please record a voice note or add a brief summary so your doctor knows what you want to share.');
      return;
    }
    const finalConcern = draft.mainConcern.trim() || 'Voice recording shared privately by patient.';
    updateDraft({
      communicationMethod: 'voice',
      mainConcern: finalConcern,
    });
    navigate('/patient/review');
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-lg">
          <header className="flex items-center justify-between">
            <Link
              to="/patient/create"
              aria-label="Back to method selection"
              className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-tangerine" aria-hidden="true" />
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Step 2 of 3 · Voice note
              </span>
            </div>
          </header>

          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              Record your voice
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Speak softly in a private place. Listen back before anything is saved or shared.
            </p>
          </div>

          <div className="p-4 rounded-md bg-light-primary-container text-light-on-primary-container flex items-start gap-3">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-body text-body-md">
              Recordings are stored privately and can only be played by a doctor you explicitly approve.
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          <VoiceRecorderCard
            voiceBlob={draft.voiceBlob}
            voiceDurationSeconds={draft.voiceDurationSeconds}
            voiceMimeType={draft.voiceMimeType}
            onSaveRecording={(blob, durationSeconds, mimeType) =>
              updateDraft({
                voiceBlob: blob,
                voiceDurationSeconds: durationSeconds,
                voiceMimeType: mimeType,
                includeVoice: true,
                voiceDirty: true,
              })
            }
            onDeleteRecording={() =>
              updateDraft({
                voiceBlob: null,
                voiceDurationSeconds: 0,
                voiceMimeType: '',
                includeVoice: false,
                existingVoiceChunkCount: 0,
                voiceDirty: true,
              })
            }
          />

          <label className="flex flex-col gap-2">
            <span className="font-title text-title-md text-light-on-surface">
              Short written label or context (optional)
            </span>
            <textarea
              rows={3}
              value={draft.mainConcern}
              maxLength={4000}
              onChange={(e) => updateDraft({ mainConcern: e.target.value })}
              placeholder="Optional: a few words to introduce your recording..."
              className="w-full p-4 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-body text-body-md focus:bg-light-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
        </div>

        <footer className="flex flex-col gap-3 pt-gutter-sm">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep"
          >
            <span>Review my note</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <Link
            to="/patient/write"
            className="w-full inline-flex items-center justify-center px-6 py-3 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low"
          >
            Switch to writing instead
          </Link>
        </footer>
      </div>
    </div>
  );
}
