import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ORIGIN = 'http://golf.test';
const VIEWPORTS = [
  [390, 844], [360, 640], [320, 568], [768, 1024],
  [1280, 800], [844, 390], [667, 375], [568, 320],
];

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser?.close());

/** Opens a seeded game, serving the project's files without a web server. */
async function openGame(t, [width, height]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => errors.push(error));
  await page.route(`${ORIGIN}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    return route.fulfill({ path: fileURLToPath(new URL(`../${file}`, import.meta.url)) });
  });
  await page.goto(`${ORIGIN}/?seed=5&delay=700`);
  return { page, errors };
}

const face = async (page, selector) =>
  (await page.getAttribute(selector, 'aria-label')).split(': ')[1];

const overlaps = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('held card', { concurrency: 4 }, () => {
  for (const viewport of VIEWPORTS) {
    test(`is enlarged over the piles beside the trash at ${viewport.join('x')}`, async (t) => {
      const { page, errors } = await openGame(t, viewport);
      assert.equal(await page.isVisible('#drawn'), false);
      assert.equal(await page.isVisible('#trash'), false);
      await page.click('#discard');
      const [drawn, trash, stock, discard] = await Promise.all(
        ['#drawn', '#trash', '#stock', '#discard'].map((id) => page.locator(id).boundingBox()));
      assert.ok(drawn.width > stock.width * 1.2, 'enlarged');
      assert.ok(overlaps(drawn, stock) && overlaps(drawn, discard), 'over both piles');
      assert.ok(trash.x >= drawn.x + drawn.width, 'trash beside the card');
      assert.ok(trash.x + trash.width <= viewport[0], 'trash on screen');
      const cards = await page.locator('.grid button').all();
      assert.equal(cards.length, 12);
      for (const card of cards) {
        const box = await card.boundingBox();
        assert.ok(!overlaps(drawn, box) && !overlaps(trash, box), 'player cards uncovered');
      }
      assert.deepEqual(errors, []);
    });
  }

  test('piles are captioned Draw and Discard', async (t) => {
    const { page } = await openGame(t, VIEWPORTS[0]);
    const captions = page.locator('.piles > span');
    assert.deepEqual(await captions.allInnerTexts(), ['Draw', 'Discard']);
    for (const [i, id] of ['#stock', '#discard'].entries()) {
      const [caption, pile] = await Promise.all([captions.nth(i).boundingBox(), page.locator(id).boundingBox()]);
      assert.equal(caption.x, pile.x);
      assert.ok(caption.y >= pile.y + pile.height);
    }
    assert.doesNotMatch(await page.locator('body').evaluate((body) => body.outerHTML), /\bstock (or|card|pile)|Stock/);
  });

  test('loads only versioned styles and scripts', async (t) => {
    const { page } = await openGame(t, VIEWPORTS[0]);
    const urls = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name));
    const assets = urls.filter((url) => /\.(css|js)(\?|$)/.test(url));
    assert.equal(assets.length, 4);
    for (const url of assets) assert.match(url, /\?v=\w+$/);
  });

  test('trashing a taken discard puts it back and keeps the turn', async (t) => {
    const { page } = await openGame(t, VIEWPORTS[0]);
    const top = await face(page, '#discard');
    await page.click('#discard');
    assert.equal(await face(page, '#drawn'), top);
    await page.click('#trash');
    assert.equal(await face(page, '#discard'), top);
    assert.equal(await page.isVisible('#drawn'), false);
    assert.equal(await page.isEnabled('#stock'), true);
  });

  test('starts with the top row face up and the piles ready', async (t) => {
    const { page } = await openGame(t, VIEWPORTS[0]);
    for (const id of ['#player', '#opponent']) {
      const down = await page.locator(`${id} button`).evaluateAll((cards) =>
        cards.map((card) => card.classList.contains('down')));
      assert.deepEqual(down, [false, false, false, true, true, true]);
    }
    assert.equal(await page.isEnabled('#stock'), true);
  });

  test('trashing a stock card discards it, then a card must be turned over', async (t) => {
    const { page } = await openGame(t, VIEWPORTS[0]);
    await page.click('#stock');
    const card = await face(page, '#drawn');
    await page.click('#trash');
    assert.equal(await face(page, '#discard'), card);
    assert.equal(await page.isEnabled('#stock'), false);
    assert.match(await page.innerText('#status'), /turn over/);
    const enabled = await page.locator('#player button').evaluateAll((cards) => cards.map((c) => !c.disabled));
    assert.deepEqual(enabled, [false, false, false, true, true, true]);
    await page.click('#player button:nth-child(5)');
    assert.notEqual(await face(page, '#player button:nth-child(5)'), 'face down');
    assert.equal(await page.locator('#player button:enabled').count(), 0);
    await page.waitForSelector('#drawn');
    assert.equal(await page.isVisible('#trash'), false, 'no trash for the computer');
  });

  test('swapping ends the turn', async (t) => {
    const { page } = await openGame(t, VIEWPORTS[0]);
    await page.click('#stock');
    const card = await face(page, '#drawn');
    await page.click('#player button:nth-child(6)');
    assert.equal(await face(page, '#player button:nth-child(6)'), card);
    assert.equal(await page.isVisible('#drawn'), false);
    assert.equal(await page.isEnabled('#stock'), false);
  });
});
