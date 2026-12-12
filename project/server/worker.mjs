import { handleCatalog } from './routes/catalog.mjs';
import { handleApi } from './routes/plans.mjs';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
async function authorized(request, secret) {
  const supplied = request.headers.get('authorization') || '';
  if (!supplied.startsWith('Bearer ') || supplied.length > 4096) return false;
  let token;
  try { token = decodeURIComponent(supplied.slice(7)); } catch { return false; }
  const encode = value => new TextEncoder().encode(value);
  const [expected, actual] = await Promise.all([secret, token].map(value => crypto.subtle.digest('SHA-256', encode(value))));
  const bytes = new Uint8Array(expected), candidate = new Uint8Array(actual);
  let difference = 0;
  for (let index = 0; index < bytes.length; index++) difference |= bytes[index] ^ candidate[index];
  return difference === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('origin');
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'Страница не найдена.' }, 404);
    const allowedOrigins = (env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
    if (origin && origin !== url.origin && !allowedOrigins.includes(origin)) return json({ error: 'Этот адрес сайта не подключён к API.' }, 403);
    const finish = response => {
      const headers = new Headers(response.headers);
      if (origin) { headers.set('Access-Control-Allow-Origin', origin); headers.set('Vary', 'Origin'); }
      headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      headers.set('Cache-Control', 'no-store');
      return new Response(response.body, { status: response.status, headers });
    };
    if (request.method === 'OPTIONS') return finish(new Response(null, { status: 204 }));
    if (url.pathname === '/api/health' && request.method === 'GET') return finish(json({ app: 'ryadom', version: 3 }));
    if (!['/api/plans', '/api/catalog', '/api/session'].includes(url.pathname)) return finish(json({ error: 'Страница не найдена.' }, 404));
    if (!env.APP_ACCESS_KEY) return finish(json({ error: 'В облачном API ещё не настроен код доступа.' }, 503));
    if (!await authorized(request, env.APP_ACCESS_KEY)) return finish(json({ error: 'Введите верный общий код доступа.' }, 401));
    try {
      if (url.pathname === '/api/session') return finish(request.method === 'GET' ? json({ ok: true }) : json({ error: 'Метод не поддерживается.' }, 405));
      if (url.pathname === '/api/catalog') return finish(await handleCatalog(request, { placesApiKey: env.DGIS_API_KEY }));
      return finish(await handleApi(request, env.DB, { allowedOrigins }));
    } catch (error) {
      console.error('Cloud API request failed:', error.message);
      return finish(json({ error: 'Облачный сервер временно недоступен. Повторите попытку.' }, 503));
    }
  },
};
