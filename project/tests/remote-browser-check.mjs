import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createApp } from '../server/app.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';
import worker from '../server/worker.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const database = openDatabase(':memory:');
const env = { DB: database, APP_ACCESS_KEY: 'Общий код для двоих 100% ❤️' };
const api = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const response = await worker.fetch(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, ...(body ? { body } : {}) }), env);
  res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text());
});
await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
const apiBase = `http://127.0.0.1:${api.address().port}`;
const app = createApp({ database: null, publicRoot: fileURLToPath(new URL('../../', import.meta.url)) });
const prefix = '/time-together/';
const site = http.createServer(async (req, res) => {
  if (req.url === prefix) {
    const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html.replace('<meta name="api-base" content="" />', `<meta name="api-base" content="${apiBase}" />`)); return;
  }
  if (!req.url.startsWith(prefix)) { res.writeHead(404); res.end('Not found'); return; }
  req.url = req.url.slice(prefix.length - 1); return app(req, res);
});
await new Promise(resolve => site.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${site.address().port}`, base = origin + prefix;
env.ALLOWED_ORIGINS = origin;
const browser = await chromium.launch({ headless: true });
const firstContext = await browser.newContext(), secondContext = await browser.newContext();
const first = await firstContext.newPage(), second = await secondContext.newPage();
const errors = [], missingAssets = [];
for (const page of [first, second]) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() === 404 && response.url().startsWith(origin)) missingAssets.push(response.url()); });
  await page.route('https://**', route => route.abort());
}
async function login(page) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('#access-modal').waitFor({ state: 'visible' });
  await page.locator('#access-key').fill('wrong'); await page.locator('#access-form button').click();
  await page.locator('#access-error').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#access-modal').isVisible(), true);
  await page.locator('#access-key').fill(env.APP_ACCESS_KEY); await page.locator('#access-form button').click();
  await page.locator('#access-modal').waitFor({ state: 'hidden' });
  await page.locator('#results .empty-state').waitFor();
}
try {
  await login(first); await login(second);
  assert.equal(await first.locator('.theme-switcher button').count(), 2);
  await first.locator('.topbar-theme').click();
  await first.locator('[data-action=add]').first().click();
  await first.locator('#form-categories [data-category=places]').click();
  await first.locator('#plan-title').fill('Наша прогулка');
  await first.locator('.coordinate-details').evaluate(el => { el.open = true; });
  await first.locator('#place-lat').fill('56.01'); await first.locator('#place-lng').fill('92.85');
  await first.locator('[data-action=set-coordinates]').click();
  await first.locator('#place-label').fill('Красноярск, набережная');
  await first.locator('#save-plan').click(); await first.locator('#add-modal').waitFor({ state: 'hidden' });
  await second.locator('.plan-card').waitFor({ timeout: 10000 });
  assert.match(await second.locator('.plan-card').innerText(), /Наша прогулка/);
  await second.locator('.card-open').click();
  await second.locator('#plan-modal').waitFor({ state: 'visible' });
  await second.locator('[data-action=edit-plan]').click();
  await second.locator('#edit-plan-title').fill('Наша прогулка у реки');
  await second.locator('#edit-plan-note').fill('Встречаемся вечером\nБерём чай');
  await second.locator('#save-plan-edit').click();
  await second.locator('#edit-plan-form').waitFor({ state: 'hidden' });
  await first.waitForFunction(() => document.querySelector('.card-open')?.textContent === 'Наша прогулка у реки', undefined, { timeout: 10000 });
  await second.locator('#plan-modal [data-action=show-place]').click();
  assert.equal(new URL(await second.locator('#place-map iframe').getAttribute('src')).searchParams.get('pt'), '92.85,56.01,pm2rdm');
  assert.equal(new URL(await second.locator('#open-map').getAttribute('href')).hostname, 'yandex.ru');
  await second.locator('[data-action=close-place]').click();
  assert.equal(await second.locator('#plan-modal').isVisible(), true, 'closing the map returns to the full card');
  await second.locator('[data-action=close-plan]').click();
  await second.locator('.plan-card [data-action=complete]').click();
  await first.locator('.plan-card').waitFor({ state: 'detached', timeout: 10000 });
  await second.locator('.plan-card').waitFor({ state: 'detached' });
  await first.reload({ waitUntil: 'networkidle' });
  assert.equal(await first.locator('#access-modal').isVisible(), false, 'access survives reload in this tab');
  assert.equal(await first.locator('.plan-card').count(), 0);
  await first.locator('[data-status=done]').click();
  assert.equal(await first.locator('.plan-card.is-done').count(), 1);
  await first.locator('.card-open').click();
  assert.equal(await first.locator('#plan-detail-note').textContent(), 'Встречаемся вечером\nБерём чай');
  await first.locator('[data-action=close-plan]').click();
  await second.locator('[data-status=done]').click();
  await second.locator('[data-action=delete]').click(); await second.locator('[data-action=confirm-delete]').click();
  await first.locator('.plan-card').waitFor({ state: 'detached', timeout: 10000 });
  assert.equal(await first.evaluate(() => localStorage.getItem('ryadom-plans-v1')), null, 'cloud plans are not copied into a separate local collection');
  assert.deepEqual(errors, []); assert.deepEqual(missingAssets, []);
  await first.setViewportSize({ width: 390, height: 844 });
  await first.waitForFunction(() => document.querySelector('.sidebar').getBoundingClientRect().right <= 1);
  assert.equal(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mkdir(new URL('../artifacts/', import.meta.url), { recursive: true });
  await first.screenshot({ path: fileURLToPath(new URL('../artifacts/remote-mobile.png', import.meta.url)), fullPage: true, animations: 'disabled' });
  console.log('REMOTE UI OK: GitHub project subpath, protected cross-origin API, two browser sessions, shared additions/edits/completion/deletion, reload, themes, and mobile.');
} finally {
  await browser.close();
  for (const server of [site, api]) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  database.close();
}
