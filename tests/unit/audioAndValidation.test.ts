import { describe, expect, it } from 'vitest';
import {
  formatCountdown,
  formatDuration,
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  reconstructAudioBlobFromChunks,
  splitAudioBlobToChunks,
} from '../../src/lib/audio';
import {
  doctorApplicationSchema,
  healthNoteSchema,
  issueReportSchema,
} from '../../src/lib/validation';

describe('audio helpers and limits', () => {
  it('enforces 120-second maximum voice recording limit', () => {
    expect(MAX_VOICE_SECONDS).toBe(120);
    expect(formatDuration(120)).toBe('02:00');
    expect(formatDuration(-5)).toBe('00:00');
  });

  it('formats countdowns and clamps expired times to 00:00', () => {
    const now = Date.now();
    expect(formatCountdown(new Date(now - 1000), now)).toBe('00:00');
    expect(formatCountdown(null, now)).toBe('00:00');
    expect(formatCountdown(new Date(now + 65_000), now)).toBe('01:05');
  });

  it('splits and reconstructs audio blobs faithfully across chunks', async () => {
    const bytes = new Uint8Array(650_000);
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = i % 251;
    }
    const blob = new Blob([bytes], { type: 'audio/webm' });
    const chunks = await splitAudioBlobToChunks(blob);
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    const rebuilt = reconstructAudioBlobFromChunks(
      chunks.map((dataBase64, chunkIndex) => ({ chunkIndex, dataBase64 })),
      'audio/webm',
    );
    const rebuiltBytes = new Uint8Array(await rebuilt.arrayBuffer());
    expect(rebuiltBytes.length).toBe(bytes.length);
    expect(rebuiltBytes[0]).toBe(bytes[0]);
    expect(rebuiltBytes[bytes.length - 1]).toBe(bytes[bytes.length - 1]);
  });

  it('rejects empty or oversized audio blobs', async () => {
    await expect(splitAudioBlobToChunks(new Blob([]))).rejects.toThrow(/empty/i);
    const oversized = new Blob([new Uint8Array(MAX_VOICE_BYTES + 1)], { type: 'audio/webm' });
    await expect(splitAudioBlobToChunks(oversized)).rejects.toThrow(/900 KB limit/i);
  });
});

describe('validation schemas', () => {
  it('validates symptoms list bounds, trimming, and max length', () => {
    const ok = healthNoteSchema.safeParse({
      mainConcern: 'Persistent discomfort',
      symptoms: Array.from({ length: 20 }, (_, i) => `Symptom ${i + 1}`),
      onsetDescription: '2 weeks ago',
      durationDescription: 'Daily',
      faceToFaceNote: '',
      additionalDetails: '',
      preferredLanguage: 'English',
      communicationMethod: 'write',
    });
    expect(ok.success).toBe(true);

    const tooMany = healthNoteSchema.safeParse({
      mainConcern: 'Persistent discomfort',
      symptoms: Array.from({ length: 21 }, (_, i) => `Symptom ${i + 1}`),
      preferredLanguage: 'English',
      communicationMethod: 'write',
    });
    expect(tooMany.success).toBe(false);

    const tooLongItem = healthNoteSchema.safeParse({
      mainConcern: 'Persistent discomfort',
      symptoms: ['x'.repeat(101)],
      preferredLanguage: 'English',
      communicationMethod: 'write',
    });
    expect(tooLongItem.success).toBe(false);

    const emptyItem = healthNoteSchema.safeParse({
      mainConcern: 'Persistent discomfort',
      symptoms: ['   '],
      preferredLanguage: 'English',
      communicationMethod: 'write',
    });
    expect(emptyItem.success).toBe(false);
  });

  it('validates doctor applications and issue reports', () => {
    expect(
      doctorApplicationSchema.safeParse({
        displayName: 'Dr. Patel',
        clinicName: 'City Health Clinic',
        staffId: 'MD-2041',
        specialty: 'Internal Medicine',
      }).success,
    ).toBe(true);

    expect(
      doctorApplicationSchema.safeParse({
        displayName: 'A',
        clinicName: 'C',
        staffId: '1',
      }).success,
    ).toBe(false);

    expect(issueReportSchema.safeParse('Audio stopped playing midway.').success).toBe(true);
    expect(issueReportSchema.safeParse('hi').success).toBe(false);
  });
});
