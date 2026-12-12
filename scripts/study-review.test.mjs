import {expect,test} from 'vitest';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stringify} from 'yaml';
import {surfaceReading,buildStudyArchive,frequencyFor,issueNumbers,frequencyText,rankNewGrammar,reviewCount,reviewLimits,REVIEW_POLICY} from './learning-review.mjs';
import {exportStudySnapshot} from './export-study-snapshot.mjs';
import {readContent} from './content-files.mjs';
const archive=buildStudyArchive();
test('frequency counts distinct dates, not tokens or language mirrors',()=>{
 expect(frequencyFor(['2026-09-01','2026-09-01','2026-09-02'],3)).toEqual({appearedDays:2,totalDays:3,percent:66.7,appearedDates:['2026-09-01','2026-09-02']});
 expect(()=>frequencyFor(['a'],0)).toThrow(); expect(()=>frequencyFor(['a','b'],1)).toThrow();
});
test('issue numbers count published dates even when calendar dates have gaps',()=>{
 expect(issueNumbers(['2026-09-03','2026-09-01','2026-09-01'])).toEqual({'2026-09-01':1,'2026-09-03':2});
 expect(archive.lessons['2026-09-18'].issueNumber).toBe(38);
});
test('September 18 fills 20 words and uses all six body-attested grammar candidates',()=>{
 const day=archive.lessons['2026-09-18'].zh;
 expect(day.vocabulary).toHaveLength(17); expect(day.reviewVocabulary).toHaveLength(3);
 expect(day.grammar).toHaveLength(0); expect(day.reviewGrammar).toHaveLength(6);
 expect(day.reviewGrammar.map(card => card.identity)).toEqual(['につれて','一方で','わけではない','べきだ','に対して','ために']);
});
test('review identity was introduced earlier and really occurs on its report date',()=>{
 for(const [date,day] of Object.entries(archive.lessons)) for(const locale of ['zh','ja']) for(const kind of ['Vocabulary','Grammar']){
  const newItems=day[locale][kind.toLowerCase()], reviews=day[locale]['review'+kind];
  const ids=[...newItems,...reviews].map(x=>x.identity);expect(new Set(ids).size).toBe(ids.length);
  for(const item of reviews){expect(item.studyKind).toBe('review');expect(item.firstIntroducedDate<date).toBe(true);expect(item.reportFrequency.appearedDates).toContain(date);expect(item.reviewEvidence.excerpt).toContain(item.reviewEvidence.form);if(kind==='Grammar')expect(item.reviewEvidence.sourceKind).toBe('report-body');}
 }
});
test('Chinese/Japanese mirrors share counts, identities, proof and statistics',()=>{
 for(const day of Object.values(archive.lessons)) for(const field of ['vocabulary','grammar','reviewVocabulary','reviewGrammar'])
 expect(day.zh[field].map(x=>[x.identity,x.firstIntroducedDate,x.priorAppearanceDays,x.reportFrequency,x.reviewEvidence])).toEqual(day.ja[field].map(x=>[x.identity,x.firstIntroducedDate,x.priorAppearanceDays,x.reportFrequency,x.reviewEvidence]));
});
test('frequency numerator denominator and rounded percentage are inspectable for every card',()=>{
 for(const day of Object.values(archive.lessons)) for(const field of ['vocabulary','grammar','reviewVocabulary','reviewGrammar']) for(const item of day.zh[field]){
  const f=item.reportFrequency;expect(f.appearedDays).toBe(new Set(f.appearedDates).size);expect(f.totalDays).toBe(archive.totalDays);expect(f.percent).toBe(Number((f.appearedDays/f.totalDays*100).toFixed(1)));expect(frequencyText(f)).toContain('%');
 }
});
test('introducing review does not reinstate duplicated NEW entries in history',()=>{
 for(const kind of ['vocabulary','grammar']){const ids=Object.values(archive.lessons).flatMap(day=>day.zh[kind].map(x=>x.identity));expect(new Set(ids).size).toBe(ids.length);}
});
test('snapshot uses the main report denominator, not the N1 mirror date count',()=>{
 const snap=exportStudySnapshot(archive,'a'.repeat(40));expect(snap.totalDays).toBe(Object.keys(archive.lessons).length);expect(snap.lessons['2026-09-18'].grammar).toHaveLength(6);expect(snap.sourceCommit).toBe('a'.repeat(40));
});

