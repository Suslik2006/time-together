import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const uuid = value => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) && !/^0+-0+-0+-0+-0+$/.test(value);

export async function configureCloud({ env = process.env, fetcher = globalThis.fetch } = {}) {
  for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'APP_ACCESS_KEY']) {
    if (!env[name]?.trim()) throw new Error(`Add the ${name} repository secret in GitHub Settings → Secrets and variables → Actions.`);
  }
  if (!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID)) throw new Error('CLOUDFLARE_ACCOUNT_ID must be the 32-character account ID from Cloudflare.');
  if (env.APP_ACCESS_KEY.length > 256) throw new Error('APP_ACCESS_KEY must contain at most 256 characters.');
  const repository = env.GITHUB_REPOSITORY || 'local/ryadom';
  const suffix = createHash('sha256').update(repository.toLowerCase()).digest('hex').slice(0, 8);
  const slug = repository.split('/').at(-1).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 38) || 'site';
  const name = env.RYADOM_SITE_NAME || `ryadom-${slug}-${suffix}`;
  if (!/^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(name)) throw new Error('RYADOM_SITE_NAME must contain 2–63 lowercase letters, digits or hyphens.');
  const origins = (env.RYADOM_ALLOWED_ORIGINS || (env.GITHUB_REPOSITORY ? `https://${repository.split('/')[0]}.github.io` : '')).split(',').map(value => value.trim()).filter(Boolean).map(value => {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.origin.toLowerCase() !== value.toLowerCase()) throw new Error('RYADOM_ALLOWED_ORIGINS must contain HTTPS origins without a path or trailing slash.');
    return url.origin;
  });
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/d1/database`;
  const api = async (url, options = {}) => {
    const response = await fetcher(url, { ...options, headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000) });
    const data = await response.json();
    if (!response.ok || data.success === false) throw new Error(`Cloudflare D1 request failed (HTTP ${response.status}). Check the token's D1 permissions and account ID.`);
    return data;
  };
  let database;
  if (env.RYADOM_D1_DATABASE_ID) {
    if (!uuid(env.RYADOM_D1_DATABASE_ID)) throw new Error('RYADOM_D1_DATABASE_ID must contain a valid database UUID.');
    database = (await api(`${endpoint}/${env.RYADOM_D1_DATABASE_ID}`)).result;
  } else {
    for (let page = 1; ; page++) {
      const data = await api(`${endpoint}?${new URLSearchParams({ name, page: String(page), per_page: '100' })}`);
      if (!Array.isArray(data.result)) throw new Error('Cloudflare returned an invalid database list.');
      database = data.result.find(item => item.name === name);
      if (database || data.result.length < (data.result_info?.per_page || 100) || page * (data.result_info?.per_page || 100) >= (data.result_info?.total_count ?? Infinity)) break;
    }
    if (!database) database = (await api(endpoint, { method: 'POST', body: JSON.stringify({ name }) })).result;
  }
  if (!uuid(database?.uuid) || typeof database.name !== 'string') throw new Error('Cloudflare returned an invalid database identifier.');
  const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  config.name = name;
  config.vars.ALLOWED_ORIGINS = [...new Set(origins)].join(',');
  config.d1_databases[0] = { ...config.d1_databases[0], database_name: database.name, database_id: database.uuid };
  return config;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = await configureCloud();
  await writeFile(new URL('../wrangler.deploy.json', import.meta.url), JSON.stringify(config, null, 2));
  console.log(`Cloud deployment prepared: ${config.name}. Database is ready; credentials remain in environment secrets.`);
}
