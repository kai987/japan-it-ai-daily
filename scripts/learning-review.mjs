import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { contentDates, contentDirs, readContent } from './content-files.mjs';
import { checkDays, makeLexicalKey } from './check-jlpt-history.mjs';
import { historicalVocabularyRules, loadLexicalIdentityPolicy } from './lexical-identity-policy.mjs';
import { makeGrammarKey } from './check-grammar-history.mjs';

export const REVIEW_POLICY = {
  effectiveFrom: '2026-09-18', vocabularyTarget: 20,
  grammarEffectiveFrom: '2026-08-12', grammarMinimum: 5, grammarMaximum: 8,
  // Compatibility for snapshot consumers: this is a ceiling, not a quota.
  grammarTarget: 8,
};
const authoredGrammarOrderFrom = '2026-12-07';
const levelPriority = level => ['N1', 'N2'].includes(level) ? 0 : 1;
export const byLowFrequency = (a, b) =>
  levelPriority(a.level) - levelPriority(b.level) || a.priorAppearanceDays - b.priorAppearanceDays;
export function reviewLimits(kind, policy = REVIEW_POLICY) {
  return kind === 'grammar'
    ? { from: policy.grammarEffectiveFrom, minimum: policy.grammarMinimum, maximum: policy.grammarMaximum }
    : { from: policy.effectiveFrom, minimum: policy.vocabularyTarget, maximum: policy.vocabularyTarget };
}
export function reviewCount(kind, freshCount, candidateCount, date, policy = REVIEW_POLICY) {
  const limits = reviewLimits(kind, policy);
  return date < limits.from ? 0 : Math.min(candidateCount, Math.max(0, limits.maximum - freshCount));
}
export const FREQUENCY_SCOPE = '日文日报正文、推荐理由及学习卡片（新学＋复习）；同一天和中日镜像只计一次。不含外链全文。';
const clean = (s = '') => s.normalize('NFKC').replace(/\*\*|`/g, '').replace(/\s+/gu, ' ').trim();
const escaped = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dateOf = value => value instanceof Date ? value.toISOString().slice(0,10) : String(value).slice(0,10);
export function issueNumbers(dates) {
  return Object.fromEntries([...new Set(dates.map(dateOf))].sort().map((date, i) => [date, i + 1]));
}
export function frequencyFor(dates, totalDays, appearanceForms = new Map()) {
  const appearedDates = [...new Set(dates)].sort();
  if (!Number.isInteger(totalDays) || totalDays < 1 || appearedDates.length > totalDays) throw new Error('Invalid report-frequency denominator');
  const forms = Object.fromEntries(appearedDates.map(date => [date, appearanceForms.get(date)]).filter(([, form]) => typeof form === 'string' && form.length));
  const frequency = { appearedDays: appearedDates.length, totalDays, percent: Number((appearedDates.length / totalDays * 100).toFixed(1)), appearedDates };
  return Object.keys(forms).length ? { ...frequency, appearanceForms: forms } : frequency;
}
export function frequencyText(frequency, locale = 'zh') {
  return `${locale === 'ja' ? '出現頻度' : '出现频率'}：${frequency.percent.toFixed(1)}%（${frequency.appearedDays}/${frequency.totalDays}${locale === 'ja' ? '日' : '天'}）`;
}
function formsFor(card, kind, rules, key) {
  const label = kind === 'vocabulary' ? card.term : card.pattern;
  const id = key(label);
  const forms = new Set([id, clean(label).replace(/[~～〜…]/gu, '')]);
  for (const [form, target] of Object.entries(rules.aliases || {})) if (key(target) === id) forms.add(form);
  if (kind === 'vocabulary') {
    // サ変名詞の活用は名詞部分で照合。五段は長い語だけ、明示された活用語幹を使う。
    if (/する$/.test(label)) forms.add(label.slice(0, -2));
    const endings = { 'う':['い','わ','え','お','った','って'], 'く':['き','か','け','こ','いた','いて'], 'ぐ':['ぎ','が','げ','ご','いだ','いで'], 'す':['し','さ','せ','そ','した','して'], 'つ':['ち','た','て','と','った','って'], 'ぬ':['に','な','ね','の','んだ','んで'], 'ぶ':['び','ば','べ','ぼ','んだ','んで'], 'む':['み','ま','め','も','んだ','んで'], 'る':['り','ら','れ','ろ','った','って'] };
    if ((card.partOfSpeech || '').includes('五段') && label.length >= 4) for (const end of endings[label.at(-1)] || []) forms.add(label.slice(0,-1) + end);
  } else if (id === 'ために') {
    forms.add('ための'); // 目的を表す同じ文型の名詞修飾形
  }
  return [...forms].map(clean).filter(x => x.length >= 2).sort((a,b) => b.length - a.length);
}
export function matcherFor(card, kind, rules, key) {
  const id = key(kind === 'vocabulary' ? card.term : card.pattern);
  const forms = formsFor(card, kind, rules, key);
  const patterns = forms.map(form => {
      let pattern = escaped(form);
      // Similar-looking, different-function grammar must not be merged.
      if (kind === 'grammar' && id === 'つつ') pattern += '(?!も|ある|あり|あっ)';
      if (kind === 'grammar' && id === 'わけではない') pattern = '(?<!ない)' + pattern;
      if (kind === 'grammar' && id === '限り') {
        // The positive continuing condition is distinct from に限り (restriction),
        // ない限り (unless), 限りでは (scope), and inflected 限る in とは限りません.
        pattern = '(?<!に|ない)' + pattern + '(?!で|ま[すせし]|な[いく])';
      }
      if (kind === 'grammar' && id === '上で') {
        // This registry identity is V-dictionary + 上で, not a location
        // (エディター上で / 300人以上で) or the separate V-past + 上で.
        pattern = '(?<![ただ])' + pattern;
        if (/^(?:上で|うえで)$/.test(form)) pattern = '(?<=[うくぐすつぬぶむる])' + pattern;
      }
      // The short conjunctive alias must not match the lexical verb 加える.
      if (kind === 'grammar' && id === 'に加えて' && form === 'に加え') pattern += '(?!る)';
      // を通した is a noun-modifying means expression; 通しただけ is a completed lexical action.
      if (kind === 'grammar' && id === 'を通じて' && form === 'を通した') pattern += '(?!だけ)';
      if (kind === 'grammar' && id === 'に至る') pattern += '(?!まで)';
      if (kind === 'grammar' && id === 'かねる') pattern += '(?!ない)';
      return {form, regex:new RegExp(pattern,'u')};
  });
  return (text) => {
    const input = text; // All caller corpus chunks are normalized once when loaded.
    for (const {form,regex} of patterns) {
      if (!input.includes(form)) continue;
      const match = regex.exec(input);
      if (match) return { form: match[0], excerpt: input.length <= 280 ? input : '…' + input.slice(Math.max(0,match.index-65), Math.min(input.length,match.index+match[0].length+120)) + '…' };
    }
    return null;
  };
}
function corpusFor(files) {
  const ja = files['daily-ja'];
  // Ignore generated review material and Chinese translations, URLs and code.
  const prose = ja.body.split(/^#{1,2}\s+C(?:[.．]|-1\b)/m)[0]
    .replace(/```[\s\S]*?```/g,'').replace(/^#{1,6}[^\n]*$/gm,'').replace(/https?:\/\/\S+/g,'');
  const chunks = prose.split(/\n|(?<=。)/u).map(clean).filter(Boolean).map(text => ({text, sourceKind:'report-body'}));
  chunks.push(...(ja.data.top || []).map(item => ({text:clean(item.why || ''), sourceKind:'article-summary'})));
  for (const dir of ['japanese','japanese-ja']) for (const kind of ['vocabulary','grammar'])
    for (const item of files[dir].data[kind] || []) if (item.exampleJa) chunks.push({text:clean(item.exampleJa), sourceKind:'learning-example'});
  return chunks;
}
// Card text contributes to frequency. Review eligibility uses separate evidence
// from the current issue, with report-body evidence required for grammar.
function cardTexts(card) {
  return [card.term,card.pattern,card.reading,card.meaning,card.structure,card.usage,card.note,card.nuance,card.exampleJa,card.exampleMeaning,...(card.collocations||[])].filter(value=>typeof value==='string' && value.trim()).map(clean);
}
function studyCorpus(files) {
  const corpus = corpusFor(files);
  const learning = files['japanese-ja'].data;
  const cardCorpus = [...(learning.vocabulary || []), ...(learning.grammar || [])].flatMap(cardTexts).join('\n');
  return { corpus, corpusBlock: corpus.map(chunk => chunk.text).join('\n'), cardCorpus };
}
export function rankNewGrammar(candidates, date, root = process.cwd()) {
  const parsedDate = new Date(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isFinite(+parsedDate) || parsedDate.toISOString().slice(0, 10) !== date)
    throw new Error('Expected a valid target date in YYYY-MM-DD format');
  if (!Array.isArray(candidates)) throw new Error('Expected a JSON array of grammar candidates');
  const rules = JSON.parse(readFileSync(join(root, 'docs/grammar-history/identity-rules.json'), 'utf8'));
  const key = makeGrammarKey(rules);
  const dates = contentDates(root).filter(day => day < date);
  if (!dates.length) throw new Error('No earlier report history for grammar selection');
  const seen = new Set();
  const entries = candidates.map(card => {
    const identity = key(card.pattern);
    if (typeof card.level !== 'string' || !card.level.trim()) throw new Error(`Missing reference level for ${card.pattern}`);
    if (seen.has(identity)) throw new Error(`Repeated grammar candidate: ${card.pattern}`);
    seen.add(identity);
    return { pattern: card.pattern, level: card.level, match: matcherFor(card, 'grammar', rules, key), appearedDates: [] };
  });
  for (const day of dates) {
    const files = Object.fromEntries(contentDirs.map(dir => [dir, readContent(root, dir, day)]));
    for (const card of files['japanese-ja'].data.grammar) {
      if (seen.has(key(card.pattern))) throw new Error(`Grammar candidate already introduced on ${day}: ${card.pattern}`);
    }
    const { corpus, corpusBlock, cardCorpus } = studyCorpus(files);
    for (const entry of entries) {
      if ((entry.match(corpusBlock) && corpus.some(chunk => entry.match(chunk.text))) || entry.match(cardCorpus))
        entry.appearedDates.push(day);
    }
  }
  return entries.map(({ match, ...entry }) => ({ ...entry, priorAppearanceDays: entry.appearedDates.length }))
    .sort(byLowFrequency);
}
function normalizedCard(card, locale, extra) {
  const out = { ...card, ...extra };
  if (locale === 'zh') {
    out.meaning = card.meaningZh; out.note = card.noteZh; out.nuance = card.nuanceZh;
    out.usage = card.usageZh; out.exampleMeaning = card.exampleZh;
  }
  return out;
}
// Published learning files are immutable audio inputs. Correct only the reviewed
// excerpt readings, and only while the archived form and reading still match.
const excerptCorrections = new Map([
  ['2026-12-12/取り込んで/取り込む/とりこむ', 'とりこんで'],
  ['2026-12-12/省略した/省略する/しょうりゃくする', 'しょうりゃくした'],
  ['2026-12-12/切り替え/切り替える/きりかえる', 'きりかえ'],
]);

export function surfaceReading(date, { form, term, reading }) {
  const corrected = excerptCorrections.get([date, form, term, reading].join('/')) ?? reading;
  // Check visible okurigana without guessing how to pronounce the kanji stem.
  const ending = form.normalize('NFKC').match(/[ぁ-ゖ]+$/u)?.[0];
  const kana = corrected.normalize('NFKC').replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96));
  if (ending && !kana.endsWith(ending)) {
    throw new Error(`${date}: reading for ${form} must end in ${ending}, got ${reading}`);
  }
  return corrected;
}

function readingVocabularyFor(day, backfill, lexicalKey) {
  const recorded = backfill[day.date] ?? [];
  const zh = day.files.japanese.data.readingVocabulary ?? recorded.map(({ zh, ja, ...item }) => ({ ...item, meaning: zh }));
  const ja = day.files['japanese-ja'].data.readingVocabulary ?? recorded.map(({ zh, ja, ...item }) => ({ ...item, meaning: ja }));
  const evidence = new Map();
  if (!Array.isArray(zh) || !Array.isArray(ja) || zh.length !== ja.length) {
    throw new Error(`${day.date}: reading vocabulary counts differ`);
  }
  for (const [index, item] of zh.entries()) {
    const mirror = ja[index];
    if (['form', 'term', 'reading'].some(field => typeof item[field] !== 'string' || !item[field].trim() || item[field] !== mirror[field])
        || [item.meaning, mirror.meaning].some(meaning => typeof meaning !== 'string' || !meaning.trim())) {
      throw new Error(`${day.date}: invalid bilingual reading vocabulary at ${index + 1}`);
    }
    const reading = surfaceReading(day.date, item);
    zh[index] = { ...item, reading };
    ja[index] = { ...mirror, reading };
    const identity = lexicalKey(item.term), form = clean(item.form);
    const chunk = day.corpus.find(chunk => chunk.sourceKind === 'report-body' && chunk.text.includes(form));
    if (!identity || evidence.has(identity) || !chunk) {
      throw new Error(`${day.date}: duplicate reading entry or missing report evidence for ${item.form}`);
    }
    evidence.set(identity, { form, excerpt: chunk.text, sourceKind: chunk.sourceKind });
  }
  return { zh, ja, evidence };
}
export function buildStudyArchive(root = process.cwd()) {
  const dates = contentDates(root);
  if (!dates.length) throw new Error('No dated four-file reports');
  const numbers = issueNumbers(dates);
  const rules = {
    vocabulary: JSON.parse(readFileSync(join(root,'docs/jlpt-history/identity-rules.json'),'utf8')),
    grammar: JSON.parse(readFileSync(join(root,'docs/grammar-history/identity-rules.json'),'utf8')),
  };
  const lexicalPolicy = loadLexicalIdentityPolicy(root, rules.vocabulary);
  const historicalRules = historicalVocabularyRules(rules.vocabulary, lexicalPolicy);
  const historicalKey = makeLexicalKey(historicalRules);
  const keys = {vocabulary:makeLexicalKey(rules.vocabulary), grammar:makeGrammarKey(rules.grammar)};
  const backfillPath = join(root,'src/data/reading-vocabulary-backfill.json');
  const readingBackfill = existsSync(backfillPath) ? JSON.parse(readFileSync(backfillPath,'utf8')) : {};
  // Teaching-card identities are recording/progress references. A lexical merge
  // must not rename those references or retroactively change original lessons.
  const originalKey = (kind, label, date) => kind === 'vocabulary' && date < lexicalPolicy.effectiveFrom
    ? historicalKey(label) : keys[kind](label);
  const days = dates.map(date => {
    const files = Object.fromEntries(contentDirs.map(dir => [dir,readContent(root,dir,date)]));
    const day = {date, files, ...studyCorpus(files)};
    return {...day, reading:readingVocabularyFor(day, readingBackfill, keys.vocabulary)};
  });
  checkDays(days.map(day => ({date:day.date,vocabulary:day.files.japanese.data.vocabulary,
    japaneseVocabulary:day.files['japanese-ja'].data.vocabulary,mustRememberWords:day.files.japanese.data.mustRememberWords})), keys.vocabulary, lexicalPolicy);
  const registries = {vocabulary:new Map(),grammar:new Map()};
  for (const day of days) for (const kind of ['vocabulary','grammar']) {
    const zh = day.files.japanese.data[kind], ja = day.files['japanese-ja'].data[kind];
    if (!Array.isArray(zh) || !Array.isArray(ja) || zh.length !== ja.length) throw new Error(`${day.date}: missing bilingual ${kind}`);
    zh.forEach((card,i) => {
      const field = kind==='vocabulary'?'term':'pattern';
      const id = originalKey(kind,card[field],day.date);
      if (id !== originalKey(kind,ja[i][field],day.date)) throw new Error(`${day.date}: mismatched identity`);
      if (registries[kind].has(id)) throw new Error(`${day.date}: repeated NEW ${kind}: ${id}`);
      const oldVocabulary = kind === 'vocabulary' && day.date < lexicalPolicy.effectiveFrom;
      registries[kind].set(id, {id,firstDate:day.date,zh:card,ja:ja[i],
        lexicalIdentity:kind === 'vocabulary' ? keys.vocabulary(card.term) : undefined,
        match:matcherFor(card,kind,oldVocabulary ? historicalRules : rules[kind],oldVocabulary ? historicalKey : keys[kind]),
        appearedDates:[],appearanceForms:new Map(),evidence:new Map()});
    });
  }
  const lexicalGroups = new Map();
  for (const entry of registries.vocabulary.values()) {
    let group = lexicalGroups.get(entry.lexicalIdentity);
    if (!group) {
      group = {firstDate:entry.firstDate,members:[],match:matcherFor(entry.zh,'vocabulary',rules.vocabulary,keys.vocabulary),
        appearedDates:[],appearanceForms:new Map()};
      lexicalGroups.set(entry.lexicalIdentity,group);
    }
    group.members.push(entry);
    entry.lexicalGroup = group;
  }
  for (const day of days) for (const kind of ['vocabulary','grammar']) {
    const introduced = new Set(day.files.japanese.data[kind].map(card => originalKey(kind,card[kind==='vocabulary'?'term':'pattern'],day.date)));
    for (const entry of registries[kind].values()) {
      const matchEntry = kind === 'vocabulary' && day.date >= lexicalPolicy.effectiveFrom ? entry.lexicalGroup.match : entry.match;
      let evidence = kind === 'vocabulary' ? day.reading.evidence.get(entry.lexicalIdentity) : undefined;
      if (!evidence && matchEntry(day.corpusBlock)) for (const chunk of day.corpus) {
        const match = matchEntry(chunk.text);
        if (match) { evidence = {...match, sourceKind:chunk.sourceKind}; break; }
      }
      if (evidence) entry.evidence.set(day.date,evidence);
      const cardOccurrence = matchEntry(day.cardCorpus);
      if (introduced.has(entry.id) || evidence || cardOccurrence) {
        entry.appearedDates.push(day.date);
        entry.appearanceForms.set(day.date, evidence?.form || cardOccurrence?.form || clean(entry.ja[kind === 'vocabulary' ? 'term' : 'pattern']).replace(/[~～〜…]/gu, ''));
      }
    }
  }
  const result = {schemaVersion:1,policy:REVIEW_POLICY,frequencyScope:FREQUENCY_SCOPE,totalDays:dates.length,firstDate:dates[0],lastDate:dates.at(-1),issueNumbers:numbers,lessons:{}};
  const mergeLexicalFrequency = (includeReviews = false) => {
    for (const [identity, group] of lexicalGroups) {
      if (group.members.length === 1) {
        group.appearedDates = group.members[0].appearedDates;
        group.appearanceForms = group.members[0].appearanceForms;
        continue;
      }
      group.appearedDates = []; group.appearanceForms = new Map();
      for (const day of days) {
        const readingEvidence = day.reading.evidence.get(identity);
        const evidence = readingEvidence ?? group.match(day.corpusBlock);
        const card = group.match(day.cardCorpus);
        const review = includeReviews ? group.match([...result.lessons[day.date].ja.reviewVocabulary,...result.lessons[day.date].ja.reviewGrammar].flatMap(cardTexts).join('\n')) : null;
        const occurrence = evidence || card || review;
        if (occurrence) {group.appearedDates.push(day.date);group.appearanceForms.set(day.date,occurrence.form);}
      }
    }
  };
  mergeLexicalFrequency();
  for (const day of days) {
    const views = {zh:{readingVocabulary:day.reading.zh},ja:{readingVocabulary:day.reading.ja}};
    for (const kind of ['vocabulary','grammar']) {
      const field = kind==='vocabulary'?'term':'pattern';
      const original = day.files.japanese.data[kind];
      const vocabulary = kind === 'vocabulary';
      const currentIds = new Set(original.map(card => originalKey(kind,card[field],day.date)));
      const canonicalVocabulary = vocabulary && day.date >= lexicalPolicy.effectiveFrom;
      const currentLexicalIds = new Set(original.map(card => keys[kind](card[field])));
      const limits = reviewLimits(kind);
      const target = limits.minimum;
      const rank = entry => ({
        entry,
        level: entry.zh.level,
        priorAppearanceDays: (vocabulary ? entry.lexicalGroup.appearedDates : entry.appearedDates)
          .filter(date => date < day.date).length,
      });
      const newCards = original.map((card, index) => ({
        ...rank(registries[kind].get(originalKey(kind,card[field],day.date))),
        index,
      }));
      if (kind === 'grammar' && day.date >= authoredGrammarOrderFrom &&
          newCards.some((card, index) => index > 0 && byLowFrequency(newCards[index - 1], card) > 0))
        throw new Error(`${day.date}: new grammar must be ordered by level priority and prior appearance days`);
      newCards.sort(byLowFrequency);
      const candidates = [...registries[kind].values()].filter(entry => entry.firstDate < day.date &&
        (canonicalVocabulary ? !currentLexicalIds.has(entry.lexicalIdentity) && entry.lexicalGroup.members[0] === entry : !currentIds.has(entry.id)) &&
        (vocabulary ? entry.evidence.has(day.date) : entry.evidence.get(day.date)?.sourceKind === 'report-body'))
        .map(rank);
      candidates.sort((a,b) => byLowFrequency(a,b) ||
        a.entry.firstDate.localeCompare(b.entry.firstDate) || a.entry.id.localeCompare(b.entry.id,'ja'));
      const selected = candidates.slice(0,reviewCount(kind,original.length,candidates.length,day.date));
      for (const locale of ['zh','ja']) {
        views[locale][kind] = newCards.map(({entry, index, priorAppearanceDays}) => {
          const card = day.files[locale==='zh'?'japanese':'japanese-ja'].data[kind][index];
          return normalizedCard(card,locale,{studyKind:'new',identity:entry.id,firstIntroducedDate:entry.firstDate,priorAppearanceDays,
            ...(kind === 'vocabulary' ? {lexicalIdentity:entry.lexicalIdentity,lexicalFirstIntroducedDate:entry.lexicalGroup.firstDate} : {}),
            reportFrequency:frequencyFor(entry.appearedDates,dates.length,entry.appearanceForms)});
        });
        const reviewField = kind==='vocabulary'?'reviewVocabulary':'reviewGrammar';
        views[locale][reviewField] = selected.map(({entry, priorAppearanceDays})=>normalizedCard(entry[locale],locale,{
          studyKind:'review',identity:entry.id,firstIntroducedDate:entry.firstDate,priorAppearanceDays,
          ...(kind === 'vocabulary' ? {lexicalIdentity:entry.lexicalIdentity,lexicalFirstIntroducedDate:entry.lexicalGroup.firstDate} : {}),
          reviewEvidence:entry.evidence.get(day.date),reportFrequency:frequencyFor(entry.appearedDates,dates.length,entry.appearanceForms),
        }));
        views[locale][kind==='vocabulary'?'studyVocabularyCount':'studyGrammarCount'] = original.length+selected.length;
        if (day.date >= limits.from && original.length+selected.length < limits.minimum) views[locale][kind==='vocabulary'?'reviewVocabularyNote':'reviewGrammarNote'] = locale==='ja'
          ? `新規${original.length}件＋当日の本文で確認できる既習項目${selected.length}件です。目安${target}件に届かない分を、本文にない表現や未習項目で埋めていません。`
          : `新学${original.length}项＋当天本文中可核对的既习项目${selected.length}项；未达到参考下限${target}项的部分，不使用未出现或尚未学过的内容凑数。`;
      }
    }
    result.lessons[day.date] = {date:day.date,issueNumber:numbers[day.date],...views};
  }
  // Freeze review selection first, then include visible review-card text in the
  // frequency corpus. One date is counted once; no recursive re-selection loop.
  for (const day of days) {
    const review = result.lessons[day.date].ja;
    const text = [...review.reviewVocabulary,...review.reviewGrammar].flatMap(cardTexts).join('\n');
    for (const kind of ['vocabulary','grammar']) for (const entry of registries[kind].values()) {
      if (entry.appearedDates.includes(day.date)) continue;
      const match = entry.match(text);
      if (match) {
        entry.appearedDates.push(day.date);
        entry.appearanceForms.set(day.date, match.form);
      }
    }
  }
  mergeLexicalFrequency(true);
  for (const day of Object.values(result.lessons)) for (const locale of ['zh','ja']) for (const kind of ['vocabulary','grammar'])
    for (const card of [...day[locale][kind],...day[locale][kind==='vocabulary'?'reviewVocabulary':'reviewGrammar']]) {
      const frequency = kind === 'vocabulary' ? lexicalGroups.get(card.lexicalIdentity) : registries.grammar.get(card.identity);
      card.reportFrequency = frequencyFor(frequency.appearedDates,dates.length,frequency.appearanceForms);
    }
  return result;
}
let cached;
export const getStudyArchive = () => cached ??= buildStudyArchive();
export function getStudyDay(date, locale='zh') {
  const entry = getStudyArchive().lessons[dateOf(date)];
  if (!entry) throw new Error(`Unknown report date ${date}`);
  return {...entry[locale],issueNumber:entry.issueNumber};
}
export function titleWithIssue(title,date) {
  const number = getStudyArchive().issueNumbers[dateOf(date)];
  if (!number) throw new Error(`No issue number for ${date}`);
  return `${title.replace(/\s*[（(]第\d+号[）)]\s*$/u,'')}（第${number}号）`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, file, date] = process.argv.slice(2);
  if (mode === '--rank-new-grammar') {
    if (!file || !date) throw new Error('Usage: node scripts/learning-review.mjs --rank-new-grammar <candidates.json> <target-date>');
    console.log(JSON.stringify(rankNewGrammar(JSON.parse(readFileSync(file, 'utf8')), date), null, 2));
  } else {
    const archive=buildStudyArchive();
    if(process.argv.includes('--json')) console.log(JSON.stringify(archive));
    else {
      const day=archive.lessons[archive.lastDate];
      console.log(`Reports: ${archive.totalDays}. ${day.date} (#${day.issueNumber}): vocabulary ${day.zh.vocabulary.length} new + ${day.zh.reviewVocabulary.length} review; grammar ${day.zh.grammar.length} new + ${day.zh.reviewGrammar.length} review.`);
      console.log(day.zh.reviewVocabulary.map(x=>[x.term,x.reportFrequency,x.reviewEvidence]));
      console.log(day.zh.reviewGrammar.map(x=>[x.pattern,x.level,x.reportFrequency,x.reviewEvidence]));
    }
  }
}
