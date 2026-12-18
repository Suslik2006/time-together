import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/worker.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';
import { createPlansClient } from '../shared/storage.mjs';

const origin = 'https://couple.github.io';
const env = { APP_ACCESS_KEY: 'test-code-for-two-devices', ALLOWED_ORIGINS: origin };
const call = (path, { method = 'GET', body, token = env.APP_ACCESS_KEY, caller = origin } = {}, bindings = env) => worker.fetch(new Request('https://ryadom-api.example.workers.dev' + path, {
  method, headers: { Origin: caller, ...(token ? { Authorization: `Bearer ${encodeURIComponent(token)}` } : {}), ...(body ? { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
}), bindings);

test('cloud API handles authenticated cross-origin requests and preflights without exposing secrets', async () => {
  const health = await call('/api/health', { token: '' });
  assert.equal(health.status, 200); assert.deepEqual(await health.json(), { app: 'ryadom', version: 3 });
  const preflight = await call('/api/plans', { method: 'OPTIONS', token: '' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.match(preflight.headers.get('access-control-allow-methods'), /PATCH/);
  assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
  for (const token of ['', 'wrong-code']) {
    const response = await call('/api/plans', { token });
    assert.equal(response.status, 401); assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.doesNotMatch(await response.text(), /test-code-for-two-devices/);
  }
  assert.equal((await call('/api/session')).status, 200);
  assert.equal((await call('/api/session', { token: 'Наш общий код 100% ❤️' }, { ...env, APP_ACCESS_KEY: 'Наш общий код 100% ❤️' })).status, 200);
  assert.equal((await call('/api/plans', { caller: 'https://foreign.test' })).status, 403);
  assert.equal((await call('/api/plans', {}, { ...env, APP_ACCESS_KEY: '' })).status, 503);
  assert.equal((await call('/api/plans')).status, 503, 'missing cloud database does not produce a private local collection');
});

test('two remote clients share additions, completion and deletion through D1-compatible storage', async () => {
  const database = openDatabase(':memory:');
  const fetcher = async (url, options) => {
    assert.equal(new URL(url).origin, 'https://ryadom-api.example.workers.dev');
    return worker.fetch(new Request(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${env.APP_ACCESS_KEY}`, Origin: origin, 'Sec-Fetch-Site': 'cross-site' } }), { ...env, DB: database });
  };
  const options = { fetcher, apiBase: 'https://ryadom-api.example.workers.dev' };
  const first = createPlansClient(options), second = createPlansClient(options);
  try {
    const reference = { source: 'dgis', id: '70000001029535674' }, location = { lat: 56.01, lng: 92.85, label: 'Красноярск, набережная' };
    const { plan } = await first.request('POST', { title: 'Парк', category: 'places', location, reference });
    assert.equal((await second.request()).plans[0].id, plan.id);
    assert.deepEqual((await second.request()).plans[0].location, location);
    assert.deepEqual((await second.request()).plans[0].reference, reference);
    await second.request('PATCH', { id: plan.id, done: true });
    await second.request('PATCH', { id: plan.id, title: 'Парк у реки', note: 'Берём чай' });
    assert.equal((await first.request()).plans[0].done, true);
    const updated = (await first.request()).plans[0];
    assert.equal(updated.title, 'Парк у реки');assert.equal(updated.note, 'Берём чай');
    assert.deepEqual(updated.location, location);assert.deepEqual(updated.reference, reference);
    await second.request('DELETE', { id: plan.id });
    assert.deepEqual((await first.request()).plans, []);
    assert.equal(first.mode, 'server'); assert.equal(second.mode, 'server');
  } finally { database.close(); }
});

test('configured remote storage never falls back to a separate browser collection', async () => {
  let localWrites = 0;
  const storage = { getItem: () => null, setItem: () => localWrites++ };
  for (const response of [new Response('Not found', { status: 404 }), new Response('<!doctype html><html>Wrong API address</html>', { headers: { 'Content-Type': 'text/html' } })]) {
    const client = createPlansClient({ apiBase: 'https://wrong-api.test', storage, fetcher: async () => response });
    await assert.rejects(() => client.request());
    assert.equal(client.mode, 'auto');
  }
  assert.equal(localWrites, 0);
});
