import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { buildStudyArchive } from './learning-review.mjs';
import { reviewAudioCardsForDate } from './learning-audio-plan.mjs';

const archive = buildStudyArchive();

test('review audio plan mirrors derived review cards without future backfill', () => {
  const dates = Object.keys(archive.lessons).sort();
  let historicalGrammarDays = 0;

  for (const date of dates) {
    const plan = reviewAudioCardsForDate(process.cwd(), date, archive);
    const expected = archive.lessons[date].ja;

    expect(plan.vocabulary.map((item) => item.identity)).toEqual(expected.reviewVocabulary.map((item) => item.identity));
    expect(plan.grammar.map((item) => item.identity)).toEqual(expected.reviewGrammar.map((item) => item.identity));

    for (const item of plan.vocabulary) {
      expect(item.studyKind).toBe('review');
      expect(item.firstIntroducedDate < date).toBe(true);
      expect(item.term).toBeTruthy();
      expect(item.reading).toBeTruthy();
      expect(item.exampleJa).toBeTruthy();
      expect(item.audioDate).toBe(item.firstIntroducedDate);
      expect(item.word).toMatch(/^vocab-\d{2}\.mp3$/);
      expect(item.example).toMatch(/^example-\d{2}\.mp3$/);
      expect(item.word.startsWith('review-')).toBe(false);
      expect(item.example.startsWith('review-')).toBe(false);
    }
    for (const item of plan.grammar) {
      expect(item.studyKind).toBe('review');
      expect(item.firstIntroducedDate < date).toBe(true);
      expect(item.pattern).toBeTruthy();
      expect(item.exampleJa).toBeTruthy();
      expect(item.audioDate).toBe(item.firstIntroducedDate);
      expect(item.example).toMatch(/^grammar-example-\d{2}\.mp3$/);
      expect(item.example.startsWith('review-')).toBe(false);
    }

    if (date < archive.lastDate && plan.grammar.length) historicalGrammarDays += 1;
  }

  expect(historicalGrammarDays).toBeGreaterThan(0);
});

test('latest day exposes review cards to the audio generator when present', () => {
  const date = archive.lastDate;
  const plan = reviewAudioCardsForDate(process.cwd(), date, archive);
  expect(plan.vocabulary.length + plan.grammar.length).toBeGreaterThan(0);
});

test('reuses unchanged YAML without leaking track order across edits or different roots', () => {
  const root = mkdtempSync(join(tmpdir(), 'audio-source-order-'));
  const source = '2026-09-20';
  const date = '2026-12-14';
  const card = { term: '図表', reading: 'ずひょう', exampleJa: '図表を見る。' };
  const lesson = { lessons: { [date]: { ja: {reviewVocabulary:[{...card, firstIntroducedDate:source}]} } } };
  const save = (dir, list) => {
    const path = join(dir, 'src/content/japanese-ja');
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, source+'.md'), '---\nvocabulary: '+JSON.stringify(list)+'\n---\n');
  };
  const word = dir => reviewAudioCardsForDate(dir,date,lesson).vocabulary[0].word;
  const other = join(root,'second');
  const filler = {...card, term:'表現'};
  try {
    save(root,[card,filler]);
    save(other,[filler,card]);
    expect(word(root)).toBe('vocab-01.mp3');
    expect(word(other)).toBe('vocab-02.mp3');
    save(root,[filler,card]);
    expect(word(root)).toBe('vocab-02.mp3');
    save(root,[filler]);
    expect(() => word(root)).toThrow(/source vocabulary not found/);
  } finally {
    rmSync(root, {recursive:true,force:true});
  }
});
