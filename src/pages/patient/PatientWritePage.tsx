import { ArrowLeft, ArrowRight, Plus, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { VoiceRecorderCard } from '../../components/VoiceRecorderCard';
import { useAuth } from '../../contexts/AuthContext';
import { useDraftNote } from '../../contexts/DraftNoteContext';
import { formatDuration } from '../../lib/audio';
import { formatUserFriendlyError } from '../../lib/firebase';
import {
  DEFAULT_SYMPTOM_SUGGESTIONS,
  healthNoteSchema,
  LANGUAGE_OPTIONS,
} from '../../lib/validation';
import { getHealthRequestById, saveHealthNoteDraft } from '../../services/codewordService';

export function PatientWritePage() {
  const [searchParams] = useSearchParams();
  const isGuided = searchParams.get('mode') === 'guided';
  const draftIdParam = searchParams.get('draftId');
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const { draft, updateDraft } = useDraftNote();

  const [customSymptom, setCustomSymptom] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null);
  const loadedDraftIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!draftIdParam || !user || loadedDraftIdRef.current === draftIdParam) return;
    let active = true;
    loadedDraftIdRef.current = draftIdParam;
    setLoadingDraft(true);
    setFormError(null);
    getHealthRequestById(draftIdParam)
      .then((note) => {
        if (!active) return;
        if (!note || note.patientId !== user.uid || note.status !== 'draft') {
          setFormError('That draft could not be opened for editing.');
          setLoadingDraft(false);
          return;
        }
        updateDraft({
          id: note.id,
          communicationMethod: note.communicationMethod,
          mainConcern: note.mainConcern === '(Draft note)' ? '' : note.mainConcern,
          symptoms: note.symptoms,
          onsetDescription: note.onsetDescription,
          durationDescription: note.durationDescription,
          faceToFaceNote: note.faceToFaceNote,
          additionalDetails: note.additionalDetails,
          preferredLanguage: note.preferredLanguage || userProfile?.preferredLanguage || 'English',
          voiceBlob: null,
          voiceDurationSeconds: note.voiceDurationSeconds,
          voiceMimeType: note.voiceMimeType,
          includeVoice: note.hasVoiceNote,
          existingVoiceChunkCount: note.voiceChunkCount,
          voiceDirty: false,
        });
        setLoadingDraft(false);
      })
      .catch((err) => {
        if (!active) return;
        setFormError(formatUserFriendlyError(err, 'Could not load saved draft.'));
        setLoadingDraft(false);
      });
    return () => {
      active = false;
    };
  }, [draftIdParam, user, userProfile?.preferredLanguage, updateDraft]);

  const toggleSymptom = (symptom: string) => {
    const exists = draft.symptoms.includes(symptom);
    if (exists) {
      updateDraft({ symptoms: draft.symptoms.filter((s) => s !== symptom) });
    } else if (draft.symptoms.length < 20) {
      updateDraft({ symptoms: [...draft.symptoms, symptom] });
    }
  };

  const handleAddCustomSymptom = () => {
    const trimmed = customSymptom.trim();
    if (!trimmed) return;
    if (draft.symptoms.length >= 20) {
      setFormError('You can include up to 20 symptoms.');
      return;
    }
    if (!draft.symptoms.includes(trimmed)) {
      updateDraft({ symptoms: [...draft.symptoms, trimmed] });
    }
    setCustomSymptom('');
  };

  const handleSaveDraft = async () => {
    if (!user) return;
    setFormError(null);
    setDraftSavedNotice(null);
    const candidate = {
      mainConcern: draft.mainConcern.trim() || '(Draft note)',
      symptoms: draft.symptoms,
      onsetDescription: draft.onsetDescription,
      durationDescription: draft.durationDescription,
      faceToFaceNote: draft.faceToFaceNote,
      additionalDetails: draft.additionalDetails,
      preferredLanguage: draft.preferredLanguage || userProfile?.preferredLanguage || 'English',
      communicationMethod: isGuided ? 'guided' : draft.communicationMethod,
    };
    const parsed = healthNoteSchema.safeParse(candidate);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Please check your note fields.');
      return;
    }
    setSavingDraft(true);
    try {
      const id = await saveHealthNoteDraft(user.uid, {
        ...draft,
        ...parsed.data,
      });
      const updatedChunkCount =
        !draft.includeVoice
          ? 0
          : draft.voiceDirty && draft.voiceBlob
            ? Math.max(1, Math.ceil(draft.voiceBlob.size / 600_000))
            : draft.existingVoiceChunkCount || 0;
      updateDraft({
        id,
        communicationMethod: parsed.data.communicationMethod,
        voiceDirty: false,
        existingVoiceChunkCount: updatedChunkCount,
      });
      setDraftSavedNotice('Draft saved privately to your account.');
    } catch (err) {
      setFormError(formatUserFriendlyError(err, 'Could not save draft.'));
    } finally {
      setSavingDraft(false);
    }
  };

  const handleContinue = () => {
    setFormError(null);
    const parsed = healthNoteSchema.safeParse({
      mainConcern: draft.mainConcern,
      symptoms: draft.symptoms,
      onsetDescription: draft.onsetDescription,
      durationDescription: draft.durationDescription,
      faceToFaceNote: draft.faceToFaceNote,
      additionalDetails: draft.additionalDetails,
      preferredLanguage: draft.preferredLanguage || userProfile?.preferredLanguage || 'English',
      communicationMethod: isGuided ? 'guided' : draft.communicationMethod,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Please check your note fields.');
      return;
    }
    updateDraft({
      ...parsed.data,
    });
    navigate('/patient/review');
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between">
          <Link
            to="/patient/create"
            aria-label="Back to method selection"
            className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>

          <button
            type="button"
            disabled={savingDraft}
            onClick={() => void handleSaveDraft()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{savingDraft ? 'Saving...' : 'Save draft'}</span>
          </button>
        </header>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-tangerine" aria-hidden="true" />
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Step 2 of 3 · {isGuided ? 'Guided questions' : 'Private note'}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            {isGuided ? 'Answer simple questions' : 'Write your concern'}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Take your time. Your exact words stay private until you approve sharing.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md"
          >
            {formError}
          </div>
        )}

        {loadingDraft && (
          <div role="status" className="p-3.5 rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-body-md">
            Loading your saved draft...
          </div>
        )}

        {draftSavedNotice && (
          <div
            role="status"
            className="p-3.5 rounded bg-success-container text-on-success-container font-body text-body-md"
          >
            {draftSavedNotice}
          </div>
        )}

        <main className="flex flex-col gap-gutter-lg">
          {/* Field 1: Main Concern */}
          <label className="flex flex-col gap-2">
            <span className="font-title text-title-md text-light-on-surface">
              {isGuided
                ? '1. In your own words, what brought you in today?'
                : 'What would you like your doctor to know?'}
            </span>
            <textarea
              rows={4}
              value={draft.mainConcern}
              maxLength={4000}
              onChange={(e) => updateDraft({ mainConcern: e.target.value })}
              className="w-full p-4 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-body text-body-md placeholder:text-light-on-surface-variant/60 focus:bg-light-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change"
              placeholder="Write freely, as if leaving a private note..."
            />
          </label>

          {/* Field 2: Symptoms */}
          <div className="flex flex-col gap-2">
            <span className="font-title text-title-md text-light-on-surface">
              {isGuided
                ? '2. Which symptoms feel closest to yours?'
                : 'What symptoms are you experiencing?'}
            </span>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_SYMPTOM_SUGGESTIONS.map((symptom) => {
                const selected = draft.symptoms.includes(symptom);
                return (
                  <button
                    key={symptom}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSymptom(symptom)}
                    className={`px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                      selected
                        ? 'bg-cobalt text-on-cobalt border border-cobalt'
                        : 'bg-light-surface-container-low text-light-on-surface border border-light-outline-variant hover:border-cobalt'
                    }`}
                  >
                    {symptom}
                  </button>
                );
              })}
            </div>

            {/* Custom selected symptoms not in defaults */}
            {draft.symptoms.filter((s) => !DEFAULT_SYMPTOM_SUGGESTIONS.includes(s)).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {draft.symptoms
                  .filter((s) => !DEFAULT_SYMPTOM_SUGGESTIONS.includes(s))
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSymptom(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cobalt text-on-cobalt font-label text-label-sm"
                    >
                      <span>{s}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ))}
              </div>
            )}

            <div className="flex gap-2 mt-1">
              <input
                type="text"
                value={customSymptom}
                maxLength={100}
                onChange={(e) => setCustomSymptom(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSymptom();
                  }
                }}
                placeholder="Add any other symptom..."
                className="flex-1 px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomSymptom}
                aria-label="Add symptom"
                className="inline-flex items-center justify-center w-12 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Field 3: Onset & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1.5">
              <span className="font-title text-title-md text-light-on-surface">
                {isGuided ? '3. When did it start?' : 'When did you first notice?'}
              </span>
              <input
                type="text"
                value={draft.onsetDescription}
                maxLength={500}
                onChange={(e) => updateDraft({ onsetDescription: e.target.value })}
                placeholder="e.g. About 10 days ago"
                className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-title text-title-md text-light-on-surface">
                Duration
              </span>
              <input
                type="text"
                value={draft.durationDescription}
                maxLength={200}
                onChange={(e) => updateDraft({ durationDescription: e.target.value })}
                placeholder="e.g. Ongoing / comes and goes"
                className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
          </div>

          {/* Field 4: Hard to say face-to-face */}
          <label className="flex flex-col gap-2">
            <span className="font-title text-title-md text-light-on-surface">
              {isGuided
                ? '4. Is there anything difficult to explain face-to-face?'
                : 'Is there anything you find difficult to discuss face-to-face?'}
            </span>
            <textarea
              rows={2}
              value={draft.faceToFaceNote}
              maxLength={2000}
              onChange={(e) => updateDraft({ faceToFaceNote: e.target.value })}
              placeholder="e.g. Please read this first before asking personal questions out loud."
              className="w-full p-4 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-body text-body-md focus:bg-light-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          {/* Field 5: Additional details */}
          <label className="flex flex-col gap-2">
            <span className="font-title text-title-md text-light-on-surface">
              Additional details (optional)
            </span>
            <textarea
              rows={2}
              value={draft.additionalDetails}
              maxLength={2000}
              onChange={(e) => updateDraft({ additionalDetails: e.target.value })}
              placeholder="Medications, triggers, or anything else your doctor should know..."
              className="w-full p-4 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-body text-body-md focus:bg-light-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          {/* Field 6: Preferred language */}
          <label className="flex flex-col gap-1.5">
            <span className="font-title text-title-md text-light-on-surface">
              Preferred language
            </span>
            <select
              value={draft.preferredLanguage}
              onChange={(e) => updateDraft({ preferredLanguage: e.target.value })}
              className="w-full px-4 py-3 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </label>

          {/* Existing Saved Voice Notice */}
          {!draft.voiceBlob && draft.includeVoice && (draft.existingVoiceChunkCount ?? 0) > 0 && (
            <div className="p-3.5 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-between gap-3">
              <span className="font-body text-body-md">
                Saved voice recording attached ({formatDuration(draft.voiceDurationSeconds)}). Record below to replace it.
              </span>
              <button
                type="button"
                onClick={() =>
                  updateDraft({
                    includeVoice: false,
                    voiceDurationSeconds: 0,
                    voiceMimeType: '',
                    voiceDirty: true,
                  })
                }
                className="px-3 py-1.5 rounded bg-light-surface text-error border border-error/40 font-label text-label-sm shrink-0 hover:bg-error-container"
              >
                Remove
              </button>
            </div>
          )}

          {/* Optional Voice Recording Widget */}
          <VoiceRecorderCard
            compact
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
        </main>

        <footer className="pt-gutter-sm pb-gutter-md">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep"
          >
            <span>Review my note</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </footer>
      </div>
    </div>
  );
}
