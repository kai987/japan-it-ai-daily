import { expect, it } from 'vitest';
import { jlptReading, readingOrigin } from './jlptReading';
import words from './jlpt-readings.json';
import manifest from '../../public/audio/japanese/2026-12-15/manifest.json';

it('requires an exact original, full kana and matching speech settings', () => {
  const { wordSha256: sha, reading } = manifest.items[0];
  const row = words[sha as keyof typeof words];
  expect(jlptReading(manifest, sha, reading)).toBe(readingOrigin + row[1] + '.mp3');
  expect(jlptReading(manifest, sha, reading + 'う')).toBeUndefined();
  expect(jlptReading(manifest, '0'.repeat(64), reading)).toBeUndefined();
  expect(jlptReading({ ...manifest, settings: { wordSpeed: 0.86 } }, sha, reading)).toBeUndefined();
  expect(jlptReading({ ...manifest, voice: { ...manifest.voice, styleId: 1 } }, sha, reading)).toBeUndefined();
});
