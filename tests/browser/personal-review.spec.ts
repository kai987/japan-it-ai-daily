import { test, expect } from '@playwright/test';

const base = '/japan-it-ai-daily/';

test('personal review follows a word across languages without changing lesson order', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(base + 'ja/japanese/2026-12-12/');
  const words = page.locator('[data-word-review]');
  const labels = await words.evaluateAll(cards => cards.map(card => card.getAttribute('data-word-review')));
  const card = words.first();
  await card.locator('[data-grade="again"]').click();
  const queue = page.locator('[data-personal-review]');
  await expect(queue.locator('a')).toHaveText([labels[0]!]);
  await page.evaluate(() => localStorage.setItem('site-language','zh'));
  await page.goto(base + 'japanese/');
  await queue.locator('a').click();
  await expect(card).toHaveAttribute('data-word-review', labels[0]!);
  await expect(page.locator(':target')).toHaveAttribute('data-word-review', labels[0]!);
  await card.locator('[data-grade="known"]').click();
  await expect(queue).toBeHidden();
  await page.reload();
  await expect(card.locator('output')).toHaveText('1 天后复习');
  await card.locator('[data-grade="reset"]').click();
  await expect(card.locator('output')).toHaveText('');
  expect(await words.evaluateAll(cards => cards.map(card => card.getAttribute('data-word-review')))).toEqual(labels);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Japanese excerpts link to the corrected readings and back to the passage', async ({page}) => {
  await page.goto(base + 'ja/daily/2026-12-12/');
  const word = page.locator('a.excerpt-link').filter({hasText:'取り込んで'});
  await word.click();
  await expect(page.locator(':target dt')).toHaveText('取り込んで（とりこんで）');
  await page.locator(':target .usage-link').click();
  await expect(page.locator('.study-focus-highlight')).toHaveText('取り込んで');
  await page.evaluate(() => localStorage.setItem('site-language','zh'));
  await page.goto(base + 'daily/2026-12-12/');
  await expect(page.locator('[data-reading-vocabulary]')).toContainText('省略した（しょうりゃくした）');
  await expect(page.locator('[data-reading-vocabulary]')).toContainText('切り替え（きりかえ）');
});
