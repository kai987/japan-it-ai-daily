import {test,expect,type Page} from '@playwright/test';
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

type LearningFailure='503'|'integrity';
const firstLearningExamples=['これは補足の例文です。','これは二つ目の補足例文です。','三つ目の原文も省略しません。'];
const firstLearningTranslations=(locale:'zh'|'ja')=>['这是第1义项例句的中文。','这是第1义项第2条例句的中文。','这是第1义项第3条例句的中文。'].map(text=>(locale==='ja'?'例文の中国語訳：':'例句中文：')+text);
async function learningCatalogRoute(page:Page){
 let files=new Map<string,string>(),failure:LearningFailure|undefined;
 const requests:string[]=[];
 await page.route(dictionaryBase+'data/**',async route=>{
  const path=route.request().url().slice((dictionaryBase+'data/').length);
  requests.push(path);
  const isLearning=path.endsWith('/japanese-learning.json');
  let body=files.get(path)??'{}';
  if(isLearning&&failure==='integrity'){
   // Keep valid JSON and the original inventory: only the optional file's
   // bytes are corrupted, so neither core nor Japanese data should disappear.
   const rows=JSON.parse(body);rows[0].explanationZh='损坏的数据不应进入页面';body=JSON.stringify(rows);
  }
  await route.fulfill({status:files.has(path)&&!(isLearning&&failure==='503')?200:503,
   contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});
 });
 return {requests,useFiles:(value:Map<string,string>)=>{files=value},failLearning:(value?:LearningFailure)=>{failure=value}};
}

for(const locale of ['zh','ja'] as const)test('original learning notes on '+locale+' pages preserve the lesson and render bounded text with local language changes',async({page})=>{
 const transport=await learningCatalogRoute(page),errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(value=>localStorage.setItem('site-language',value),locale);
 await page.goto('/japan-it-ai-daily/'+(locale==='ja'?'ja/':'')+'japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').first(),box=card.locator('[data-shared-dictionary]');
 const original=await card.locator('.study-meaning').innerText(),studyKind=await card.getAttribute('data-study-kind');
 const study=card.locator('.study-meta'),frequency=study.locator('.study-frequency');
 await frequency.locator('summary').click();await expect(frequency).toHaveAttribute('open','');
 const studyMarkup=await study.innerHTML(),storage=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 transport.useFiles((await japaneseCatalog((await box.getAttribute('data-word'))!,(await box.getAttribute('data-reading'))!,false,{learning:true})).files);
 expect(transport.requests).toHaveLength(0);await box.locator(':scope > summary').click();
 const sense=box.locator('[data-sense-id="1"]'),note=sense.locator('[data-japanese-learning="jmdict_ja_supplement:1:1"]');
 await expect(note).toBeVisible();await expect(box).toHaveAttribute('data-dictionary-state','done');
 await expect(note).toContainText('第1义项的中文学习说明');
 await expect(note).toContainText(locale==='ja'?'プロジェクト独自の学習補足 · AI 補助 · 未確認':'项目原创学习补充 · AI 辅助 · 未审校');
 await expect(note.getByRole('link',{name:locale==='ja'?'プロジェクト出典':'项目来源',exact:true})).toHaveAttribute('href','https://example.invalid/jmdict_ja_supplement');
 await expect(note.getByRole('link',{name:'Fixture license',exact:true})).toHaveAttribute('href','https://example.invalid/license');
 await expect(sense.locator('[data-definition-language="ja"]')).toContainText('日本語の補足説明です。');
 await expect(sense.locator('.dictionary-source-example')).toHaveText(firstLearningExamples.map(text=>(locale==='ja'?'補足例文：':'补充例句：')+text));
 const translations=firstLearningTranslations(locale);
 await expect(note.locator('.dictionary-learning-example p')).toHaveText(translations);
 const usage=note.locator('.dictionary-learning-usage');
 await expect(usage).not.toHaveAttribute('open','');await expect(usage.locator('p').first()).toBeHidden();
 await expect(usage.locator('summary')).toHaveText(locale==='ja'?'用法・組み合わせ・使い分け':'用法、搭配与辨析');
 await usage.locator('summary').click();
 await expect(usage.locator('p').first()).toHaveText('本义项的用法；<img src=x> 作为普通文字显示。');
 await expect(usage.locator('li')).toHaveText(['用語の例 — 用语示例']);
 await expect(usage.locator('p').last()).toHaveText('本义项与其他用法分开理解。');
 await expect(box.locator('img')).toHaveCount(0);await expect(box.locator('[data-japanese-learning]')).toHaveCount(1);
 await expect(box).not.toContainText('别表记的学习说明');
 expect(transport.requests).toHaveLength(8);
 expect(transport.requests.filter(path=>path.endsWith('/japanese-learning.json'))).toHaveLength(1);
 const handoff=await box.locator('[data-review-handoff]').getAttribute('href');
 await box.getByRole('button',{name:'中文',exact:true}).click();
 await expect(sense.locator('[data-definition-language="zh"]')).toContainText('中文补充释义');
 await expect(note.locator('.dictionary-learning-example p')).toHaveText(firstLearningExamples.flatMap((example,index)=>[example,translations[index]]));
 await expect(usage).not.toHaveAttribute('open','');await expect(box.locator('img')).toHaveCount(0);
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();
 await expect(sense.locator('[data-definition-language="en"]')).toContainText('fixture English definition');
 await expect(box.locator('[data-japanese-learning]')).toHaveCount(0);
 await box.getByRole('button',{name:'日本語',exact:true}).click();
 await expect(note).toBeVisible();await expect(usage).not.toHaveAttribute('open','');
 await expect(note.locator('.dictionary-learning-example p')).toHaveText(translations);
 expect(transport.requests).toHaveLength(8);expect(await box.locator('[data-review-handoff]').getAttribute('href')).toBe(handoff);
 await expect(card.locator('.study-meaning')).toHaveText(original);expect(await card.getAttribute('data-study-kind')).toBe(studyKind);
 expect(await study.innerHTML()).toBe(studyMarkup);await expect(frequency).toHaveAttribute('open','');
 const after=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 expect(after['jlpt-dictionary-language-v1']).toBe('ja');delete after['jlpt-dictionary-language-v1'];expect(after).toEqual(storage);
 expect(errors).toEqual([]);
});

