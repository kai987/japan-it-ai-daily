import {test,expect} from '@playwright/test';
const base='https://kai987.github.io/Comprehensive-Japanese-JLPT-Vocabulary-Database/';
test('lexical fallback preserves lesson and speech; independent expression does not create a review reference',async({page})=>{
 const version='a'.repeat(20),files=new Map<string,string>(),buckets=new Map<number,unknown[]>(),shards=new Map<number,unknown[]>();
 const set=(path:string,obj:unknown)=>files.set(path,JSON.stringify(obj));
 function entry(id:number,word:string,reading:string,pos:string[]){
  const e={id,forms:[word],readings:[reading],pairs:[{form:word,reading}],senses:[{id:1,pos,glosses:[{lang:'eng',text:'fixture'}],restrictions:[],notes:[]}]};
  const n=id%1024,k=word.codePointAt(0)!%256;buckets.set(n,[...(buckets.get(n)??[]),e]);shards.set(k,[...(shards.get(k)??[]),[word,id,word,reading,reading,'']]);
 }
 entry(1257950,'検証','けんしょう',['n','vs']);entry(1174230,'永続','えいぞく',['n']);entry(2056760,'化','か',['suf']);
 set('manifest.json',{mode:'public',version,snapshot:'b'.repeat(64),created:'2026-12-07',entries:3,sources:['dictionary'],credits:{dictionary:'JMdict'},license:'CC BY-SA 4.0'});
 for(const [n,rows] of buckets)set(version+'/entries/'+n+'.json',rows);for(const [n,rows] of shards)set(version+'/search/'+n+'.json',rows);
 set('catalog-integrity.json',{schema:1,producer:'c'.repeat(64),files:Object.fromEntries(await Promise.all([...files].map(async ([p,s])=>{const bytes=new TextEncoder().encode(s),digest=await crypto.subtle.digest('SHA-256',bytes);return [p,{bytes:bytes.length,sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}]})))});
 await page.route(base+'data/**',route=>{const path=route.request().url().slice((base+'data/').length);return route.fulfill({status:files.has(path)?200:404,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:files.get(path)??'{}'})});
 await page.goto('/japan-it-ai-daily/japanese/2026-08-12/');
 const morph=page.locator('[data-shared-dictionary][data-word="検証する"]').first(),outer=morph.locator('xpath=ancestor::article[1]');
 const original=await outer.locator('.study-meaning').innerText(),speech=await outer.locator('[data-speech-kind="word"]').getAttribute('data-speech');
 await morph.locator('summary').click();await expect(morph.locator('[data-lexical-association]')).toHaveAttribute('data-lexical-association','suru-stem');
 await expect(morph.locator('[data-review-handoff]')).toBeVisible();
 const link=new URL((await morph.locator('[data-review-handoff]').getAttribute('href'))!);expect(new URLSearchParams(link.hash.split('?')[1]).get('entry')).toBe('1257950');
 await expect(outer.locator('.study-meaning')).toHaveText(original);await expect(outer.locator('[data-speech-kind="word"]')).toHaveAttribute('data-speech',speech!);
 await page.goto('/japan-it-ai-daily/japanese/2026-09-18/');
 const independent=page.locator('[data-shared-dictionary][data-word="永続化"]').first();
 await independent.locator('summary').click();await expect(independent.locator('[data-lexical-extension]')).toHaveAttribute('data-lexical-extension','ext:m099');
 await expect(independent.locator('[data-review-handoff]')).toHaveCount(0);
});
