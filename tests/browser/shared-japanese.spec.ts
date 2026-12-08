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
 for(const status of ['reference','candidate']){
  const source=box.locator('[data-japanese-references="'+status+'"]');
  await expect(source).not.toHaveAttribute('open','');await source.locator('summary').click();
  await expect(source.locator('[data-japanese-definition]')).toBeVisible();
 }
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

for(const locale of ['zh','ja'] as const)test('readable dictionary sections expand locally and reset with the '+locale+' language choice',async({page})=>{
 let files=new Map<string,string>(),requests=0;
 await page.addInitScript(value=>localStorage.setItem('site-language',value),locale);
 await page.route(dictionaryBase+'data/**',async route=>{
  requests++;const path=route.request().url().slice((dictionaryBase+'data/').length);
  await route.fulfill({status:files.has(path)?200:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:files.get(path)??'{}'});
 });
 await page.goto('/japan-it-ai-daily/'+(locale==='ja'?'ja/':'')+'japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').first(),box=card.locator('[data-shared-dictionary]');
 const original=await card.locator('.study-meaning').innerText();
 files=(await japaneseCatalog((await box.getAttribute('data-word'))!,(await box.getAttribute('data-reading'))!,false,{mode:'reading'})).files;
 expect(requests).toBe(0);await box.locator('summary').click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','13');
 const senses=box.locator('.dictionary-sense');
 await expect(senses).toHaveCount(10);
 expect(await senses.evaluateAll(rows=>rows.map(row=>row.getAttribute('data-sense-id')))).toEqual(['1','4','5','6','7','8','9','10','11','12']);
 await expect(box.locator('[data-sense-id="4"]')).toContainText('これは独立した例文です。');
 await expect(box.locator('[data-sense-id="4"]')).toContainText(locale==='ja'?'例文のみ':'仅例句');
 await expect(box.locator('[data-sense-id="2"]')).toHaveCount(0);
 await expect(box).not.toContainText('表示してはいけない別表記');
 const empty=box.locator('[data-empty-sense-count]');
 await expect(empty).toHaveAttribute('data-empty-sense-count','2');await expect(empty).not.toHaveAttribute('open','');
 await empty.locator('summary').click();
 await expect(empty.locator('[data-empty-sense-id="3"]')).toBeVisible();await expect(empty.locator('[data-empty-sense-id="16"]')).toBeVisible();
 const handoff=await box.locator('[data-review-handoff]').getAttribute('href');expect(requests).toBe(7);
 for(const status of ['reference','candidate']){
  const source=box.locator('[data-japanese-references="'+status+'"]'),rows=source.locator('[data-japanese-definition]');
  await expect(source).toHaveAttribute('data-source-count','14');await expect(source).not.toHaveAttribute('open','');
  await expect(source.locator('summary')).toContainText('14');
  await expect(source.locator('summary')).toContainText(status==='reference'?(locale==='ja'?'語義未対応':'未对齐义项'):(locale==='ja'?'語義未確認':'待确认义项'));
  await expect(rows).toHaveCount(12);await expect(rows.first()).toBeHidden();
  await source.locator('summary').click();await expect(rows.first()).toBeVisible();
  const more=source.locator('[data-source-toggle]');await expect(more).toHaveAttribute('aria-expanded','false');await expect(more).toContainText('2');
  await more.click();await expect(rows).toHaveCount(14);await expect(more).toHaveAttribute('aria-expanded','true');
  await more.click();await expect(rows).toHaveCount(12);await expect(source).toHaveAttribute('open','');
  await more.click();await expect(rows).toHaveCount(14);
 }
 const moreSenses=box.locator('[data-sense-toggle]');await expect(moreSenses).toContainText('3');
 await moreSenses.click();await expect(senses).toHaveCount(13);await expect(moreSenses).toHaveAttribute('aria-expanded','true');
 await expect(box.locator('[data-sense-id="15"]')).toBeVisible();
 await expect(box.locator('[data-japanese-references="reference"] [data-japanese-definition]')).toHaveCount(14);
 await moreSenses.click();await expect(senses).toHaveCount(10);await moreSenses.click();await expect(senses).toHaveCount(13);
 expect(requests).toBe(7);
 await box.getByRole('button',{name:'中文',exact:true}).click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','12');await expect(senses).toHaveCount(10);
 await expect(box.locator('[data-japanese-references]')).toHaveCount(0);await expect(empty).toHaveAttribute('data-empty-sense-count','3');await expect(empty).not.toHaveAttribute('open','');
 await expect(box.locator('[data-sense-toggle]')).toHaveAttribute('aria-expanded','false');await expect(box.locator('[data-sense-toggle]')).toContainText('2');
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','11');await expect(empty).toHaveAttribute('data-empty-sense-count','4');
 await expect(senses).toHaveCount(10);await box.locator('[data-sense-toggle]').click();await expect(senses).toHaveCount(11);
 await box.getByRole('button',{name:'日本語',exact:true}).click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','13');await expect(senses).toHaveCount(10);await expect(empty).not.toHaveAttribute('open','');
 for(const status of ['reference','candidate']){
  const source=box.locator('[data-japanese-references="'+status+'"]');
  await expect(source).not.toHaveAttribute('open','');await expect(source.locator('[data-japanese-definition]')).toHaveCount(12);await expect(source.locator('[data-source-toggle]')).toHaveAttribute('aria-expanded','false');
 }
 expect(requests).toBe(7);expect(await box.locator('[data-review-handoff]').getAttribute('href')).toBe(handoff);
 await expect(card.locator('.study-meaning')).toHaveText(original);
});

