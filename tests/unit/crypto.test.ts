import { describe, expect, it } from 'vitest';
import {
  extractTokenFromQrPayload,
  generateCodewordDisplay,
  generateSecureToken,
  hashAccessToken,
  hashCodewordLookup,
  isValidCodewordFormat,
  normalizeCodeword,
} from '../../src/lib/crypto';
import { formatCountdown, formatDuration } from '../../src/lib/audio';
import { doctorApplicationSchema, healthNoteSchema } from '../../src/lib/validation';

describe('CODEWORD crypto and formatting', () => {
  it('generates 256-bit URL-safe tokens that are unique', () => {
    const t1 = generateSecureToken();
    const t2 = generateSecureToken();
    expect(t1.length).toBeGreaterThanOrEqual(42);
    expect(t1).not.toBe(t2);
  });

  it('hashes tokens deterministically as 64-char SHA-256 hex', async () => {
    const token = generateSecureToken();
    const h1 = await hashAccessToken(token);
    const h2 = await hashAccessToken(token);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h1).toBe(h2);
  });

  it('generates valid human-readable CW-XXX-XXX display codes', () => {
    const code = generateCodewordDisplay();
    expect(code).toMatch(/^CW-[A-Z0-9]{3}-[A-Z0-9]{3}$/);
    expect(isValidCodewordFormat(code)).toBe(true);
  });

  it('normalizes user-typed codewords consistently for hashing', async () => {
    const normalized = normalizeCodeword('cw 7a9 2b4');
    expect(normalized).toBe('CW-7A9-2B4');
    const h1 = await hashCodewordLookup('CW-7A9-2B4');
    const h2 = await hashCodewordLookup('cw7a92b4');
    expect(h1).toBe(h2);
  });

  it('extracts tokens from full QR retrieval URLs', () => {
    const token = generateSecureToken();
    const url = `https://example.com/doctor/retrieve?t=${encodeURIComponent(token)}`;
    expect(extractTokenFromQrPayload(url)).toBe(token);
    expect(extractTokenFromQrPayload('https://example.com/other')).toBeNull();
  });

  it('formats durations and expiry countdowns', () => {
    expect(formatDuration(24)).toBe('00:24');
    expect(formatDuration(75)).toBe('01:15');
    const future = new Date(1000 * 100 + 90_000);
    expect(formatCountdown(future, 1000 * 100)).toBe('01:30');
  });

  it('validates health notes and doctor applications with Zod', () => {
    expect(
      healthNoteSchema.safeParse({
        mainConcern: 'Pain for 5 days',
        symptoms: ['Fatigue'],
        onsetDescription: '5 days ago',
        durationDescription: 'Ongoing',
        faceToFaceNote: '',
        additionalDetails: '',
        preferredLanguage: 'English',
        communicationMethod: 'write',
      }).success,
    ).toBe(true);

    expect(
      healthNoteSchema.safeParse({
        mainConcern: '   ',
        symptoms: [],
        onsetDescription: '',
        durationDescription: '',
        faceToFaceNote: '',
        additionalDetails: '',
        preferredLanguage: 'English',
        communicationMethod: 'write',
      }).success,
    ).toBe(false);

    expect(
      doctorApplicationSchema.safeParse({
        displayName: 'Dr. Kavitha Rao',
        clinicName: 'Hyderabad General Clinic',
        staffId: 'HGC-4092',
        specialty: 'General Medicine',
      }).success,
    ).toBe(true);
  });
});
