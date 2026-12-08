import {test,expect} from '@playwright/test';
import {dictionaryBase,japaneseCatalog} from '../japanese-dictionary-fixture';

for(const locale of ['zh','ja'] as const)test('Japanese definitions preserve '+locale+' lessons and expose clear language and source choices',async({page})=>{
 let files=new Map<string,string>(),requests=0;
 await page.addInitScript(value=>localStorage.setItem('site-language',value),locale);
 await page.route(dictionaryBase+'data/**',async route=>{
  requests++;const path=route.request().url().slice((dictionaryBase+'data/').length);
  await route.fulfill({status:files.has(path)?200:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:files.get(path)??'{}'});
 });
 await page.goto('/japan-it-ai-daily/'+(locale==='ja'?'ja/':'')+'japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').first(),box=card.locator('[data-shared-dictionary]');
 const original=await card.locator('.study-meaning').innerText();
 files=(await japaneseCatalog((await box.getAttribute('data-word'))!,(await box.getAttribute('data-reading'))!)).files;
 const storage=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 expect(requests).toBe(0);await box.locator('summary').click();
 await expect(box.locator('[data-definition-language="ja"]')).toContainText('日本語の補足説明です。');
 await expect(box).toContainText(locale==='ja'?'AI 補助の学習用説明':'AI 辅助补充');
 await expect(box).toContainText(locale==='ja'?'未確認':'未审校');
 await expect(box.locator('[data-japanese-references="reference"]')).toContainText('辞書の参考説明です。');
 await expect(box.locator('[data-japanese-references="candidate"]')).toContainText('辞書の候補説明です。');
 await expect(box.locator('.dictionary-sense')).not.toContainText('辞書の候補説明です。');
 await expect(box).not.toContainText('別の表記だけの説明。');await expect(box).not.toContainText('表示してはいけない別表記の参考。');
 expect(await box.getByRole('link',{name:'Fixture WordNet',exact:true}).first().getAttribute('href')).toBe('https://example.invalid/wordnet');
 const handoff=await box.locator('[data-review-handoff]').getAttribute('href');expect(requests).toBe(7);
 await box.getByRole('button',{name:'中文',exact:true}).click();await expect(box.locator('[data-definition-language="zh"]')).toContainText('中文补充释义');
 await expect(box.locator('[data-japanese-references]')).toHaveCount(0);
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();await expect(box.locator('[data-definition-language="en"]')).toContainText('fixture English definition');
 expect(requests).toBe(7);expect(await box.locator('[data-review-handoff]').getAttribute('href')).toBe(handoff);
 await expect(card.locator('.study-meaning')).toHaveText(original);
 const after=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 expect(after['jlpt-dictionary-language-v1']).toBe('en');delete after['jlpt-dictionary-language-v1'];expect(after).toEqual(storage);
 await page.reload();const restored=page.locator('.vocabulary-card').first().locator('[data-shared-dictionary]');await restored.locator('summary').click();
 await expect(restored.getByRole('button',{name:'English / 原文',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(restored.locator('[data-definition-language="en"]')).toBeVisible();
});

for(const state of ['missing','error'] as const)test('Japanese '+state+' leaves the daily lesson and base dictionary usable',async({page})=>{
 let files=new Map<string,string>(),failSidecar=state==='error';
 await page.addInitScript(()=>localStorage.setItem('site-language','zh'));
 await page.route(dictionaryBase+'data/**',async route=>{
  const path=route.request().url().slice((dictionaryBase+'data/').length),failed=failSidecar&&path.includes('/japanese/entries/');
  await route.fulfill({status:!failed&&files.has(path)?200:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:failed?'{}':files.get(path)??'{}'});
 });
 await page.goto('/japan-it-ai-daily/japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').first(),box=card.locator('[data-shared-dictionary]');
 const original=await card.locator('.study-meaning').innerText();
 files=(await japaneseCatalog((await box.getAttribute('data-word'))!,(await box.getAttribute('data-reading'))!,state==='missing')).files;
 await box.locator('summary').click();
 await expect(box.locator('[data-japanese-status="'+state+'"]')).toBeVisible();
 await expect(box.locator('[data-definition-language="zh"]')).toContainText('中文补充释义');
 await expect(box.locator('[data-japanese-definition]')).toHaveCount(0);await expect(box.locator('[data-review-handoff]')).toBeVisible();
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();await expect(box).toContainText('fixture English definition');
 if(state==='error'){
  await box.getByRole('button',{name:'日本語',exact:true}).click();failSidecar=false;
  await box.getByRole('button',{name:'重试日语资料',exact:true}).click();
  await expect(box.locator('[data-definition-language="ja"]')).toContainText('日本語の補足説明です。');
 }
 await expect(card.locator('.study-meaning')).toHaveText(original);
});
