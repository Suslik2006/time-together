import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.RYADOM_TEST_URL || 'http://127.0.0.1:5500/';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [], requests = [], screenshots = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => { if (response.url().includes('/api/catalog')) requests.push({ url: response.url(), status: response.status() }); });
try {
  await page.goto(base, { waitUntil: 'networkidle' });
  if (await page.locator('#access-modal').isVisible()) {
    assert.ok(process.env.RYADOM_TEST_ACCESS_KEY, 'Set RYADOM_TEST_ACCESS_KEY for an authenticated deployment.');
    await page.locator('#access-key').fill(process.env.RYADOM_TEST_ACCESS_KEY);
    await page.locator('#access-form button').click();
    await page.locator('#access-modal').waitFor({ state: 'hidden' });
  }
  await page.locator('[data-action=add]').first().click();
  await mkdir(new URL('../artifacts/', import.meta.url), { recursive: true });
  for (const [category, query] of [['games', 'it takes two'], ['movies', 'бойцовский'], ['books', 'маленький принц'], ['places', 'Санкт-Петербург Эрмитаж']]) {
    await page.locator(`#form-categories [data-category=${category}]`).click();
    const placeResponse = category === 'places' ? page.waitForResponse(response => response.url().includes('/api/catalog?') && new URL(response.url()).searchParams.get('category') === 'places') : null;
    await page.locator('#plan-title').fill(query);
    if (placeResponse && (await placeResponse).status() === 503) {
      assert.equal(await page.locator('#catalog-links a').count(), 2);
      assert.equal(new URL(await page.locator('#location-map iframe').getAttribute('src')).hostname, 'yandex.ru');
      console.log(JSON.stringify({ category, mode: 'Yandex widget and external search without an API key' }));
      screenshots.push({ category, image: await page.screenshot({ animations: 'disabled' }) });
      continue;
    }
    await page.locator('#catalog-list [role=option]').first().waitFor({ timeout: 20000 });
    const count = await page.locator('#catalog-list [role=option]').count();
    console.log(JSON.stringify({ category, count, first: await page.locator('#catalog-list strong').first().innerText() }));
    screenshots.push({ category, image: await page.screenshot({ animations: 'disabled' }) });
  }
  assert.deepEqual(errors, []);
  assert.ok(requests.filter(request => request.status === 200).length >= 3);
  console.log('LIVE SEARCH OK: real external catalogs, Yandex map and place search links. No plans were modified.');
} catch (error) {
  console.error(JSON.stringify({ status: await page.locator('#catalog-status').textContent(), requests }));
  throw error;
} finally { await browser.close(); }
for (const screenshot of screenshots) await writeFile(new URL(`../artifacts/live-search-${screenshot.category}.png`, import.meta.url), screenshot.image);