test('grammar is a 5–8 range, not an eight-item quota',()=>{
 for(const total of [5,6,7,8]) expect(reviewCount('grammar',2,total-2,'2026-09-18')+2).toBe(total);
 expect(reviewCount('grammar',0,3,'2026-09-18')).toBe(3);
 expect(reviewCount('grammar',5,0,'2026-09-18')).toBe(0);
 expect(reviewCount('grammar',8,20,'2026-09-18')).toBe(0);
 expect(reviewCount('grammar',9,20,'2026-09-18')).toBe(0); // Never delete source cards.
 expect(reviewCount('grammar',2,20,'2026-09-18')).toBe(6);
 expect(reviewLimits('grammar')).toMatchObject({minimum:5,maximum:8});
});
test('historical grammar is supplemented without retroactively adding vocabulary',()=>{
 let supplemented=0;
 for(const [date,day] of Object.entries(archive.lessons)) {
  if(date>=REVIEW_POLICY.effectiveFrom)continue;
  expect(day.zh.reviewVocabulary).toHaveLength(0);
  const count=day.zh.grammar.length+day.zh.reviewGrammar.length;
  expect(count).toBeLessThanOrEqual(8);
  if(day.zh.reviewGrammar.length)supplemented++;
  if(count<5)expect(day.zh.reviewGrammarNote?.length).toBeGreaterThan(20);
  else expect(day.zh.reviewGrammarNote).toBeUndefined();
 }
 expect(supplemented).toBeGreaterThan(25);
 expect(archive.lessons['2026-08-12'].zh.reviewGrammar).toHaveLength(0);
 expect(archive.lessons['2026-08-13'].zh.studyGrammarCount).toBe(6);
 expect(archive.lessons['2026-08-14'].zh.studyGrammarCount).toBe(5);
 expect(archive.lessons['2026-08-15'].zh.studyGrammarCount).toBe(3);
});
test('snapshot includes early vocabulary and complete grammar alongside the existing review lessons',()=>{
 const snapshot=exportStudySnapshot(archive,'a'.repeat(40));
 expect(Object.keys(snapshot.grammarLessons)).toEqual(Object.keys(archive.lessons));
 expect(snapshot.lessons['2026-09-09']).toBeUndefined();
 expect(snapshot.grammarLessons['2026-09-09'].grammar).toEqual([...archive.lessons['2026-09-09'].zh.grammar,...archive.lessons['2026-09-09'].zh.reviewGrammar]);
 expect(snapshot.grammarLessons['2026-08-15'].reviewGrammarNote).toBeTruthy();
 const early = Object.entries(archive.lessons).filter(([date]) => date < REVIEW_POLICY.effectiveFrom);
 expect(early).toHaveLength(37);
 expect(snapshot.historicalVocabularyLessons).toEqual(Object.fromEntries(early.map(([date, day]) => [
  date, { issueNumber: day.issueNumber, vocabulary: day.zh.vocabulary },
 ])));
});

test('issue 115 explains reading vocabulary in both languages while retaining the formal cards', () => {
 const { zh, ja } = archive.lessons['2026-12-04'];
 const forms = ['結び付いた', '追跡', '混入箇所', '作り込む', '取り除かれる', '振り分け', '採否', '寄与して', '崩壊', '書き込み', '現れず'];
 expect(zh.readingVocabulary.map(item => item.form)).toEqual(forms);
 expect(ja.readingVocabulary.map(item => item.form)).toEqual(forms);
 expect(zh.vocabulary.map(item => item.term)).toEqual(['縮む']);
 expect(zh.reviewVocabulary).toHaveLength(19);
 expect(zh.reviewVocabulary.find(item => item.term === '振り分ける')?.reviewEvidence)
   .toMatchObject({ form: '振り分け', sourceKind: 'report-body' });
});

