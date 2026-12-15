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
