import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';

test('the modular server serves assets, protects private files, and supports catalog requests from Live Server', async () => {
  const db = openDatabase(':memory:');
  const server = http.createServer(createApp({ database: db, publicRoot: fileURLToPath(new URL('../../', import.meta.url)), fetcher: async url => Response.json(url.includes('steamcommunity.com') ? [{ appid: 1426210, name: 'It Takes Two' }] : { items: [] }) }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const root = await fetch(base); const html = await root.text();
    assert.ok(html.length < 2500); assert.match(html, /project\/web\/main.mjs/); assert.doesNotMatch(html, /<style>|base64|__RYADOM_STEAM/);
    for (const asset of ['/project/web/main.mjs', '/project/web/styles/index.css', '/project/shared/categories.mjs']) assert.equal((await fetch(base + asset)).status, 200);
    for (const hidden of ['/project/data/ryadom.sqlite', '/project/server/providers/steam.mjs', '/project/public/../../server/dev.mjs', '/project/public/%2e%2e%5cserver%5cdev.mjs']) assert.equal((await fetch(base + hidden)).status, 404);
    const publicResponse = await fetch(base + '/api/catalog?category=games&q=it', { headers: { Origin: 'http://127.0.0.1:5500' } });
    assert.equal(publicResponse.status, 200); assert.equal(publicResponse.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5500');
    assert.equal((await fetch(base + '/api/catalog?category=games&q=it', { headers: { Origin: 'https://foreign.test' } })).status, 403);
    assert.deepEqual((await (await fetch(base + '/api/plans')).json()).plans, []);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); db.close(); }
});
