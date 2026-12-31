export const MAX_VOICE_BYTES = 900 * 1024; // 900KB total safe limit
export const CHUNK_RAW_BYTES = 95 * 1024; // ~127KB base64 per Firestore chunk doc
export const MAX_VOICE_SECONDS = 120; // 2 minutes max

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'audio/webm';
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatCountdown(expiresAt: Date | null, nowMs: number = Date.now()): string {
  if (!expiresAt) return '00:00';
  const remainingSec = Math.max(0, Math.floor((expiresAt.getTime() - nowMs) / 1000));
  const hours = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function splitAudioBlobToChunks(blob: Blob): Promise<string[]> {
  if (blob.size === 0) {
    throw new Error('The voice recording is empty.');
  }
  if (blob.size > MAX_VOICE_BYTES) {
    throw new Error('Voice recording exceeds the 900 KB limit. Please record a shorter clip.');
  }
  const buffer = await blob.arrayBuffer();
  const chunks: string[] = [];
  for (let offset = 0; offset < buffer.byteLength; offset += CHUNK_RAW_BYTES) {
    const slice = buffer.slice(offset, offset + CHUNK_RAW_BYTES);
    chunks.push(arrayBufferToBase64(slice));
  }
  if (chunks.length > 12) {
    throw new Error('Voice recording exceeds maximum chunk limit.');
  }
  return chunks;
}

export function reconstructAudioBlobFromChunks(
  chunks: Array<{ chunkIndex: number; dataBase64: string }>,
  mimeType: string,
): Blob {
  const sorted = [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);
  const parts = sorted.map((chunk) => {
    const bytes = base64ToUint8Array(chunk.dataBase64);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  });
  return new Blob(parts, { type: mimeType || 'audio/webm' });
}