for(const locale of ['zh','ja'] as const)for(const failure of ['503','integrity'] as const)test('learning '+failure+' on '+locale+' pages keeps core and Japanese data available and retries only on request',async({page})=>{
 const transport=await learningCatalogRoute(page);
 transport.failLearning(failure);
 await page.addInitScript(value=>localStorage.setItem('site-language',value),locale);
 await page.goto('/japan-it-ai-daily/'+(locale==='ja'?'ja/':'')+'japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').first(),box=card.locator('[data-shared-dictionary]');
 const original=await card.locator('.study-meaning').innerText(),studyMarkup=await card.locator('.study-meta').innerHTML();
 const storage=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 transport.useFiles((await japaneseCatalog((await box.getAttribute('data-word'))!,(await box.getAttribute('data-reading'))!,false,{learning:true})).files);
 await box.locator(':scope > summary').click();
 await expect(box.locator('[data-japanese-learning-status="error"]')).toBeVisible();
 await expect(box).toHaveAttribute('data-dictionary-state','done');
 await expect(box.locator('[data-definition-language="ja"]')).toContainText('日本語の補足説明です。');
 await expect(box.locator('[data-japanese-status="error"]')).toHaveCount(0);
 await expect(box.locator('[data-japanese-learning]')).toHaveCount(0);await expect(box).not.toContainText('损坏的数据不应进入页面');
 await expect(box.locator('[data-review-handoff]')).toBeVisible();
 const handoff=await box.locator('[data-review-handoff]').getAttribute('href');expect(transport.requests).toHaveLength(8);
 await box.getByRole('button',{name:'中文',exact:true}).click();
 await expect(box.locator('[data-definition-language="zh"]')).toContainText('中文补充释义');
 await expect(box.locator('[data-japanese-learning-status="error"]')).toBeVisible();
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();
 await expect(box.locator('[data-definition-language="en"]')).toContainText('fixture English definition');
 await expect(box.locator('[data-japanese-learning-status]')).toHaveCount(0);
 await box.getByRole('button',{name:'日本語',exact:true}).click();
 await expect(box.locator('[data-japanese-learning-status="error"]')).toBeVisible();expect(transport.requests).toHaveLength(8);
 transport.failLearning();
 await box.getByRole('button',{name:locale==='ja'?'学習補足を再試行':'重试学习补充',exact:true}).click();
 const note=box.locator('[data-japanese-learning="jmdict_ja_supplement:1:1"]');
 await expect(note).toContainText('第1义项的中文学习说明');await expect(box.locator('[data-japanese-learning-status]')).toHaveCount(0);
 await expect(box.locator('[data-definition-language="ja"]')).toContainText('日本語の補足説明です。');
 await expect(note.locator('.dictionary-learning-example p')).toHaveText(firstLearningTranslations(locale));
 await expect(box.locator('.dictionary-sense .dictionary-source-example')).toHaveText(firstLearningExamples.map(text=>(locale==='ja'?'補足例文：':'补充例句：')+text));
 expect(transport.requests.filter(path=>path.endsWith('/japanese-learning.json'))).toHaveLength(2);
 expect(await box.locator('[data-review-handoff]').getAttribute('href')).toBe(handoff);
 await expect(card.locator('.study-meaning')).toHaveText(original);expect(await card.locator('.study-meta').innerHTML()).toBe(studyMarkup);
 const after=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 delete after['jlpt-dictionary-language-v1'];expect(after).toEqual(storage);
});