test('historical vocabulary reviews favor lower past frequency and recognize mapped excerpt forms', () => {
 const root = mkdtempSync(join(tmpdir(), 'daily-reading-vocabulary-'));
 const date = '2026-12-05';
 const entries = [
   { form: '振り分け', term: '振り分ける', reading: 'ふりわけ', meaning: '按条件分配' },
   { form: '現れず', term: '現れる', reading: 'あらわれず', meaning: '没有出现' },
 ];
 const mirrors = [
   { ...entries[0], meaning: '条件に応じて分けること。' },
   { ...entries[1], meaning: '現れなかったという意味。' },
 ];
 try {
   cpSync('src/content', join(root, 'src/content'), { recursive: true });
   cpSync('docs/jlpt-history', join(root, 'docs/jlpt-history'), { recursive: true });
   cpSync('docs/grammar-history', join(root, 'docs/grammar-history'), { recursive: true });
   mkdirSync(join(root, 'src/data'), { recursive: true });
   cpSync('src/data/reading-vocabulary-backfill.json', join(root, 'src/data/reading-vocabulary-backfill.json'));
   const write = (collection, data, body = '') => {
     writeFileSync(join(root, 'src/content', collection, date + '.md'), `---\n${stringify(data)}---\n${body}\n`);
   };
   write('daily', {});
   write('daily-ja', {}, '設定の振り分けを検証する。期待した表示は現れず、原因を調べた。');
   const vocabulary = [{ term: '投影面', reading: 'とうえいめん', level: 'N2' }];
   write('japanese', { vocabulary, mustRememberWords: [], grammar: [], readingVocabulary: entries });
   write('japanese-ja', { vocabulary, mustRememberWords: [], grammar: [], readingVocabulary: mirrors });
   const after = buildStudyArchive(root);
   const reviews = after.lessons[date].ja.reviewVocabulary;
   const terms = reviews.map(card => card.term);
   expect(terms.indexOf('振り分ける')).toBeGreaterThanOrEqual(0);
   const rare = reviews.find(card => card.term === '振り分ける');
   const common = reviews.find(card => card.term === '検証する');
   expect(rare.priorAppearanceDays).toBeLessThan(common.priorAppearanceDays);
   expect(terms.indexOf('検証する')).toBeGreaterThan(terms.indexOf('振り分ける'));
   expect(reviews.find(card => card.term === '振り分ける').reviewEvidence.form).toBe('振り分け');
   expect(reviews.find(card => card.term === '現れる').reviewEvidence.form).toBe('現れず');
   expect(after.lessons['2026-12-04'].ja.reviewVocabulary.map(card => [card.identity, card.priorAppearanceDays]))
     .toEqual(archive.lessons['2026-12-04'].ja.reviewVocabulary.map(card => [card.identity, card.priorAppearanceDays]));
 } finally {
   rmSync(root, { recursive: true, force: true });
 }
});

