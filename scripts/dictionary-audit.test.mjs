import {describe,it,expect} from 'vitest';
import {auditCards} from './dictionary-audit.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {normalize} from '../src/vendor/jlpt-vocab/client.mjs';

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
 it('adds a verified suru candidate without rewriting the original word or reading',async()=>{
  const cards=[{identity:'検証する',term:'検証する',reading:'けんしょうする',studyKind:'new'}];
  const lookup=async q=>({status:q.word==='検証'?'matched':'missing',candidates:q.word==='検証'?[{id:1257950,pairs:[{form:'検証',reading:'けんしょう'}]}]:[]});
  const entry={id:1257950,pairs:[{form:'検証',reading:'けんしょう'}],senses:[{id:1,pos:['vs'],restrictions:[],glosses:[]}]};
  const a=await auditCards(cards,{metadata:{snapshot:'a',version:'b',created:'2026-12-07'},lookup,lookupMany:qs=>Promise.all(qs.map(lookup)),getEntry:async()=>entry});
  expect(a.items[0].status).toBe('missing');expect(a.items[0].lexicalResolution.status).toBe('morphology');expect(a.items[0].lexicalResolution.candidates[0].id).toBe(1257950);
  expect(a.items[0].word).toBe('検証する');expect(a.items[0].reading).toBe('けんしょうする');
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
