import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { DraftNoteInput, GeneratedCodeSession } from '../types/codeword';

const INITIAL_DRAFT: DraftNoteInput = {
  mainConcern: '',
  symptoms: [],
  onsetDescription: '',
  durationDescription: '',
  faceToFaceNote: '',
  additionalDetails: '',
  preferredLanguage: 'English',
  communicationMethod: 'write',
  voiceBlob: null,
  voiceMimeType: '',
  voiceDurationSeconds: 0,
  includeVoice: true,
  existingVoiceChunkCount: 0,
  voiceDirty: false,
};

interface DraftNoteContextValue {
  draft: DraftNoteInput;
  updateDraft: (patch: Partial<DraftNoteInput>) => void;
  resetDraft: () => void;
  /**
   * Ephemeral in-memory map of requestId -> raw 256-bit token session.
   * Raw tokens are NEVER persisted to Firestore or localStorage.
   */
  storeGeneratedSession: (session: GeneratedCodeSession) => void;
  getGeneratedSession: (requestId: string) => GeneratedCodeSession | undefined;
}

const DraftNoteContext = createContext<DraftNoteContextValue | null>(null);

export function DraftNoteProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<DraftNoteInput>(INITIAL_DRAFT);
  const [sessions, setSessions] = useState<Record<string, GeneratedCodeSession>>({});

  const updateDraft = useCallback((patch: Partial<DraftNoteInput>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetDraft = useCallback(() => {
    setDraft(INITIAL_DRAFT);
  }, []);

  const storeGeneratedSession = useCallback((session: GeneratedCodeSession) => {
    setSessions((prev) => ({ ...prev, [session.requestId]: session }));
  }, []);

  const getGeneratedSession = useCallback(
    (requestId: string) => sessions[requestId],
    [sessions],
  );

  const value = useMemo<DraftNoteContextValue>(
    () => ({
      draft,
      updateDraft,
      resetDraft,
      storeGeneratedSession,
      getGeneratedSession,
    }),
    [draft, updateDraft, resetDraft, storeGeneratedSession, getGeneratedSession],
  );

  return <DraftNoteContext.Provider value={value}>{children}</DraftNoteContext.Provider>;
}

export function useDraftNote(): DraftNoteContextValue {
  const ctx = useContext(DraftNoteContext);
  if (!ctx) {
    throw new Error('useDraftNote must be used within DraftNoteProvider');
  }
  return ctx;
}