test('historical and future grammar rank by earlier days and require a review use in the body', () => {
 const root = mkdtempSync(join(tmpdir(), 'daily-grammar-selection-'));
 const grammar = (pattern, level, exampleJa) => ({ pattern, level, ...(exampleJa && { exampleJa }) });
 const common = grammar('～に応じて', 'N2');
 const rare = grammar('～に沿って', 'N1');
 const lower = grammar('～に向けて', 'N3');
 const recommendationOnly = grammar('～に際して', 'N1');
 const exampleOnly = grammar('～をもとに', 'N2');
 const supplementOnly = grammar('～に基づいて', 'N2');
 const historicalCommon = grammar('～にわたって', 'N2');
 const historicalRare = grammar('～に伴って', 'N1');
 const newCommon = grammar('～に先立って', 'N1', '公開に先立って検査する。');
 const newRare = grammar('～を機に', 'N2', '移行を機に設定を見直す。記録をもとに検討する。');
 const newLower = grammar('～たびに', 'N3');
 const date = '2026-12-07';
 try {
   cpSync('docs/jlpt-history', join(root, 'docs/jlpt-history'), { recursive: true });
   cpSync('docs/grammar-history', join(root, 'docs/grammar-history'), { recursive: true });
   for (const collection of ['daily', 'daily-ja', 'japanese', 'japanese-ja'])
     mkdirSync(join(root, 'src/content', collection), { recursive: true });
   const write = (collection, day, data, body = '') => {
     writeFileSync(join(root, 'src/content', collection, day + '.md'),
       ['---', stringify(data) + '---', body, ''].join('\n'));
   };
   const writeDay = (day, body, cards = [], top = []) => {
     const terms = { '2026-12-04': '焦点', '2026-12-05': '期限', '2026-12-06': '輪郭', '2026-12-07': '効率' };
     const vocabulary = [{ term: terms[day], level: 'N2' }];
     for (const collection of ['japanese', 'japanese-ja'])
       write(collection, day, { vocabulary, grammar: cards, mustRememberWords: [] });
     write('daily', day, {});
     write('daily-ja', day, { top }, body);
   };
   const policy = JSON.parse(readFileSync('docs/jlpt-history/historical-variants.json', 'utf8'));
   const occurrences = policy.groups.flatMap(group => group.occurrences);
   for (const day of new Set(occurrences.map(item => item.date))) {
     const terms = new Set(occurrences.filter(item => item.date === day).map(item => item.term));
     write('daily', day, {});
     write('daily-ja', day, {});
     for (const collection of ['japanese', 'japanese-ja']) {
       const { vocabulary } = readContent(process.cwd(), collection, day).data;
       write(collection, day, { vocabulary: vocabulary.filter(card => terms.has(card.term)), mustRememberWords: [], grammar: [] });
     }
   }
   writeDay('2026-12-04', '規模に応じて選ぶ。公開に先立って調べる。公開に先立って確かめる。二日にわたって調べた。二日にわたって比べた。',
     [common, rare, lower, recommendationOnly, exampleOnly, supplementOnly]);
   writeDay('2026-12-05', '規模に応じて選ぶ。公開に先立って調べる。移行に伴って確認する。', [historicalCommon, historicalRare]);
   writeDay('2026-12-06', '規模に応じて選ぶ。手順に沿って進める。\n## C-1. 学習\n計画に基づいて整理する。', [],
     [{ why: '移行に際して再確認した。' }]);
   const historical = buildStudyArchive(root);
   expect(historical.lessons['2026-12-05'].ja.grammar.map(card => [card.pattern, card.priorAppearanceDays]))
     .toEqual([[historicalRare.pattern, 0], [historicalCommon.pattern, 1]]);
   expect(historical.lessons['2026-12-06'].ja.reviewGrammar.map(card => card.pattern))
     .toEqual([rare.pattern, common.pattern]);
   const body = `公開に先立って試す。移行を機に見直す。手順に沿って進め、規模に応じて配分する。公開に向けて準備する。
## C. 学習
計画に基づいて整理する。`;
   const top = [{ why: '移行に際して再確認した。' }];
   writeDay(date, body, [newCommon, newRare, newLower], top);
   expect(rankNewGrammar([newLower, newCommon, newRare], date, root).map(item => [item.pattern, item.priorAppearanceDays]))
     .toEqual([[newRare.pattern, 0], [newCommon.pattern, 2], [newLower.pattern, 0]]);
   expect(() => rankNewGrammar([rare], date, root)).toThrow(/already introduced/);
   expect(() => buildStudyArchive(root)).toThrow(/new grammar must be ordered/);
   writeDay(date, body, [newRare, newCommon, newLower], top);
   const next = buildStudyArchive(root);
   for (const locale of ['zh', 'ja']) {
     const lesson = next.lessons[date][locale];
     expect(lesson.grammar.map(card => card.pattern)).toEqual([newRare.pattern, newCommon.pattern, newLower.pattern]);
     expect(lesson.reviewGrammar.map(card => card.pattern)).toEqual([rare.pattern, common.pattern, lower.pattern]);
     expect(lesson.reviewGrammar.every(card => card.reviewEvidence.sourceKind === 'report-body')).toBe(true);
     expect(next.lessons['2026-12-06'][locale].reviewGrammar.map(card => card.pattern))
       .toEqual(historical.lessons['2026-12-06'][locale].reviewGrammar.map(card => card.pattern));
   }
   expect(exportStudySnapshot(next).grammarLessons[date].grammar.map(card => card.pattern))
     .toEqual([newRare.pattern, newCommon.pattern, newLower.pattern, rare.pattern, common.pattern, lower.pattern]);
 } finally {
   rmSync(root, { recursive: true, force: true });
 }
});

test('excerpt readings use the written form in both editions', () => {
  for (const locale of ['zh', 'ja']) {
    const items = archive.lessons['2026-12-12'][locale].readingVocabulary;
    expect(Object.fromEntries(items.map(item => [item.form, item.reading]))).toMatchObject({
      '取り込んで': 'とりこんで', '省略した': 'しょうりゃくした', '切り替え': 'きりかえ',
    });
  }
  const item = { form: '取り込んで', term: '取り込む', reading: 'とりこむ' };
  expect(() => surfaceReading('2026-12-13', item)).toThrow('must end in んで');
  expect(surfaceReading('2026-12-13', { ...item, reading: 'トリコンデ' })).toBe('トリコンデ');
});
