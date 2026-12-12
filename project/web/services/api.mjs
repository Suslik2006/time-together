const configured = document.querySelector('meta[name="api-base"]')?.content.trim();
export const apiBase = configured?.replace(/\/$/, '') || '';
export const requiresRemote = Boolean(apiBase) || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const storageKey = `ryadom-access:${apiBase || location.origin}`;
let accessKey = '';
try { accessKey = sessionStorage.getItem(storageKey) || ''; } catch {}

export function setAccessKey(value) {
  accessKey = value;
  try { if (value) sessionStorage.setItem(storageKey, value); else sessionStorage.removeItem(storageKey); } catch {}
}

export async function apiFetch(path, options = {}, base = apiBase) {
  if (!base && location.hostname.endsWith('.github.io')) throw new Error('Для общих планов нужно подключить облачный API. Укажите RYADOM_API_BASE при публикации сайта.');
  const headers = new Headers(options.headers);
  if (accessKey) headers.set('Authorization', `Bearer ${encodeURIComponent(accessKey)}`);
  const response = await fetch(`${base}${path}`, { ...options, headers, cache: 'no-store', credentials: 'omit' });
  if (response.status === 401) {
    setAccessKey('');
    window.dispatchEvent(new Event('ryadom-access-required'));
  }
  return response;
}