for(const locale of ['zh','ja'] as const)test('learning notes on '+locale+' pages respect the real suru sense scope and reading evidence',async({page})=>{
 const transport=await learningCatalogRoute(page);
 const fixture=await japaneseCatalog('検証','けんしょう',false,{mode:'suru',learning:true});
 // The excluded note must genuinely exist in the hashed catalog so absence
 // from the DOM proves lexical scope filtering, not missing fixture data.
 expect(fixture.entry.japaneseLearningNotes?.map(note=>note.sense)).toEqual([1,2,6,14]);
 transport.useFiles(fixture.files);
 await page.addInitScript(value=>localStorage.setItem('site-language',value),locale);
 await page.goto('/japan-it-ai-daily/'+(locale==='ja'?'ja/':'')+'japanese/2026-09-18/');
 const card=page.locator('.vocabulary-card').filter({has:page.locator('[data-shared-dictionary][data-word="検証する"]')}).first();
 const box=card.locator('[data-shared-dictionary]'),original=await card.locator('.study-meaning').innerText();
 const studyMarkup=await card.locator('.study-meta').innerHTML();
 expect(transport.requests).toHaveLength(0);await box.locator(':scope > summary').click();
 await expect(box.locator('[data-lexical-association]')).toHaveAttribute('data-lexical-association','suru-stem');
 await expect(box).toHaveAttribute('data-reading','けんしょうする');
 await expect(card.locator('.study-card-header .reading')).toHaveText('（けんしょうする）');
 const handoff=new URL((await box.locator('[data-review-handoff]').getAttribute('href'))!);
 const selected=new URLSearchParams(handoff.hash.split('?')[1]);
 expect(selected.get('entry')).toBe('1');expect(selected.get('form')).toBe('検証');expect(selected.get('reading')).toBe('けんしょう');
 for(const language of ['ja','zh'] as const){
  if(language==='zh')await box.getByRole('button',{name:'中文',exact:true}).click();
  await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','11');
  await expect(box.locator('.dictionary-sense')).toHaveCount(10);await box.locator('[data-sense-toggle]').click();
  expect(await box.locator('.dictionary-sense').evaluateAll(rows=>rows.map(row=>row.getAttribute('data-sense-id')))).toEqual(['1','4','5','6','7','8','9','10','11','12','13']);
  expect(await box.locator('[data-japanese-learning]').evaluateAll(rows=>rows.map(row=>row.getAttribute('data-japanese-learning')))).toEqual(['jmdict_ja_supplement:1:1','jmdict_ja_supplement:1:6']);
  await expect(box.locator('[data-sense-id="6"] [data-japanese-learning]')).toContainText('第6义项的中文学习说明');
  await expect(box.locator('[data-sense-id="14"]')).toHaveCount(0);await expect(box.locator('[data-empty-sense-id="14"]')).toHaveCount(0);
  await expect(box.locator('[data-japanese-references]')).toHaveCount(0);
  await expect(box).not.toContainText('授業の対象外である第十四語義。');await expect(box).not.toContainText('不属于课程范围的学习说明');
  await expect(box).not.toContainText('别表记的学习说明');await expect(box).not.toContainText('这是第14义项例句的中文。');
  if(language==='zh'){
   await expect(box.locator('[data-sense-id="6"] [data-definition-language]')).toHaveCount(0);
   await expect(box.locator('[data-sense-id="6"] .dictionary-learning-example p')).toHaveText(['これは補足の例文です。',(locale==='ja'?'例文の中国語訳：':'例句中文：')+'这是第6义项例句的中文。']);
  }
 }
 await box.getByRole('button',{name:'English / 原文',exact:true}).click();
 await expect(box.locator('[data-readable-sense-count]')).toHaveAttribute('data-readable-sense-count','9');
 await expect(box.locator('[data-japanese-learning]')).toHaveCount(0);await expect(box.locator('[data-sense-id="14"]')).toHaveCount(0);
 expect(transport.requests).toHaveLength(8);
 expect(transport.requests.filter(path=>path.endsWith('/japanese-learning.json'))).toHaveLength(1);
 await expect(card.locator('.study-meaning')).toHaveText(original);expect(await card.locator('.study-meta').innerHTML()).toBe(studyMarkup);
});
