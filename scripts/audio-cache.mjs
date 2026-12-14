import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

export const AUDIO_CACHE_VERSION = 1;
export const DEFAULT_MP3_FORMAT = Object.freeze({
  container: 'mp3',
  sampleRate: 44100,
  bitrate: '96k',
  channels: 1,
});

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalize(value[key])]),
    );
  }
  return value;
};

export const createAudioTaskHash = (payload) => createHash('sha256')
  .update(JSON.stringify(canonicalize({
    cacheVersion: AUDIO_CACHE_VERSION,
    ...payload,
  })))
  .digest('hex');

export const readJsonIfExists = (path) => {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
};

export const isReusableAudio = ({
  force,
  filePath,
  expectedHash,
  previousHash,
  legacyMatches = false,
}) => {
  if (force || !existsSync(filePath)) return false;
  if (typeof previousHash === 'string' && previousHash) return previousHash === expectedHash;
  return legacyMatches;
};

export const sameNumber = (left, right) => Number(left) === Number(right);

// The release encoder writes constant-rate MPEG-1 Layer III, with an optional
// leading ID3v2 tag. Check every frame rather than trusting manifest fields.
export function verifyReleaseMp3(bytes, name) {
  const invalid = () => { throw new Error(name + ': expected 44.1 kHz mono 96 kbps MP3'); };
  let offset = 0;
  if (bytes.toString('ascii', 0, 3) === 'ID3') {
    if (bytes.length < 10 || bytes.subarray(6, 10).some(value => value > 127)) invalid();
    offset = 10 + bytes.subarray(6, 10).reduce((size, value) => size * 128 + value, 0);
  }
  const frameBytes = Math.floor(144 * 96000 / DEFAULT_MP3_FORMAT.sampleRate);
  let frames = 0;
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length || bytes[offset] !== 255 || (bytes[offset + 1] & 0xfe) !== 0xfa
      || (bytes[offset + 2] & 0xfc) !== 0x70 || (bytes[offset + 3] & 0xc0) !== 0xc0) invalid();
    offset += frameBytes + ((bytes[offset + 2] >> 1) & 1);
    frames++;
  }
  if (frames < 2 || offset !== bytes.length) invalid();
}
