import assert from 'node:assert/strict';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createApp } from '../server/app.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';

const database = openDatabase(':memory:');
const image = 'https://cdn.litres.ru/pub/c/cover/130977.jpg';
const fetcher = async url => {
  const parsed = new URL(url);
  assert.equal(parsed.hostname, 'api.litres.ru');
  return Response.json({ payload: { data: [{ type: 'text_book', instance: { id: 130977, title: 'Бойцовский клуб', cover_url: '/pub/c/cover/130977.jpg', persons: [{ role: 'author', full_name: 'Чак Паланик' }] } }] } });
};
const server = http.createServer(createApp({ database, publicRoot: fileURLToPath(new URL('../../', import.meta.url)), fetcher }));
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('https://**', route => route.abort());
try {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('[data-action=add]').first().click();
  await page.locator('#form-categories [data-category=books]').click();
  assert.doesNotMatch(await page.locator('#catalog-links').innerText(), /Open Library|Apple Books/);
  for (const query of ['бойц', 'Бойцовский клуб', 'бойцовский клую']) {
    await page.locator('#plan-title').fill(query);
    await page.locator('#catalog-list [role=option]').first().waitFor();
    assert.equal(await page.locator('#catalog-list strong').first().innerText(), 'Бойцовский клуб');
    assert.match(await page.locator('#catalog-list small').first().innerText(), /Чак Паланик/);
  }
  await page.locator('#plan-title').press('ArrowDown'); await page.locator('#plan-title').press('Enter');
  assert.equal(await page.locator('#plan-title').inputValue(), 'Бойцовский клуб');
  assert.equal(await page.locator('#plan-image').inputValue(), image);
  assert.equal(await page.locator('#catalog-preview a').getAttribute('href'), 'https://www.litres.ru/130977/');
  await page.locator('#save-plan').click(); await page.locator('#add-modal').waitFor({ state: 'hidden' });
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('.plan-card h3').innerText(), 'Бойцовский клуб');
  assert.equal(await page.locator('.card-author').innerText(), 'Чак Паланик');
  assert.equal(await page.locator('.card-source').getAttribute('href'), 'https://www.litres.ru/130977/');
  assert.deepEqual(errors, []);
  console.log('BOOKS UI OK: Russian title, typo, suggestions, author, cover, selection and saved source after reload.');
} finally {
  await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); database.close();
}
