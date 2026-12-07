import {test,expect} from '@playwright/test';
const base='https://kai987.github.io/Comprehensive-Japanese-JLPT-Vocabulary-Database/';
test('optional shared dictionary keeps lesson and audio markup intact, checks exact pair and handles failure',async({page})=>{
 const version='a'.repeat(20),snapshot='b'.repeat(64),files=new Map<string,string>();
 const set=(path:string,obj:unknown)=>files.set(path,JSON.stringify(obj));
 let requests=0,failed=false;
 await page.addInitScript(()=>localStorage.setItem('site-language','zh'));
 await page.route(base+'data/**',async route=>{
  requests++;const path=route.request().url().slice((base+'data/').length);
  if(failed||!files.has(path))return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'unavailable'});
  return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:files.get(path)!});
 });
 await page.goto('/japan-it-ai-daily/japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').first(),box=card.locator('[data-shared-dictionary]');
 await expect(box).toBeAttached();
 const original=await card.locator('.study-meaning').innerText();
 const word=(await box.getAttribute('data-word'))!,reading=(await box.getAttribute('data-reading'))!;
 const norm=(s:string)=>s.trim().normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
 set('manifest.json',{mode:'public',version,snapshot,created:'2026-12-07',entries:1,sources:['dictionary'],credits:{dictionary:'JMdict'},license:'CC BY-SA 4.0'});
 set(version+'/search/'+norm(word).codePointAt(0)!%256+'.json',[[norm(word),1,word,reading,norm(reading),'N1']]);
 set(version+'/entries/1.json',[{id:1,forms:[word],readings:[reading],pairs:[{form:word,reading}],senses:[{id:1,pos:['n'],glosses:[{lang:'eng',text:'fixture gloss'}],restrictions:[],notes:[]}]}]);
 set('catalog-integrity.json',{schema:1,producer:'c'.repeat(64),files:Object.fromEntries(await Promise.all([...files].map(async ([p,s])=>{const bytes=new TextEncoder().encode(s);const digest=await crypto.subtle.digest('SHA-256',bytes);return [p,{bytes:bytes.length,sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}]})))});
 expect(requests).toBe(0);
 await box.locator('summary').click();await expect(box).toContainText('fixture gloss');await expect(card.locator('.study-meaning')).toHaveText(original);
 expect(requests).toBe(4);
 failed=true;await page.reload();
 const retry=page.locator('.vocabulary-card').first().locator('[data-shared-dictionary]');
 await retry.locator('summary').click();await expect(retry).toContainText('词库暂时不可用');await expect(page.locator('.vocabulary-card').first().locator('.study-meaning')).toHaveText(original);
});
