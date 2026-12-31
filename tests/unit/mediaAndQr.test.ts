import { describe, expect, it, vi } from 'vitest';
import {
  buildQrRetrievalUrl,
  extractTokenFromQrPayload,
  generateCodewordDisplay,
  generateSecureToken,
  isValidCodewordFormat,
} from '../../src/lib/crypto';
import {
  attemptAudioPlayback,
  createAsyncCancellationGuard,
  stopCameraResources,
} from '../../src/lib/mediaLifecycle';

describe('QR retrieval token handling', () => {
  it('round-trips a generated QR token URL cleanly', () => {
    vi.stubGlobal('window', { location: { origin: 'https://codeword.example' } });
    try {
      const token = generateSecureToken();
      const url = buildQrRetrievalUrl(token);
      expect(extractTokenFromQrPayload(url)).toBe(token);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rejects malformed or short QR payloads and validates codeword format', () => {
    expect(extractTokenFromQrPayload('https://codeword.example/doctor/retrieve?t=short')).toBeNull();
    expect(extractTokenFromQrPayload('not a valid qr payload')).toBeNull();
    expect(isValidCodewordFormat(generateCodewordDisplay())).toBe(true);
    expect(isValidCodewordFormat('CW-BAD')).toBe(false);
  });
});

describe('async camera cleanup lifecycle', () => {
  it('invalidates in-flight camera starts after unmount or restart', () => {
    const guard = createAsyncCancellationGuard();
    const firstRun = guard.begin();
    expect(guard.isCurrent(firstRun)).toBe(true);

    const secondRun = guard.begin();
    expect(guard.isCurrent(firstRun)).toBe(false);
    expect(guard.isCurrent(secondRun)).toBe(true);

    guard.dispose();
    expect(guard.isDisposed()).toBe(true);
    expect(guard.isCurrent(secondRun)).toBe(false);
  });

  it('stops scanner controls and every video track even if controls.stop throws', () => {
    const track1 = { stop: vi.fn() };
    const track2 = { stop: vi.fn() };
    const controls = {
      stop: vi.fn(() => {
        throw new Error('already stopped');
      }),
    };
    const stream = {
      getTracks: () => [track1, track2],
    };

    stopCameraResources(controls, stream);
    expect(controls.stop).toHaveBeenCalledTimes(1);
    expect(track1.stop).toHaveBeenCalledTimes(1);
    expect(track2.stop).toHaveBeenCalledTimes(1);
  });
});

describe('verified audio playback state', () => {
  it('reports playing: true only when audio.play() resolves', async () => {
    const okAudio = { play: vi.fn().mockResolvedValue(undefined) };
    await expect(attemptAudioPlayback(okAudio)).resolves.toEqual({
      playing: true,
      error: null,
    });
  });

  it('reports playing: false with friendly error when autoplay is blocked', async () => {
    const blockedErr = new Error('Autoplay blocked');
    blockedErr.name = 'NotAllowedError';
    const audio = { play: vi.fn().mockRejectedValue(blockedErr) };
    const result = await attemptAudioPlayback(audio);
    expect(result.playing).toBe(false);
    expect(result.error).toMatch(/autoplay/i);
  });

  it('reports playing: false when audio element is missing', async () => {
    const result = await attemptAudioPlayback(null);
    expect(result.playing).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
