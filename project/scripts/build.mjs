import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const target = new URL('dist/', root);
await mkdir(new URL('public/project/', target), { recursive: true });
const apiBase = (process.env.RYADOM_API_BASE || '').trim().replace(/\/$/, '');
if (apiBase) {
  const parsed = new URL(apiBase);
  if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error('RYADOM_API_BASE must be an HTTPS origin, for example https://ryadom-api.example.workers.dev');
}
if (process.env.RYADOM_DEPLOY_TARGET === 'pages' && !apiBase) throw new Error('GitHub Pages needs the deployed API address. Run npm run cloud:publish first; the GitHub workflow does this automatically.');
const html = await readFile(new URL('../index.html', root), 'utf8');
await writeFile(new URL('public/index.html', target), html.replace('<meta name="api-base" content="" />', `<meta name="api-base" content="${apiBase}" />`));
await writeFile(new URL('public/.nojekyll', target), '');
for (const name of ['web', 'shared', 'public']) await cp(new URL(name + '/', root), new URL('public/project/' + name + '/', target), { recursive: true });
for (const name of ['server', 'shared', 'drizzle']) await cp(new URL(name + '/', root), new URL(name + '/', target), { recursive: true });
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
await writeFile(new URL('package.json', target), JSON.stringify({ ...pkg, scripts: { start: 'node server/dev.mjs' } }, null, 2));
console.log('Built dist/: separate HTML, CSS, ES modules, and Node server. No catalog data or user database copied.');
