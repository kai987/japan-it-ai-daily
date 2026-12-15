import {test} from 'vitest';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {serve} from './worker.mjs';
import clips from './clips.json' with {type:'json'};
import words from '../../src/lib/jlpt-readings.json' with {type:'json'};
const bytes = Buffer.from('only this clip');
const hash = createHash('sha256').update(bytes).digest('hex');
const pack = 'a'.repeat(64);
const index = {[hash]:[pack,32,bytes.length]};
const bucket = {async get(key,options){
  assert.equal(key,'v1/'+pack+'.bin');
  assert.deepEqual(options,{range:{offset:32,length:bytes.length}});
  return new Response(bytes);
}};
const call = (range,method='GET',b=bucket,name=hash)=>serve(new Request('https://test/v1/'+name+'.mp3',
  {method,headers:range?{Range:range}:{}}),b,index);
test('only a verified clip is served, including mobile byte ranges',async()=>{
  assert.equal(await (await call()).text(),bytes.toString());
  for(const [r,want] of [['0-1','on'],['5-8','this'],['10-','clip'],['-4','clip'],['10-500','clip']]){
    const response=await call('bytes='+r);
    assert.equal(response.status,206);
    assert.equal(response.headers.get('content-type'),'audio/mpeg');
    assert.equal(await response.text(),want);
  }
  assert.equal((await call(null,'HEAD')).body,null);
  for(const r of ['0-2,4-6','-0','100-','9-4','-']) assert.equal((await call('bytes='+r)).status,416);
});
test('unknown, unavailable, corrupt and truncated media fail closed',async()=>{
  assert.equal((await call(null,'GET',bucket,pack)).status,404);
  assert.equal((await call(null,'PUT')).status,405);
  assert.equal((await call(null,'GET',{get:()=>null})).status,404);
  for(const body of [bytes.subarray(1),Buffer.alloc(bytes.length)])assert.equal((await call(null,'GET',{get:()=>new Response(body)})).status,502);
});
test('each daily reading is backed by an approved range',()=>{
  for(const [reading,sha,length,duration] of Object.values(words)){
    assert.ok(reading && duration > .18);
    assert.equal(clips[sha][2],length);
  }
});

import { resolveClip } from './catalog.mjs';
import { validJlptPath } from '../../scripts/jlpt-catalog.mjs';

test('v2 resolves only pinned shards and matching text plus byte hashes',async()=>{
  const text='めんじょ';
  const bytes=Buffer.from('changed');
  const binding='ebf2802cd28d91f373ad021fc8a6d5c524457b8bf2ef5e8279539fbfd99c502c';
  const key='ebd211b86d6c3740ce3769941e290f6928a86515b973ab21ff2b3fa38b743be7';
  const sha='6ed1affb8bfd752a41a09d22ac9186623f804f42e3981eebbd784f486a9c9711';
  const path='v2/'+binding+'/'+key+'--'+sha+'.mp3';
  assert(validJlptPath(text,path,sha));
  assert(!validJlptPath(text+'う',path,sha));
  assert(!validJlptPath(text,path,key));
  assert.equal(await resolveClip(key,key,sha,()=>assert.fail('untrusted shard')),undefined);
  await assert.rejects(resolveClip(binding,key,sha,async()=>new Response(bytes)),/Invalid index/);
});
