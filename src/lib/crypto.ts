const CODEWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Generates a cryptographically random 256-bit URL-safe token.
 * Raw tokens are NEVER stored in the database.
 */
export function generateSecureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Generates a random human-friendly CODEWORD display code (CW-XXX-XXX).
 * Avoids ambiguous characters (0, O, 1, I).
 */
export function generateCodewordDisplay(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 3; i += 1) {
    part1 += CODEWORD_ALPHABET[bytes[i] % CODEWORD_ALPHABET.length];
    part2 += CODEWORD_ALPHABET[bytes[i + 3] % CODEWORD_ALPHABET.length];
  }
  return `CW-${part1}-${part2}`;
}

/**
 * Generates a random safe Firestore document ID matching ^[a-zA-Z0-9_\-]+$.
 */
export function generateDocumentId(prefix = 'cw'): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `${prefix}_${bytesToHex(bytes)}`;
}

/**
 * Computes SHA-256 hex digest using Web Crypto API.
 */
export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Normalizes a human-typed CODEWORD to CW-XXX-XXX format.
 */
export function normalizeCodeword(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const withoutPrefix = cleaned.startsWith('CW') && cleaned.length === 8 ? cleaned.slice(2) : cleaned;
  if (withoutPrefix.length !== 6) {
    return raw.trim().toUpperCase();
  }
  return `CW-${withoutPrefix.slice(0, 3)}-${withoutPrefix.slice(3, 6)}`;
}

export function isValidCodewordFormat(raw: string): boolean {
  const normalized = normalizeCodeword(raw);
  return /^CW-[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(normalized);
}

export async function hashCodewordLookup(rawCode: string): Promise<string> {
  const normalized = normalizeCodeword(rawCode);
  return sha256Hex(`CW-CODE:${normalized}`);
}

export async function hashAccessToken(rawToken: string): Promise<string> {
  return sha256Hex(rawToken.trim());
}

/**
 * Extracts a secure token from either a full retrieval URL or raw token string.
 */
export function extractTokenFromQrPayload(payload: string): string | null {
  const trimmed = payload.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const tokenParam = parsed.searchParams.get('t');
    if (tokenParam && /^[A-Za-z0-9_\-]{32,128}$/.test(tokenParam)) {
      return tokenParam;
    }
    return null;
  } catch {
    // Allow direct token strings for manual testing
    if (/^[A-Za-z0-9_\-]{40,128}$/.test(trimmed)) {
      return trimmed;
    }
    return null;
  }
}

export function buildQrRetrievalUrl(rawToken: string): string {
  return `${window.location.origin}/doctor/retrieve?t=${encodeURIComponent(rawToken)}`;
}
