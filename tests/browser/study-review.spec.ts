import { test, expect } from '@playwright/test';
import { getStudyArchive } from '../../scripts/learning-review.mjs';
import { contentDates } from '../../scripts/content-files.mjs';
import { readImmutableAudioFixture } from './audio-fixture.mjs';
const reportDays = contentDates(new URL('../../', import.meta.url).pathname).length;
type VocabularyLabel = { term: string; reading: string };
type GrammarLabel = { pattern: string };
type StudyLabels = {
  vocabulary: VocabularyLabel[];
  reviewVocabulary: VocabularyLabel[];
  grammar: GrammarLabel[];
  reviewGrammar: GrammarLabel[];
};
const cardLabel = (card: VocabularyLabel | GrammarLabel) =>
  'term' in card ? `${card.term}（${card.reading}）` : card.pattern;

for (const locale of ['zh','ja']) {
  const root=`/japan-it-ai-daily/${locale==='ja'?'ja/':''}`;
  test(`${locale}: historical lessons and report sections display the same low-frequency order`, async ({page}) => {
    await page.addInitScript(lang => localStorage.setItem('site-language',lang),locale);
    for (const date of ['2026-09-18','2026-09-21','2026-09-24']) {
      const day: StudyLabels = getStudyArchive().lessons[date][locale];
      await page.goto(`${root}daily/${date}/`);
      const reportCards = await page.locator('[data-report-study-card]').evaluateAll(nodes =>
        nodes.map(node => node.getAttribute('data-report-study-card')));
      expect(reportCards).toEqual([...day.vocabulary.map(card => card.term), ...day.grammar.map(card => card.pattern)]);
      if (date === '2026-09-18') {
        await expect(page.locator('h3[id="c-1-1-桁違い"]')).toHaveAttribute('data-report-study-card','桁違い');
      }
      for (const [kind, cards] of [['vocabulary',day.reviewVocabulary],['grammar',day.reviewGrammar]] as const) {
        await expect(page.locator(`[data-review-supplement="${kind}"] h4`)).toHaveText(cards.map(cardLabel));
      }
      await page.goto(`${root}japanese/${date}/`);
      for (const [kind, studyKind, cards] of [
        ['vocabulary','new',day.vocabulary], ['vocabulary','review',day.reviewVocabulary],
        ['grammar','new',day.grammar], ['grammar','review',day.reviewGrammar],
      ] as const) {
        await expect(page.locator(`.${kind}-card[data-study-kind="${studyKind}"] h3`)).toHaveText(cards.map(cardLabel));
      }
    }
  });
  for (const mode of ['current', 'legacy'] as const) {
    test(`${locale}: reselected reviews play the original versioned recording (${mode})`, async ({page}) => {
      await page.addInitScript(lang => localStorage.setItem('site-language',lang),locale);
      await page.addInitScript(() => {
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          (window as any).__reviewAudio = this;
          return play.call(this);
        };
      });
      await page.route(/--[a-f0-9]{64}\.mp3$/, async route => {
        const bytes = await readImmutableAudioFixture(route.request().url());
        await route.fulfill({body:bytes,contentType:'audio/mpeg'});
      });
      // Model a cached lesson manifest from before review reselection.
      // Keep the first-introduced manifests and actual MP3s intact.
      if (mode === 'legacy') {
        await page.route(/\/2026-09-(?:18|21)\/manifest\.json$/, async route => {
          const response = await route.fetch();
          const json = await response.json();
          for (const key of ['items', 'grammar']) {
            json[key] = json[key].filter((item: { studyKind?: string }) => item.studyKind !== 'review');
          }
          await route.fulfill({ response, json });
        });
      }
      const lessonManifest = page.waitForResponse(r => r.url().endsWith('/2026-09-18/manifest.json'));
      await page.goto(`${root}japanese/2026-09-18/`);
      const manifest = await (await lessonManifest).json();
      expect(manifest.items.some((item: { term: string }) => item.term === '秘匿する')).toBe(mode === 'current');
      const button = page.locator('[data-study-kind="review"] button[data-vocabulary-term="秘匿する"][data-speech-kind="example"]');
      await button.click();
      await expect(button).toHaveAttribute('data-audio', /\/2026-08-19\/example-09(?:--[a-f0-9]{64}\.mp3|\.mp3\?v=[a-f0-9]{64})$/);
      await expect.poll(() => page.evaluate(() => (window as any).__reviewAudio?.currentTime ?? 0)).toBeGreaterThan(0);
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed','false');

      await page.goto(`${root}japanese/2026-09-21/`);
      const grammar = page.locator('.grammar-card[data-study-kind="review"]')
        .filter({has:page.getByRole('heading',{name:'～べきだ',exact:true})})
        .locator('[data-speech-kind="grammar-example"]');
      await grammar.click();
      await expect(grammar).toHaveAttribute('data-audio', /\/2026-09-10\/grammar-example-01(?:--[a-f0-9]{64}\.mp3|\.mp3\?v=[a-f0-9]{64})$/);
      await expect.poll(() => page.evaluate(() => (window as any).__reviewAudio?.currentTime ?? 0)).toBeGreaterThan(0);
      await grammar.click();
      await expect(grammar).toHaveAttribute('aria-pressed','false');
    });
  }
  test(`${locale}: lessons omit excerpt vocabulary while reports retain it`, async ({page}) => {
    await page.addInitScript(lang => localStorage.setItem('site-language',lang),locale);
    for (const date of ['2026-12-04', '2026-12-07']) {
      await page.goto(`${root}japanese/${date}/`);
      await expect(page.locator('[data-reading-vocabulary]')).toHaveCount(0);
      await expect(page.getByRole('heading', {name:/記事を読むための語彙|节选词汇/})).toHaveCount(0);
      const data=getStudyArchive().lessons[date][locale];
      await expect(page.locator('#c-1-jlpt-vocabulary')).toBeVisible();
      await expect(page.locator('.vocabulary-card')).toHaveCount(data.studyVocabularyCount);
      await expect(page.locator('.grammar-card')).toHaveCount(data.studyGrammarCount);
    }
    for (const [date,count] of [['2026-12-04',11],['2026-12-07',12]] as const) {
      await page.goto(`${root}daily/${date}/`);
      const section=page.locator('[data-reading-vocabulary]');
      await expect(section).toBeVisible();
      await expect(section.locator('dt')).toHaveCount(count);
      await expect(page.locator('[data-reading-vocabulary] + h2')).toHaveText(/^C-2/);
      if(date==='2026-12-04'){
        await expect(section).toContainText('現れず（あらわれず）');
        await expect(section).toContainText('結び付く');
      }
    }
  });
  test(`${locale}: learning issue, new/review totals and inspectable date frequency`,async({page},testInfo)=>{
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(lang=>localStorage.setItem('site-language',lang),locale);
    await page.goto(`${root}japanese/2026-09-18/`);
    await expect(page.locator('article h1')).toContainText('（第38号）');
    await expect(page.locator('.vocabulary-card')).toHaveCount(20);
    await expect(page.locator('.grammar-card')).toHaveCount(6);
    await expect(page.locator('.vocabulary-card[data-study-kind="review"]')).toHaveCount(3);
    await expect(page.locator('.grammar-card[data-study-kind="review"]')).toHaveCount(6);

    const reviewMeta=page.locator('.vocabulary-card[data-study-kind="review"] .study-meta').first();
    await expect(reviewMeta).toHaveCSS('text-align','right');
    await expect(reviewMeta.locator('.study-kind')).toHaveText('復習');
    const levelBadge=reviewMeta.locator('.level-badge');
    const studyKind=reviewMeta.locator('.study-kind');
    const frequency=reviewMeta.locator('.study-frequency');
    await expect(frequency).toHaveAttribute('data-frequency-total',String(reportDays));
    await expect(frequency.locator('.frequency-primary')).toHaveText(/出現頻度：\d+\.\d%/);
    await expect(frequency.locator('.frequency-ratio')).toHaveText(new RegExp(`^（\\d+/${reportDays}日）$`));

    const [badgeBox,kindBox,primaryBox,ratioBox]=await Promise.all([
      levelBadge.boundingBox(),
      studyKind.boundingBox(),
      frequency.locator('.frequency-primary').boundingBox(),
      frequency.locator('.frequency-ratio').boundingBox(),
    ]);
    const right=(box:{x:number;width:number}|null)=>box!.x+box!.width;
    expect(Math.abs(right(badgeBox)-right(kindBox))).toBeLessThan(2);
    expect(Math.abs(right(primaryBox)-right(ratioBox))).toBeLessThan(2);
    expect(ratioBox!.y).toBeGreaterThan(primaryBox!.y);

    await frequency.locator('summary').click();
    await expect(frequency).toHaveAttribute('open','');
    await expect(frequency.locator('[data-prior-appearance-days]')).toHaveAttribute('data-prior-appearance-days','1');
    await expect(frequency).toContainText('2026-09-18');
    const b=await levelBadge.boundingBox(),f=await frequency.boundingBox();
    expect(f!.y).toBeGreaterThan(b!.y);
    await frequency.locator('summary').click();

    const denseCard=page.locator('.vocabulary-card[data-study-kind="review"]').filter({hasText:'可観測'}).first();
    const denseFrequency=denseCard.locator('.study-frequency');
    await denseFrequency.locator('summary').click();
    const dateGrid=denseFrequency.locator('.frequency-dates');
    const dateRows=dateGrid.locator('.frequency-date-row');
    const dateLinks=dateGrid.locator('.frequency-date-link');
    expect(await dateRows.count()).toBeGreaterThan(1);
    expect(await dateLinks.count()).toBeGreaterThan(1);
    const firstDateLink=dateLinks.filter({hasText:'2026-08-12'}).first();
    await expect(firstDateLink).toHaveAttribute('target','_blank');
    await expect(firstDateLink).toHaveAttribute('rel',/noopener/);
    await expect(firstDateLink).toHaveAttribute('href',/\/ja\/daily\/2026-08-12\/\?studyFocus=/);
    if(locale==='zh'){
      const popupPromise=page.waitForEvent('popup');
      await firstDateLink.click();
      const popup=await popupPromise;
      await popup.waitForLoadState('domcontentloaded');
      await expect(popup).toHaveURL(/\/ja\/daily\/2026-08-12\/\?studyFocus=/);
      const focused=popup.locator('#study-focus-target');
      await expect(focused).toBeVisible();
      expect((await focused.textContent())?.normalize('NFKC')).toContain('可観測');
      await expect.poll(async()=>focused.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.top < innerHeight && rect.bottom > 0;
      })).toBe(true);
      await popup.close();
    }
    await denseFrequency.locator('summary').click();

    const newCard=page.locator('.vocabulary-card[data-study-kind="new"]').first();
    const newFrequency=newCard.locator('.study-frequency');
    await newFrequency.locator('summary').click();
    const newDateLinks=newFrequency.locator('.frequency-date-link');
    expect(await newDateLinks.count()).toBeGreaterThan(0);
    const newDateLink=newDateLinks.first();
    await expect(newDateLink).toHaveAttribute('target','_blank');
    await expect(newDateLink).toHaveAttribute('rel',/noopener/);
    await expect(newDateLink).toHaveAttribute('href',/\/ja\/daily\/\d{4}-\d{2}-\d{2}\/\?studyFocus=/);
    if(locale==='zh'){
      const popupPromise=page.waitForEvent('popup');
      await newDateLink.click();
      const popup=await popupPromise;
      await popup.waitForLoadState('domcontentloaded');
      await expect(popup).toHaveURL(/\/ja\/daily\/\d{4}-\d{2}-\d{2}\/\?studyFocus=/);
      const focused=popup.locator('#study-focus-target');
      await expect(focused).toBeVisible();
      await popup.close();
    }
    await newFrequency.locator('summary').click();

    await page.locator('.vocabulary-card').first().scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath('study-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    const mobileCard=page.locator('.vocabulary-card').filter({hasText:'一分一秒を争う'}).first();
    await mobileCard.scrollIntoViewIfNeeded();
    const mobileHeader=mobileCard.locator('.study-card-header');
    const mobileLeft=mobileHeader.locator(':scope > :first-child');
    const mobileMeta=mobileHeader.locator('.study-meta');
    const mobileBadge=mobileMeta.locator('.level-badge');
    await expect(mobileBadge).toHaveCSS('white-space','nowrap');
    await expect(mobileMeta.locator('.frequency-ratio')).toBeVisible();
    const [headerBox,leftBox,metaBox,badgeMobileBox,mobilePrimary,mobileRatio]=await Promise.all([
      mobileHeader.boundingBox(),
      mobileLeft.boundingBox(),
      mobileMeta.boundingBox(),
      mobileBadge.boundingBox(),
      mobileMeta.locator('.frequency-primary').boundingBox(),
      mobileMeta.locator('.frequency-ratio').boundingBox(),
    ]);
    expect(Math.abs(leftBox!.y-metaBox!.y)).toBeLessThan(3);
    expect(Math.abs(leftBox!.x-headerBox!.x)).toBeLessThan(3);
    expect(Math.abs((metaBox!.x+metaBox!.width)-(headerBox!.x+headerBox!.width))).toBeLessThan(3);
    expect(metaBox!.width/headerBox!.width).toBeLessThan(0.4);
    expect(leftBox!.width).toBeGreaterThan(metaBox!.width);
    expect(badgeMobileBox!.height).toBeLessThan(32);
    expect(mobileRatio!.y).toBeGreaterThan(mobilePrimary!.y);
    await page.screenshot({path:testInfo.outputPath('study-mobile.png')});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
  test(`${locale}: report retains 13 speech controls while review supplements and issue appear`,async({page})=>{
    await page.addInitScript(lang=>localStorage.setItem('site-language',lang),locale);
    await page.goto(`${root}daily/2026-09-18/`);
    await expect(page.locator('.report-speech-button')).toHaveCount(13);
    await expect(page.locator('[data-review-supplement="vocabulary"] .study-card')).toHaveCount(3);
    await expect(page.locator('[data-review-supplement="grammar"] .study-card')).toHaveCount(6);
    await expect(page.locator('.report-reference-frequency')).toHaveCount(17);
    expect(await page.locator('article.prose').evaluate(el=>{
      const review=el.querySelector('[data-review-supplement="grammar"]');
      const heading=[...el.querySelectorAll('h2')].find(h=>h.textContent?.startsWith('C-4'));
      return Boolean(review && heading && (review.compareDocumentPosition(heading)&Node.DOCUMENT_POSITION_FOLLOWING));
    })).toBe(true);
  });
}
for (const locale of ['zh','ja']) {
  const prefix=`/japan-it-ai-daily/${locale==='ja'?'ja/':''}`;
  test(`${locale}: restriction and continuing-condition grammar stay separate on report and learning pages`,async({page})=>{
    await page.addInitScript(lang=>localStorage.setItem('site-language',lang),locale);
    await page.goto(`${prefix}japanese/2026-10-31/`);
    const reviews=page.locator('.grammar-card[data-study-kind="review"]');
    await expect(reviews).toHaveCount(7);
    await expect(reviews.getByRole('heading',{name:'～限り',exact:true})).toHaveCount(0);
    const actual=reviews.filter({has:page.getByRole('heading',{name:'～に従って',exact:true})});
    await expect(actual).toHaveCount(1);
    await expect(actual.locator('[data-review-evidence]')).toContainText('主体の設定に従い');
    await expect(actual.locator('button[data-speech-kind="grammar-example"]')).toHaveAttribute('data-speech','権限ポリシーに従って、実行前に利用者の承認を得ます。');
    await page.goto(`${prefix}daily/2026-10-31/`);
    const supplement=page.locator('[data-review-supplement="grammar"]');
    await expect(supplement.getByRole('heading',{name:'～限り',exact:true})).toHaveCount(0);
    await expect(supplement.getByRole('heading',{name:'～に従って',exact:true})).toHaveCount(1);
    await page.goto(`${prefix}japanese/2026-10-20/`);
    const introduction=page.locator('.grammar-card[data-study-kind="new"]').filter({has:page.getByRole('heading',{name:'～限り',exact:true})});
    await expect(introduction).toHaveCount(1);
    await expect(introduction).toContainText('接続が続いている限り');
  });
  test(`${locale}: historical grammar range and legitimate shortfall render`,async({page},testInfo)=>{
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(lang=>localStorage.setItem('site-language',lang),locale);
    for(const date of ['2026-08-13','2026-08-14','2026-08-15','2026-09-09']) {
      const data=getStudyArchive().lessons[date][locale];
      await page.goto(`${prefix}japanese/${date}/`);
      await expect(page.locator('[data-grammar-range]')).toContainText('5～8');
      await expect(page.locator('.grammar-card')).toHaveCount(data.studyGrammarCount);
      await expect(page.locator('.grammar-card[data-study-kind="review"]')).toHaveCount(data.reviewGrammar.length);
      await expect(page.locator('.vocabulary-card[data-study-kind="review"]')).toHaveCount(0);
      if(data.reviewGrammarNote)await expect(page.getByText(data.reviewGrammarNote,{exact:true})).toBeVisible();
    }
    // Historical additions retain date links and true same-day evidence.
    const review=page.locator('.grammar-card[data-study-kind="review"]').first();
    await review.scrollIntoViewIfNeeded();
    await expect(review.locator('[data-review-evidence]')).toBeVisible();
    await review.locator('.study-frequency summary').click();
    await expect(review.locator('.frequency-date-link').first()).toHaveAttribute('target','_blank');
    await review.locator('.study-frequency summary').click();
    await page.screenshot({path:testInfo.outputPath('grammar-history-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await review.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath('grammar-history-mobile.png')});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.goto(`${prefix}daily/2026-08-15/`);
    await expect(page.locator('[data-review-supplement="grammar"] .study-card')).toHaveCount(1);
    await expect(page.locator('[data-review-shortfall]')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
