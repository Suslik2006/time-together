import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { configureCloud } from './configure-cloud.mjs';

const config = await configureCloud();
await writeFile(new URL('../wrangler.deploy.json', import.meta.url), JSON.stringify(config, null, 2));
console.log(`Publishing ${config.name} with its shared database.`);
for (const script of ['build.mjs', 'deploy-cloud.mjs']) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit',
    env: { ...process.env, RYADOM_API_BASE: '', RYADOM_DEPLOY_TARGET: 'cloud' },
  });
  if (result.error || result.status !== 0) { process.exitCode = result.status || 1; break; }
}
