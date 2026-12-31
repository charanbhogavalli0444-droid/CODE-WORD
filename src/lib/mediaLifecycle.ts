export interface StoppableControls {
  stop: () => void;
}

export interface StoppableStream {
  getTracks: () => ReadonlyArray<{ stop: () => void }>;
}

/**
 * Safely stops a scanner control handle and all tracks on a MediaStream.
 */
export function stopCameraResources(
  controls: StoppableControls | null | undefined,
  stream: StoppableStream | null | undefined,
): void {
  if (controls) {
    try {
      controls.stop();
    } catch {
      // Ignore double-stop errors during teardown.
    }
  }
  if (stream) {
    try {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    } catch {
      // Ignore track teardown errors.
    }
  }
}

/**
 * Creates a monotonic async run token guard so stale camera start promises
 * clean up immediately instead of updating state after unmount or restart.
 */
export function createAsyncCancellationGuard() {
  let currentId = 0;
  let disposed = false;

  return {
    begin(): number {
      currentId += 1;
      return currentId;
    },
    cancel(): void {
      currentId += 1;
    },
    dispose(): void {
      disposed = true;
      currentId += 1;
    },
    isCurrent(runId: number): boolean {
      return !disposed && runId === currentId;
    },
    isDisposed(): boolean {
      return disposed;
    },
  };
}

/**
 * Attempts HTMLAudioElement playback and returns true only if playback actually starts.
 */
export async function attemptAudioPlayback(
  audio: { play: () => Promise<void> } | null | undefined,
): Promise<{ playing: boolean; error: string | null }> {
  if (!audio) {
    return { playing: false, error: 'Audio player is not ready yet.' };
  }
  try {
    await audio.play();
    return { playing: true, error: null };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError') {
      return {
        playing: false,
        error: 'Playback was blocked by browser autoplay rules. Tap play again to listen.',
      };
    }
    return {
      playing: false,
      error: 'Could not play back this audio recording in your browser.',
    };
  }
}
