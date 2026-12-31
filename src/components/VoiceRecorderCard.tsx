import { Mic, Pause, Play, RotateCcw, Square, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatDuration,
  getSupportedAudioMimeType,
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
} from '../lib/audio';
import { attemptAudioPlayback } from '../lib/mediaLifecycle';

interface VoiceRecorderCardProps {
  voiceBlob: Blob | null;
  voiceDurationSeconds: number;
  voiceMimeType: string;
  onSaveRecording: (blob: Blob, durationSeconds: number, mimeType: string) => void;
  onDeleteRecording: () => void;
  compact?: boolean;
}

export function VoiceRecorderCard({
  voiceBlob,
  voiceDurationSeconds,
  onSaveRecording,
  onDeleteRecording,
  compact = false,
}: VoiceRecorderCardProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'recorded'>(
    voiceBlob ? 'recorded' : 'idle',
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(voiceDurationSeconds || 0);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!voiceBlob) {
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setIsPlaying(false);
      setStatus((prev) => (prev === 'recorded' ? 'idle' : prev));
      return;
    }
    const url = URL.createObjectURL(voiceBlob);
    setAudioUrl(url);
    setIsPlaying(false);
    setStatus('recorded');
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [voiceBlob]);

  useEffect(() => {
    if (!voiceBlob) {
      setElapsedSeconds((prev) => (status === 'idle' ? 0 : prev));
      return;
    }
    if (status === 'recorded') {
      setElapsedSeconds(voiceDurationSeconds);
    }
  }, [voiceBlob, voiceDurationSeconds, status]);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
      stopTracks();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, [clearTimer, stopTracks]);

  const startTimer = useCallback(() => {
    clearTimer();
    timerRef.current = window.setInterval(() => {
      elapsedRef.current += 1;
      if (mountedRef.current) {
        setElapsedSeconds(elapsedRef.current);
      }
      if (elapsedRef.current >= MAX_VOICE_SECONDS && mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    }, 1000);
  }, [clearTimer]);

  const handleStart = async () => {
    setError(null);
    setIsPlaying(false);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const mimeType = getSupportedAudioMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType,
          audioBitsPerSecond: 24000,
        });
      } catch {
        recorder = new MediaRecorder(stream);
      }

      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        clearTimer();
        stopTracks();
        if (!mountedRef.current) return;
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size === 0) {
          setError('No audio was captured. Please try recording again.');
          setStatus('idle');
          return;
        }
        if (blob.size > MAX_VOICE_BYTES) {
          setError('Recording is too large. Please keep it shorter than 2 minutes.');
          setStatus('idle');
          return;
        }
        const finalDuration = Math.min(MAX_VOICE_SECONDS, Math.max(1, elapsedRef.current));
        onSaveRecording(blob, finalDuration, finalMime);
        setStatus('recorded');
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setStatus('recording');
      startTimer();
    } catch (err) {
      stopTracks();
      if (!mountedRef.current) return;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('Microphone permission was denied. Please allow access in browser settings or write your note instead.');
      } else if (name === 'NotFoundError') {
        setError('No microphone detected on this device.');
      } else {
        setError('Unable to access microphone. Please check your device settings.');
      }
    }
  };

  const handlePauseResume = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      recorder.pause();
      clearTimer();
      setStatus('paused');
    } else if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      recorder.resume();
      startTimer();
      setStatus('recording');
    }
  };

  const handleStop = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const handleDelete = () => {
    setError(null);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    onDeleteRecording();
    setStatus('idle');
  };

  const togglePlayback = async () => {
    if (!audioRef.current) return;
    setError(null);
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      const res = await attemptAudioPlayback(audioRef.current);
      if (!mountedRef.current) return;
      setIsPlaying(res.playing);
      if (res.error) {
        setError(res.error);
      }
    }
  };

  const barHeights = [12, 24, 16, 28, 20, 12, 24, 16, 20, 10, 22, 14];

  return (
    <section
      className={`${compact ? 'p-4' : 'p-gutter-lg'} rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-3`}
      aria-label="Voice recording"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-label-lg text-light-on-surface">
          {compact ? 'Optional voice note' : 'Private voice recording'}
        </span>
        <span className="font-code text-code-md tabular-nums text-light-primary">
          {formatDuration(elapsedSeconds)}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded bg-error-container text-on-error-container font-body text-body-md"
        >
          {error}
        </div>
      )}

      {status === 'idle' && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-cobalt text-on-cobalt shrink-0 transition-colors duration-state-change hover:bg-cobalt-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
            aria-label="Start voice recording"
          >
            <Mic className="w-5 h-5" />
          </button>
          <div className="flex-1 flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface">Tap to record</span>
            <span className="font-body text-body-md text-light-on-surface-variant">
              Up to 2 minutes. Only shared after your consent.
            </span>
          </div>
        </div>
      )}

      {(status === 'recording' || status === 'paused') && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-error text-on-error shrink-0 hover:opacity-90"
            aria-label="Stop recording"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={handlePauseResume}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface shrink-0 hover:bg-light-surface-container"
            aria-label={status === 'paused' ? 'Resume recording' : 'Pause recording'}
          >
            {status === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <div className="flex-1 flex items-center gap-1 h-8 px-2" aria-hidden="true">
            {barHeights.map((h, i) => (
              <span
                key={i}
                className={`w-1 rounded-full ${
                  i % 4 === 3 ? 'bg-tangerine' : 'bg-light-primary'
                } ${status === 'recording' ? 'opacity-100' : 'opacity-40'}`}
                style={{ height: `${h}px` }}
              />
            ))}
          </div>
          <span className="font-label text-label-sm text-light-primary shrink-0">
            {status === 'paused' ? 'Paused' : 'Recording'}
          </span>
        </div>
      )}

      {status === 'recorded' && audioUrl && (
        <div className="flex flex-col gap-3">
          <audio
            ref={audioRef}
            src={audioUrl}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onError={() => {
              setIsPlaying(false);
              setError('Could not play back recording in this browser.');
            }}
            className="hidden"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlayback}
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-cobalt text-on-cobalt shrink-0 hover:bg-cobalt-deep"
              aria-label={isPlaying ? 'Pause playback' : 'Play recording'}
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>
            <div className="flex-1 flex items-center gap-1 h-8 px-2" aria-hidden="true">
              {barHeights.map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full ${
                    i % 4 === 3 ? 'bg-tangerine' : i % 2 === 0 ? 'bg-light-primary/60' : 'bg-light-primary'
                  }`}
                  style={{ height: `${h}px` }}
                />
              ))}
            </div>
            <span className="font-label text-label-sm text-success shrink-0">Ready</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-sm hover:bg-light-surface-container"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Re-record
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-error/40 bg-light-surface text-error font-label text-label-sm hover:bg-error-container"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
