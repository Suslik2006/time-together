import { apiBase, apiFetch } from './api.mjs';
let selectedBase;
const loopback = hostname => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

export async function searchExternalCatalog(category, query, { signal, center } = {}) {
  const params = new URLSearchParams({ category, q: query });
  if (category === 'places' && center) { params.set('lat', center.lat); params.set('lng', center.lng); }
  const candidates = selectedBase !== undefined ? [selectedBase] : apiBase ? [apiBase] : ['', ...(loopback(location.hostname) && location.port !== '5173' ? ['http://127.0.0.1:5173'] : [])];
  let connectionError;
  for (const base of candidates) {
    try {
      const response = await apiFetch(`/api/catalog?${params}`, { signal }, base);
      if (!response.headers.get('content-type')?.includes('application/json') || response.status === 404) throw new Error('Поиск не подключён.');
      const data = await response.json(); selectedBase = base;
      if (!response.ok) throw Object.assign(new Error(data.error || 'Источник сейчас недоступен.'), { providerError: true });
      if (!Array.isArray(data.results)) throw new Error('Источник вернул неверный ответ.');
      return data.results;
    } catch (error) {
      if (signal?.aborted || error.providerError) throw error;
      connectionError = error;
    }
  }
  selectedBase = undefined;
  throw new Error(loopback(location.hostname) && !apiBase
    ? 'Сервер поиска не запущен. Откройте «Запустить.cmd» в папке проекта и повторите поиск.'
    : 'Не удалось подключиться к облачному поиску. Проверьте интернет или повторите попытку позже.', { cause: connectionError });
}
