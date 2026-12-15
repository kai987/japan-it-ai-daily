import { it,expect,vi } from 'vitest';
// Routing tests run in content-only jobs too. Isolate the external decoder,
// retaining the real digest, minimum duration and RMS checks.
vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal(),
  execFileSync: (binary, args, options) => {
    expect(binary).toBe('ffmpeg');
    expect(args).toContain('-xerror');
    expect(args).toContain('s16le');
    expect(options.input).toEqual(bytes);
    return Buffer.alloc(44100, 16);
  },
}));
import { readFileSync } from 'node:fs';
import { dailyHistory, library } from './speech-library.mjs';
import { digest } from './jlpt-catalog.mjs';
import { sourceUrl } from '../src/lib/recordingSource.mjs';
import { reconcileRemoteAssets } from './remote-audio.mjs';
import { immutableAudioAssets } from './audio-publication.mjs';
const bytes=readFileSync('public/audio/japanese/2026-12-15/vocab-01.mp3');
const sha256=digest(bytes);
const text='めんじょ';
const recording=provider=>({sha256,provider,url:'https://example.com/'+provider});
it('matches the exact utterance in order, never treats damage as absence',async()=>{
  const calls=[];
  const locate=(primary,daily,n1,get=async()=>bytes)=>library({
    lookup:async()=>{calls.push('jlpt');return primary},
    daily:()=>{calls.push('it');return new Map([[text,daily]])},
    n1:async()=>{calls.push('n1');return new Map([[text,n1]])},get});
  expect((await locate(recording('jlpt'),recording('it'),recording('n1'))(text)).provider).toBe('jlpt');
  expect(calls.splice(0)).toEqual(['jlpt']);
  expect((await locate(null,recording('it'),recording('n1'))(text)).provider).toBe('it');
  expect(calls.splice(0)).toEqual(['jlpt','it']);
  expect((await locate(null,null,recording('n1'))(text)).provider).toBe('n1');
  expect(calls.splice(0)).toEqual(['jlpt','it','n1']);
  expect(await locate(null,recording('it'),recording('n1'))(text+'う')).toBeUndefined();
  await expect(locate(recording('jlpt'),null,null,async()=>Buffer.from('corrupt'))(text)).rejects.toThrow(/integrity/);
});
it('keeps source versions immutable and never repairs a shared object into this bucket',async()=>{
  const path='japanese/2026-12-15/vocab-01.mp3';
  const url='https://pub-7561025e67be4103ac4bafb331864381.r2.dev/'+path.slice(0,-4)+'--'+sha256+'.mp3';
  const m={reuse:{'2026-12-16/vocab-02.mp3':url}};
  expect(sourceUrl(m,'2026-12-16','vocab-02.mp3',sha256)).toBe(url);
  expect(()=>sourceUrl(m,'2026-12-16','vocab-02.mp3','a'.repeat(64))).toThrow();
  const assets=immutableAudioAssets(new Map([[path,{sha256,url,size:bytes.length}]]),true);
  expect(assets.size).toBe(1);
  let writes=0;
  await expect(reconcileRemoteAssets(assets,'https://example.org',()=>writes++,async()=>new Response('',{status:404}),{attempts:1})).rejects.toThrow(/Shared source/);
  expect(writes).toBe(0);
});
it('does not take a future or same-date recording for historical reuse',()=>{
  const dir='public/audio/japanese';
  const history=dailyHistory(dir,'2026-12-15');
  expect([...history.values()].every(r=>!r.url.includes('/2026-12-15/'))).toBe(true);
});
