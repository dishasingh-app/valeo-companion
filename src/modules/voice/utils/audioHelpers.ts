/* eslint-disable no-bitwise -- byte-level base64 codec */
// Base64 <-> bytes for audio crossing the native bridge and the WebSocket.
// Hand-rolled (table-based) so it doesn't depend on atob/btoa and avoids
// building intermediate binary strings for every 100 ms chunk.

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const DECODE = new Uint8Array(256).fill(255);
for (let i = 0; i < ALPHABET.length; i++) DECODE[ALPHABET.charCodeAt(i)] = i;
DECODE['-'.charCodeAt(0)] = 62; // tolerate base64url
DECODE['_'.charCodeAt(0)] = 63;

export function base64ToBytes(b64: string): Uint8Array {
  let len = b64.length;
  while (len > 0 && (b64[len - 1] === '=' || b64[len - 1] === '\n')) len--;
  const out = new Uint8Array((len * 3) >> 2);
  let o = 0;
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < len; i++) {
    const v = DECODE[b64.charCodeAt(i)];
    if (v === 255) continue; // skip whitespace / junk
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  return o === out.length ? out : out.subarray(0, o);
}

export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const n = bytes.length;
  let i = 0;
  let chunk = '';
  for (; i + 2 < n; i += 3) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    chunk +=
      ALPHABET[(v >> 18) & 63] +
      ALPHABET[(v >> 12) & 63] +
      ALPHABET[(v >> 6) & 63] +
      ALPHABET[v & 63];
    if (chunk.length >= 8192) {
      parts.push(chunk);
      chunk = '';
    }
  }
  if (i < n) {
    const v = (bytes[i] << 16) | ((i + 1 < n ? bytes[i + 1] : 0) << 8);
    chunk += ALPHABET[(v >> 18) & 63] + ALPHABET[(v >> 12) & 63];
    chunk += i + 1 < n ? ALPHABET[(v >> 6) & 63] + '=' : '==';
  }
  parts.push(chunk);
  return parts.join('');
}

/** Exact-length ArrayBuffer for a (possibly offset) view, as WebSocket.send needs. */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer as ArrayBuffer;
  }
  return bytes.slice().buffer as ArrayBuffer;
}

/** Duration of a PCM16 mono buffer. */
export function pcmDurationMs(byteLength: number, sampleRate: number): number {
  return (byteLength / 2 / sampleRate) * 1000;
}

/** Above this mic level (0..1 from native) we treat the user as talking. */
export const SPEECH_LEVEL = 0.35;
