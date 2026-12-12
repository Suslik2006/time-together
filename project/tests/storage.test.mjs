import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlansClient } from '../shared/storage.mjs';

const memoryStorage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};

test('a static host returning HTML uses browser storage and preserves edits after reload', async () => {
  const storage = memoryStorage(); let calls = 0;
  const fetcher = async () => { calls++; return new Response('<!DOCTYPE html><html>Static app</html>', { headers: { 'Content-Type': 'text/html' } }); };
  const client = createPlansClient({ fetcher, storage });
  assert.equal((await client.request()).plans.length, 0);
  assert.equal(client.mode, 'browser');
  const { plan } = await client.request('POST', { title: 'It Takes Two', category: 'games', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1426210/header.jpg', note: '' });
  await client.request('PATCH', { id: plan.id, done: true });
  const reopened = createPlansClient({ fetcher, storage });
  const saved = (await reopened.request()).plans.find(item => item.id === plan.id);
  assert.equal(saved.done, true); assert.equal(saved.image, plan.image);
  await reopened.request('DELETE', { id: plan.id });
  assert.equal((await reopened.request()).plans.some(item => item.id === plan.id), false);
  assert.equal(calls, 2, 'only startup detection calls a missing backend');
});

test('a missing API on a static host falls back, but a database outage does not', async () => {
  const local = createPlansClient({ storage: memoryStorage(), fetcher: async () => new Response('Not found', { status: 404 }) });
  assert.equal((await local.request()).plans.length, 0);
  const unavailable = createPlansClient({ storage: memoryStorage(), fetcher: async () => Response.json({ error: 'База данных пока недоступна.' }, { status: 503 }) });
  await assert.rejects(() => unavailable.request(), /База данных/);
  assert.equal(unavailable.mode, 'auto');
});

test('an established server never silently switches to a separate local collection', async () => {
  let calls = 0;
  const client = createPlansClient({ storage: memoryStorage(), fetcher: async () => ++calls === 1 ? Response.json({ plans: [] }) : new Response('<!DOCTYPE html><html>Error</html>', { status: 200 }) });
  assert.deepEqual((await client.request()).plans, []);
  await assert.rejects(() => client.request(), /страницу вместо данных/);
  assert.equal(client.mode, 'server');
});

test('new local collections start empty and deleted plans do not return', async () => {
  const storage = memoryStorage();
  const client = createPlansClient({ storage, forceLocal: true });
  assert.deepEqual((await client.request()).plans, []);
  const reference = { source: 'steam', id: '1426210' };
  const { plan } = await client.request('POST', { title: 'It Takes Two', category: 'games', reference });
  assert.deepEqual((await client.request()).plans[0].reference, reference);
  await client.request('DELETE', { id: plan.id });
  const reopened = createPlansClient({ storage, forceLocal: true });
  assert.deepEqual((await reopened.request()).plans, []);
});

test('network failures and invalid JSON have readable errors without creating local data', async () => {
  const storage = memoryStorage();
  const offline = createPlansClient({ storage, fetcher: async () => { throw new Error('fetch failed'); } });
  await assert.rejects(() => offline.request(), /Нет соединения/);
  assert.equal(storage.getItem('ryadom-plans-v1'), null);
  const invalid = createPlansClient({ storage, fetcher: async () => new Response('bad json', { headers: { 'Content-Type': 'application/json' } }) });
  await assert.rejects(() => invalid.request(), /Сервер вернул/);
});

test('selected book authors survive reloading browser storage', async () => {
  const storage = memoryStorage();
  const client = createPlansClient({ storage, forceLocal: true });
  await client.request('POST', { title: 'Маленький принц', category: 'books', author: 'Antoine de Saint-Exupéry' });
  const reopened = createPlansClient({ storage, forceLocal: true });
  assert.equal((await reopened.request()).plans[0].author, 'Antoine de Saint-Exupéry');
});
