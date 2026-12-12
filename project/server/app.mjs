import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { handleApi } from './routes/plans.mjs';
import { handleCatalog } from './routes/catalog.mjs';

const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const loopback = hostname => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

export function createApp({ database, publicRoot, fetcher = globalThis.fetch, placesApiKey }) {
  const root = path.resolve(publicRoot);
  return async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
      if (url.pathname === '/api/health') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ app: 'ryadom', version: 2 })); return;
      }
      if (url.pathname === '/api/catalog') {
        const origin = req.headers.origin;
        if (origin && origin !== url.origin) {
          let allowed = false;
          try { const caller = new URL(origin); allowed = loopback(caller.hostname) && loopback(url.hostname) && ['http:', 'https:'].includes(caller.protocol); } catch {}
          if (!allowed) { res.writeHead(403); res.end('Origin not allowed'); return; }
          res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
        }
        const response = await handleCatalog(new Request(url, { method: req.method }), { fetcher, placesApiKey });
        res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return;
      }
      if (url.pathname === '/api/plans') {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 20000) { res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Слишком большой запрос.' })); return; }
        }
        const request = new Request(url, { method: req.method, headers: req.headers, ...(body ? { body } : {}) });
        const response = await handleApi(request, database);
        res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end('Method not allowed'); return; }
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.includes('\\')) { res.writeHead(404); res.end('Not found'); return; }
      const entry = pathname === '/' || pathname === '/index.html';
      const publicAsset = ['/project/web/', '/project/shared/', '/project/public/'].some(prefix => pathname.startsWith(prefix));
      if (!entry && !publicAsset) { res.writeHead(404); res.end('Not found'); return; }
      const filename = path.resolve(root, '.' + (entry ? '/index.html' : pathname));
      const relative = path.relative(root, filename);
      if (relative.startsWith('..') || path.isAbsolute(relative) || !contentTypes[path.extname(filename)]) { res.writeHead(404); res.end('Not found'); return; }
      try {
        const bytes = await readFile(filename);
        res.writeHead(200, { 'Content-Type': contentTypes[path.extname(filename)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : bytes);
      } catch (error) {
        if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
        res.writeHead(404); res.end('Not found');
      }
    } catch (error) {
      console.error('Request failed:', error.message);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Не удалось обработать запрос.' }));
    }
  };
}