test('reading counts use the real lexical sense scope before showing extra senses or source groups',async({page})=>{
 const {files}=await japaneseCatalog('検証','けんしょう',false,{mode:'suru'});let requests=0;
 await page.addInitScript(()=>localStorage.setItem('site-language','zh'));
 await page.route(dictionaryBase+'data/**',async route=>{
  requests++;const path=route.request().url().slice((dictionaryBase+'data/').length);
  await route.fulfill({status:files.has(path)?200:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:files.get(path)??'{}'});
 });
 await page.goto('/japan-it-ai-daily/japanese/2026-09-18/');
 const box=page.locator('[data-shared-dictionary][data-word="検証する"]').first();
 await box.locator('summary').click();await expect(box.locator('[data-lexical-association]')).toHaveAttribute('data-lexical-association','suru-stem');
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','11');
 await expect(box.locator('[data-empty-sense-count]')).toHaveAttribute('data-empty-sense-count','1');
 await expect(box.locator('[data-japanese-references]')).toHaveCount(0);await expect(box.locator('.dictionary-sense')).toHaveCount(10);
 await box.locator('[data-sense-toggle]').click();await expect(box.locator('.dictionary-sense')).toHaveCount(11);
 expect(await box.locator('.dictionary-sense').evaluateAll(rows=>rows.map(row=>row.getAttribute('data-sense-id')))).toEqual(['1','4','5','6','7','8','9','10','11','12','13']);
 await expect(box.locator('[data-empty-sense-id="16"]')).toHaveCount(0);expect(requests).toBe(7);
 await box.getByRole('button',{name:'中文',exact:true}).click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','10');await expect(box.locator('[data-empty-sense-count]')).toHaveAttribute('data-empty-sense-count','2');await expect(box.locator('[data-sense-toggle]')).toHaveCount(0);
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','9');await expect(box.locator('[data-empty-sense-count]')).toHaveAttribute('data-empty-sense-count','3');await expect(box.locator('.dictionary-sense')).toHaveCount(9);
 await expect(box.locator('[data-japanese-references]')).toHaveCount(0);await expect(box.locator('[data-sense-toggle]')).toHaveCount(0);expect(requests).toBe(7);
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
