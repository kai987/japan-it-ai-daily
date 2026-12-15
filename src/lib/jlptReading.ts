import readings from './jlpt-readings.json';
import type { LearningManifest } from './learningAudio';

const table: Record<string, (string | number)[]> = readings;
export const readingOrigin = 'https://kai-jlpt-readings.kai987.workers.dev/v1/';

/** Link only reviewed full readings. Changed source bytes or profiles fail closed. */
export function jlptReading(manifest: Pick<LearningManifest, 'voice' | 'settings' | 'format'>, sha?: string, reading?: string) {
  const { voice, settings, format } = manifest;
  if (!sha || !reading || !Object.hasOwn(table, sha) || voice?.styleId !== 497929760 ||
    voice.speakerUuid !== '396a746d-742f-4e43-b722-1182a7fab9af' || voice.modelVersion !== '1.0.0' ||
    voice.name !== 'morioki' || voice.style !== 'ノーマル' || settings?.wordSpeed !== 1 ||
    settings.intonationScale !== 1 || format?.sampleRate !== 44100 || format.bitrate !== '96k' ||
    format.container !== 'mp3' || format.channels !== 1) return;
  const [kana, hash] = table[sha];
  if (kana === reading && typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)) return readingOrigin + hash + '.mp3';
}
