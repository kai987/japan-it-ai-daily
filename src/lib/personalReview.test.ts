import { expect, test } from 'vitest';
import { dueReviews, gradeReview, reviewDay } from './personalReview';

test('review dates advance once per due day at Tokyo midnight and reset on a miss', () => {
  const today = reviewDay(Date.parse('2026-12-12T23:59:59+09:00'));
  expect(reviewDay(Date.parse('2026-12-13T00:00:00+09:00'))).toBe(today + 1);
  const first = gradeReview(undefined, 'known', '構想', '2026-12-12', today);
  expect(first.due).toBe(today + 1);
  expect(gradeReview(first, 'known', first.label, first.date, today)).toEqual(first);
  const second = gradeReview(first, 'known', first.label, first.date, today + 1);
  expect(second.due).toBe(today + 4);
  const missed = gradeReview(second, 'again', first.label, first.date, today + 2);
  expect(missed).toMatchObject({ step: 0, due: today + 2 });
  const queue = new Map([['old', first], ['missed', missed], ['future', second]]);
  expect(dueReviews(queue, today + 2).map(([id]) => id)).toEqual(['missed', 'old']);
});
