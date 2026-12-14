import { describe, expect, it } from 'vitest';
import { createAudioTaskHash, DEFAULT_MP3_FORMAT, verifyReleaseMp3 } from './audio-cache.mjs';

const basePayload = {
  scope: 'japanese-example',
  text: 'AI Agentを段階的に導入します。',
  voice: {
    styleId: 497929760,
    speakerUuid: '396a746d-742f-4e43-b722-1182a7fab9af',
    modelVersion: '1.0.0',
  },
  synthesis: {
    speedScale: 1,
    intonationScale: 1,
    volumeScale: 1,
    prePhonemeLength: 0.1,
    postPhonemeLength: 0.12,
    outputSamplingRate: 24000,
    outputStereo: false,
  },
  format: {
    container: 'mp3',
    sampleRate: 24000,
    bitrate: '96k',
    channels: 1,
  },
};

describe('audio cache hashes', () => {
  it('invalidates the old 24 kHz cache and requires the release MP3 profile', () => {
    expect(DEFAULT_MP3_FORMAT).toEqual({ container: 'mp3', sampleRate: 44100, channels: 1, bitrate: '96k' });
    expect(createAudioTaskHash({ ...basePayload, format: DEFAULT_MP3_FORMAT,
      synthesis: { ...basePayload.synthesis, outputSamplingRate: DEFAULT_MP3_FORMAT.sampleRate },
    })).not.toBe(createAudioTaskHash(basePayload));
  });

  it('is deterministic even when object key order differs', () => {
    const first = createAudioTaskHash(basePayload);
    const second = createAudioTaskHash({
      format: basePayload.format,
      synthesis: basePayload.synthesis,
      voice: basePayload.voice,
      text: basePayload.text,
      scope: basePayload.scope,
    });
    expect(second).toBe(first);
  });

  it('changes when source text changes', () => {
    expect(createAudioTaskHash({ ...basePayload, text: 'AI Agentを導入します。' }))
      .not.toBe(createAudioTaskHash(basePayload));
  });

  it('changes when voice or synthesis settings change', () => {
    expect(createAudioTaskHash({
      ...basePayload,
      synthesis: { ...basePayload.synthesis, speedScale: 1.08 },
    })).not.toBe(createAudioTaskHash(basePayload));

    expect(createAudioTaskHash({
      ...basePayload,
      voice: { ...basePayload.voice, modelVersion: '1.1.0' },
    })).not.toBe(createAudioTaskHash(basePayload));
  });
});

it('checks the rate, bitrate, channels and final frame of the release stream', () => {
  const frame = Buffer.alloc(313);
  frame.set([0xff, 0xfb, 0x70, 0xc4]);
  const padded = Buffer.alloc(314);
  padded.set([0xff, 0xfb, 0x72, 0xc4]);
  const bytes = Buffer.concat([frame, padded]);
  verifyReleaseMp3(bytes, 'valid');
  for (const [offset, value] of [[1, 0xf3], [2, 0x74], [2, 0x50], [3, 0], [315, 0x60]]) {
    const bad = Buffer.from(bytes);
    bad[offset] = value;
    expect(() => verifyReleaseMp3(bad, 'wrong')).toThrow('44.1 kHz');
  }
  expect(() => verifyReleaseMp3(bytes.subarray(0, -1), 'short')).toThrow('44.1 kHz');
});
