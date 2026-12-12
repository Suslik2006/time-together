import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configureCloud } from '../scripts/configure-cloud.mjs';
import { verifyDeployment } from '../scripts/verify-deployment.mjs';
import worker from '../server/worker.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';

const databaseId = '12345678-1234-1234-1234-123456789abc';
const env = { CLOUDFLARE_API_TOKEN: 'test-cloud-token', CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), APP_ACCESS_KEY: 'test-shared-key', GITHUB_REPOSITORY: 'Test-Owner/Time_together' };

test('first deployment creates its database and derives GitHub origin without manual URL or UUID settings', async () => {
  const calls = [];
  const config = await configureCloud({ env, fetcher: async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.headers.Authorization, 'Bearer test-cloud-token');
    if (options.method === 'POST') return Response.json({ success: true, result: { uuid: databaseId, name: JSON.parse(options.body).name } });
    return Response.json({ success: true, result: [] });
  } });
  assert.equal(calls.length, 2);
  assert.match(config.name, /^ryadom-time-together-[a-f0-9]{8}$/);
  assert.equal(config.vars.ALLOWED_ORIGINS, 'https://test-owner.github.io');
  assert.equal(config.d1_databases[0].database_id, databaseId);
  assert.equal(config.assets.binding, 'ASSETS');
  assert.deepEqual(config.assets.run_worker_first, ['/api/*']);
  assert.doesNotMatch(JSON.stringify(config), /test-cloud-token|test-shared-key/);
});

test('repeat deployments reuse the same database and preserve an explicitly selected existing database', async () => {
  let calls = 0;
  const config = await configureCloud({ env, fetcher: async (url, options) => {
    calls++; assert.notEqual(options.method, 'POST', 'existing databases must not be replaced');
    const name = new URL(url).searchParams.get('name');
    return Response.json({ success: true, result: [{ uuid: databaseId, name }] });
  } });
  assert.equal(calls, 1); assert.equal(config.d1_databases[0].database_id, databaseId);
  const existing = await configureCloud({ env: { ...env, RYADOM_D1_DATABASE_ID: databaseId }, fetcher: async url => {
    assert.ok(url.endsWith('/' + databaseId));
    return Response.json({ success: true, result: { uuid: databaseId, name: 'previous-shared-plans' } });
  } });
  assert.equal(existing.d1_databases[0].database_name, 'previous-shared-plans');
});

test('missing credentials and cloud failures stop publication instead of producing an unconnected site', async () => {
  await assert.rejects(() => configureCloud({ env: {} }), /CLOUDFLARE_API_TOKEN/);
  let calls = 0;
  await assert.rejects(() => configureCloud({ env, fetcher: async () => { calls++; return Response.json({ success: false }, { status: 403 }); } }), /permissions/);
  assert.equal(calls, 1, 'a permissions failure must not trigger database creation');
});

test('deployment verification checks static assets, access, shared database and all four search routes', async () => {
  const database = openDatabase(':memory:');
  const calls = [];
  const bindings = { DB: database, APP_ACCESS_KEY: env.APP_ACCESS_KEY, ASSETS: { fetch: async request => {
    if (new URL(request.url).pathname === '/') return new Response('<script type="module" src="./project/web/main.mjs"></script>', { headers: { 'Content-Type': 'text/html' } });
    return new Response('export {};', { headers: { 'Content-Type': 'text/javascript' } });
  } } };
  const fetcher = (url, options) => { calls.push(new URL(url).pathname); return worker.fetch(new Request(url, options), bindings); };
  try {
    await verifyDeployment('https://ryadom.example.workers.dev', env.APP_ACCESS_KEY, { fetcher });
    assert.equal(calls.filter(path => path === '/api/catalog').length, 4);
    await assert.rejects(() => verifyDeployment('https://ryadom.example.workers.dev', 'wrong', { fetcher }), /401/);
    bindings.DB = null;
    await assert.rejects(() => verifyDeployment('https://ryadom.example.workers.dev', env.APP_ACCESS_KEY, { fetcher }), /503/);
  } finally { database.close(); }
});
