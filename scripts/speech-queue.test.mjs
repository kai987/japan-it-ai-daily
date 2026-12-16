import {test,expect,vi} from 'vitest';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// Isolate queue and journal behavior without requiring FFmpeg on unit-only runners.
vi.mock('./reuse-audio.mjs', async () => {
 const {writeFileSync} = await import('node:fs');
 return {encodeMp3:(bytes,path)=>writeFileSync(path,bytes)};
});
import {renderQueue} from './speech-queue.mjs';

test('one utterance per full fingerprint, retained after interruption and corrupt bytes rejected',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'speech-unit-'));
 try {
  const bytes=readFileSync(fileURLToPath(new URL('../public/audio/japanese/2026-09-29/interview-question-01.mp3',import.meta.url)));
  const rows=[1,1,.86].map((speedScale,i)=>({text:'隔離試験',settings:{speedScale},voice:{styleId:497929760},path:join(dir,i+'.mp3')}));
  let calls=0;
  const cache=join(dir,'scratch');mkdirSync(cache);
  const fail=async()=>{if(++calls===2)throw Error('paused');return bytes;};
  await expect(renderQueue(rows,fail,cache)).rejects.toThrow('paused');
  expect(calls).toBe(2);
  expect(readFileSync(rows[0].path)).toEqual(readFileSync(rows[1].path));
  await renderQueue(rows,fail,cache);expect(calls).toBe(3);
  await renderQueue(rows,fail,cache);expect(calls).toBe(3);
  const flags=readdirSync(cache).filter(f=>f.endsWith('.sha256'));
  expect(flags.length).toBe(2);
  writeFileSync(join(cache,flags[0]),'bad');
  await expect(renderQueue(rows,fail,cache)).rejects.toThrow('digest');
  expect(calls).toBe(3);
 } finally {rmSync(dir,{recursive:true,force:true});}
});
