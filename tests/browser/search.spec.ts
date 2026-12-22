import { test, expect } from '@playwright/test';

for (const locale of ['zh', 'ja']) {
  const root = `/japan-it-ai-daily/${locale === 'ja' ? 'ja/' : ''}`;

  test(`${locale}: recent suggestions are lightweight, and full-text queries search every month`, async ({ page, request }) => {
    await page.addInitScript((language) => localStorage.setItem('site-language', language), locale);
    const manifest = await (await request.get(`${root}search-index.json`)).json();
    const oldestShard = await (await request.get(manifest.shards.at(-1))).json();
    const oldest = oldestShard.reports.at(-1);
    // A body-only phrase proves this does not merely search recent metadata.
    const phrase = oldest.segments.find((segment: string) => segment.length > 40).slice(8, 35);
    const requested: string[] = [];
    page.on('request', (req) => { if (/\/search\/\d{4}-\d{2}\.json$/.test(req.url())) requested.push(req.url()); });
    await page.goto(`${root}archive/`);
    const input = page.locator('.site-search-input');
    await input.focus();
    await expect(page.locator('.site-search-result')).toHaveCount(6);
    expect(requested).toEqual([]);
    await input.fill(phrase);
    const result = page.locator(`.site-search-result[href*="/daily/${oldest.id}/"]`);
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute('href', new RegExp('search='));
    await expect(result.locator('mark')).toContainText(phrase);
    expect(new Set(requested).size).toBe(manifest.shards.length);
    await result.click();
    await expect(page).toHaveURL(new RegExp(`/daily/${oldest.id}/\\?search=`));
  });

  test(`${locale}: archived titles can be selected while monthly text is still loading`, async ({ page }) => {
    const manifest = await (await page.request.get(`${root}search-index.json`)).json();
    const index = await (await page.request.get(manifest.titlesUrl)).json();
    const title = index.reports.at(-1).articles[0].title;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let loading = false;
    await page.route(`**${manifest.shards[0]}`, async (route) => {
      loading = true;
      await gate;
      await route.continue();
    });
    await page.addInitScript((language) => localStorage.setItem('site-language', language), locale);
    await page.goto(`${root}archive/`);
    const input = page.locator('.site-search-input');
    try {
      await input.fill(title);
      await expect.poll(() => loading).toBe(true);
      await expect(page.locator('.site-search-status')).toContainText(locale === 'ja' ? '本文を検索中' : '正在搜索全文');
      await expect(page.locator('.site-search-result-title').first()).toHaveText(title);
      await input.press('ArrowDown');
      await expect(page.locator('.site-search-result[aria-selected="true"] .site-search-result-title')).toHaveText(title);
    } finally {
      release();
    }
    await expect(page.locator('.site-search-status')).toContainText('件の候補');
    await expect(page.locator('.site-search-result[aria-selected="true"] .site-search-result-title')).toHaveText(title);
  });

}

test('a failed historical shard is retryable and never appears as a complete partial search', async ({ page }) => {
  await page.goto('/japan-it-ai-daily/ja/archive/');
  const manifest = await (await page.request.get('/japan-it-ai-daily/ja/search-index.json')).json();
  const lastShard = `**${manifest.shards.at(-1)}`;
  await page.route(lastShard, (route) => route.fulfill({ status: 503, body: 'unavailable' }));
  const input = page.locator('.site-search-input');
  await input.fill('Sandbox');
  await expect(page.locator('.site-search-status')).toContainText('失敗');
  await expect(page.locator('.site-search-result')).toHaveCount(0);
  await page.unroute(lastShard);
  await input.press('Escape');
  await input.focus();
  await expect(page.locator('.site-search-result').first()).toBeVisible();
});

test('changing a query during a delayed shard load cannot restore stale results', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let delayed = false;
  await page.route('**/search/*.json', async (route) => {
    if (!delayed) {
      delayed = true;
      await gate;
    }
    await route.continue();
  });
  await page.goto('/japan-it-ai-daily/ja/archive/');
  const input = page.locator('.site-search-input');
  await input.fill('Sandbox');
  await expect.poll(() => delayed).toBe(true);
  await input.fill('');
  await expect(page.locator('.site-search-status')).toHaveText('最近の記事');
  release();
  await page.waitForTimeout(200);
  await expect(page.locator('.site-search-status')).toHaveText('最近の記事');
  await expect(page.locator('.site-search-result')).toHaveCount(6);
});

test('an unavailable title index still permits a complete full-text search', async ({ page }) => {
  const root = '/japan-it-ai-daily/ja/';
  const manifest = await (await page.request.get(root + 'search-index.json')).json();
  const archive = await (await page.request.get(manifest.shards.at(-1))).json();
  const oldest = archive.reports.at(-1);
  const phrase = oldest.segments.find((text: string) => text.length > 40).slice(8, 35);
  await page.route(`**${manifest.titlesUrl}`, (route) => route.fulfill({ status: 503 }));
  await page.goto(root + 'archive/');
  await page.locator('.site-search-input').fill(phrase);
  await expect(page.locator('.site-search-status')).toContainText('件の候補');
  await expect(page.locator(`.site-search-result[href*="/daily/${oldest.id}/"] mark`)).toContainText(phrase);
});

test('a second visit reuses verified months and replaces a damaged cached month', async ({ page }) => {
  const root = '/japan-it-ai-daily/ja/';
  const manifest = await (await page.request.get(root + 'search-index.json')).json();
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (manifest.shards.includes(path)) requests.push(path);
  });
  async function search() {
    await page.goto(root + 'archive/');
    await page.locator('.site-search-input').fill('Sandbox');
    await expect(page.locator('.site-search-status')).toContainText('件の候補');
  }
  await search();
  expect(requests.length).toBe(manifest.shards.length);
  requests.length = 0;
  await search();
  expect(requests).toEqual([]);
  await page.evaluate(async url => {
    const cache = await caches.open('japan-it-ai-daily:search:v1');
    await cache.put(url, new Response('damaged'));
  }, manifest.shards[0]);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**${manifest.shards[0]}`, async route => {
    await gate;
    await route.continue();
  });
  const status = page.locator('.site-search-status');
  try {
    await page.goto(root + 'archive/');
    await page.locator('.site-search-input').fill('Sandbox');
    await expect.poll(() => requests).toEqual([manifest.shards[0]]);
    await expect(status).toContainText('本文を検索中');
    await expect(status).not.toContainText('件の候補');
  } finally {
    release();
  }
  await expect(status).toContainText('件の候補');
  expect(requests).toEqual([manifest.shards[0]]);
});
