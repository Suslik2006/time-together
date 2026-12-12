export async function fetchJson(url, { fetcher = globalThis.fetch, headers, signal, timeout = 8000 } = {}) {
  const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout);
  const response = await fetcher(url, { headers: { Accept: 'application/json', ...headers }, signal: requestSignal, cache: 'no-store' });
  if (!response.ok) throw new Error(`External catalog HTTP ${response.status}`);
  return response.json();
}
