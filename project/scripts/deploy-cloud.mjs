import { spawnSync } from 'node:child_process';
import { appendFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'APP_ACCESS_KEY']) if (!process.env[name]?.trim()) throw new Error(`Missing deployment secret: ${name}`);
const config = JSON.parse(await readFile(new URL('../wrangler.deploy.json', import.meta.url), 'utf8'));
const cwd = fileURLToPath(new URL('../', import.meta.url));
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
function run(args, input) {
  const result = spawnSync(process.execPath, [wrangler, ...args, '--config', 'wrangler.deploy.json'], {
    cwd, input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) throw new Error(`Cloud deployment failed during: ${args.slice(0, 3).join(' ')}`);
  return result.stdout;
}
run(['d1', 'migrations', 'apply', 'DB', '--remote']);
const output = run(['deploy']);
const secrets = { APP_ACCESS_KEY: process.env.APP_ACCESS_KEY };
if (process.env.DGIS_API_KEY) secrets.DGIS_API_KEY = process.env.DGIS_API_KEY;
run(['secret', 'bulk'], JSON.stringify(secrets));
const siteUrl = output.match(new RegExp(`https://${config.name}\\.[a-z0-9-]+\\.workers\\.dev`))?.[0];
if (!siteUrl) throw new Error('Deployment returned no workers.dev address. Enable a Workers subdomain in your Cloudflare account.');

const { verifyDeployment } = await import('./verify-deployment.mjs');
for (let attempt = 0; ; attempt++) {
  try { await verifyDeployment(siteUrl, process.env.APP_ACCESS_KEY); break; }
  catch (error) { if (attempt === 5) throw error; await delay(2000); }
}
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `site_url=${siteUrl}\n`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Рядом опубликован\n\n[Открыть сайт](${siteUrl})\n\nСайт, API поиска и общая база развёрнуты вместе.\n`);
console.log(`Ryadom is ready: ${siteUrl}`);
