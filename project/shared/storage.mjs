import { normalizeReference, normalizeBookAuthor } from './sources.mjs';
import { normalizePlanUpdate } from './plan-updates.mjs';

export function createPlansClient({ fetcher = globalThis.fetch, storage, forceLocal = false, apiBase = '', requireServer = Boolean(apiBase) } = {}) {
  let mode = forceLocal ? 'browser' : 'auto';
  const storageKey = 'ryadom-plans-v1';
  function localRequest(method, body) {
    let data, target;
    try {
      target = storage || globalThis.localStorage;
      const raw = target.getItem(storageKey);
      data = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(data)) throw new Error();
    } catch { throw new Error('Не удалось прочитать планы в браузере. Проверьте, разрешено ли сохранение данных для сайта.'); }
    let result;
    if (method === 'POST') {
      const now = Date.now();
      const id = globalThis.crypto?.randomUUID?.() || `plan-${now}-${Math.random().toString(36).slice(2)}`;
      const plan = { ...body, id, image: body.image || '', author: normalizeBookAuthor(body.author, body.category), reference: normalizeReference(body.reference, body.category), done: false, createdAt: now, updatedAt: now };
      data.unshift(plan); result = { plan };
    } else if (method === 'PATCH') {
      const changes = normalizePlanUpdate(body);
      if (!data.some(plan => plan.id === body.id)) throw new Error('Этот план уже удалён.');
      data = data.map(plan => plan.id === body.id ? { ...plan, ...changes, updatedAt: Date.now() } : plan); result = { ok: true };
    } else if (method === 'DELETE') {
      data = data.filter(plan => plan.id !== body.id); result = { ok: true };
    } else result = { plans: data };
    try { target.setItem(storageKey, JSON.stringify(data)); }
    catch { throw new Error('Не удалось сохранить планы в браузере. Разрешите хранение данных или запустите приложение через сервер проекта.'); }
    return result;
  }
  async function request(method = 'GET', body) {
    if (mode === 'auto' && method !== 'GET') await request();
    if (mode === 'browser') return localRequest(method, body);
    let response;
    try {
      response = await fetcher(apiBase.replace(/\/$/, '') + '/api/plans' + (method === 'DELETE' ? `?id=${encodeURIComponent(body.id)}` : ''), {
        method, cache: 'no-store', signal: AbortSignal.timeout(12000),
        ...(method === 'POST' || method === 'PATCH' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
    } catch (error) { throw new Error('Нет соединения с сервером. Проверьте интернет и адрес облачного API.', { cause: error }); }
    const raw = await response.text();
    const isHtml = /^\s*(?:<!doctype\s+html|<html\b)/i.test(raw) || response.headers.get('content-type')?.includes('text/html');
    // Detect a static host only at startup. Never switch storage after a server failure.
    if (!requireServer && mode === 'auto' && method === 'GET' && ((response.ok && isHtml) || [404, 405].includes(response.status))) {
      mode = 'browser'; return localRequest(method, body);
    }
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error('Сервер вернул страницу вместо данных. Перезапустите сервер проекта и обновите страницу.'); }
    if (!response.ok) throw new Error(data?.error || 'Не удалось сохранить изменение. Попробуйте ещё раз.');
    if (!data || (method === 'GET' && !Array.isArray(data.plans))) throw new Error('Сервер вернул некорректные данные. Попробуйте ещё раз.');
    mode = 'server'; return data;
  }
  return { request, get mode() { return mode; } };
}
