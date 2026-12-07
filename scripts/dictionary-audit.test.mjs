import {describe,it,expect} from 'vitest';
import {auditCards} from './dictionary-audit.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createVocabularyClient,normalize} from '../src/vendor/jlpt-vocab/client.mjs';

describe('shared dictionary advisory',()=>{
 it('keeps original labels and separates missing reading, level differences and technical words',async()=>{
  const cards=[{identity:'old-id',term:'紙',reading:'かみ',level:'N1',studyKind:'review',reportFrequency:{appearedDays:2}},{term:'紙',reading:'し',level:'N2'},{term:'IT新語',reading:'あいてぃー',level:'IT/AI'}];
  const before=JSON.stringify(cards);
  const lookup=async q=>{const yes=q.word==='紙'&&(!q.reading||q.reading==='かみ');return {status:yes?'matched':'missing',candidates:yes?[{id:1,level:'N2',pairs:[{form:'紙',reading:'かみ'}]}]:[]}};
  const result=await auditCards(cards,{metadata:{snapshot:'a',version:'b',created:'2026-12-07'},lookup,lookupMany:qs=>Promise.all(qs.map(lookup))});
  expect(result.items.map(x=>x.status)).toEqual(['matched','reading-review','missing']);
  expect(result.items[0].levelStatus).toBe('different');
  expect(result.items[0].occurrenceId).toBe('old-id');
  expect(result.items[0].recommendation).toBe('review-contextual-existing');
  expect(result.items[2].levelStatus).toBe('not-comparable');
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('vendors exact pinned SDK bytes',()=>{
  const lock=JSON.parse(readFileSync(new URL('../src/vendor/jlpt-vocab/upstream.json',import.meta.url),'utf8'));
  for(const [path,sha] of Object.entries(lock.gitBlobs)){
   const bytes=readFileSync(new URL('../src/vendor/jlpt-vocab/'+path,import.meta.url));
   expect(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')).toBe(sha);
  }
  expect(normalize('ｶﾐ')).toBe('かみ');
 });
});
