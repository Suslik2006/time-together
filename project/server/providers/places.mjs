import { fetchJson } from './http.mjs';
import { referenceUrl, sourceLabels, yandexMapUrl } from '../../shared/sources.mjs';

const text = (value, limit = 200) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const validPoint = point => Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point?.lng) && Math.abs(point.lng) <= 180;

function entry(title, address, point, reference) {
  const source = reference ? sourceLabels[reference.source] : 'Яндекс Карты';
  return { id: reference ? `${reference.source}-${reference.id}` : `yandex-${point.lng},${point.lat}-${title}`, category: 'places', title: title.slice(0, 100),
    subtitle: address || source, image: '', reference,
    location: { ...point, label: address.slice(0, 200) }, source, url: reference ? referenceUrl(reference) : yandexMapUrl(point) };
}

async function searchYandex(query, { fetcher, center }) {
  const url = new URL('https://yandex.ru/maps/');
  url.searchParams.set('text', query);
  url.searchParams.set('results', '8');
  if (validPoint(center)) {
    url.searchParams.set('ll', `${center.lng},${center.lat}`);
    url.searchParams.set('spn', '0.5,0.5');
  }
  const response = await fetcher(url.href, {
    headers: { Accept: 'text/html', 'Accept-Language': 'ru-RU,ru;q=0.9', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(10000), cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Yandex Maps HTTP ${response.status}`);
  const html = await response.text();
  const script = html.match(/<script\b[^>]*\bclass=["']state-view["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!script) throw new Error('Invalid Yandex Maps response');
  const state = JSON.parse(script[1]);
  if (!Array.isArray(state.stack)) throw new Error('Invalid Yandex Maps search state');
  const groups = state.stack.flatMap(layer => {
    const items = layer?.results?.items ?? layer?.response?.items;
    return Array.isArray(items) ? [items] : [];
  });
  if (!groups.length) throw new Error('Missing Yandex Maps search results');
  const seen = new Set();
  return groups.flat().flatMap(item => {
    const title = text(item?.title, 100);
    const point = { lat: item?.coordinates?.[1], lng: item?.coordinates?.[0] };
    const id = `${title}-${point.lng},${point.lat}`;
    if (!title || !validPoint(point) || seen.has(id)) return [];
    seen.add(id);
    return [entry(title, text(item.address), point, null)];
  }).slice(0, 8);
}

export async function searchPlaces(query, { fetcher = globalThis.fetch, placesApiKey, center } = {}) {
  if (!placesApiKey) return searchYandex(query, { fetcher, center });
  const url = new URL('https://catalog.api.2gis.com/3.0/items');
  url.searchParams.set('q', query);
  url.searchParams.set('key', placesApiKey);
  url.searchParams.set('page_size', '8');
  url.searchParams.set('fields', 'items.point,items.full_address_name');
  if (validPoint(center)) url.searchParams.set('location', `${center.lng},${center.lat}`);
  const data = await fetchJson(url.href, { fetcher });
  const seen = new Set();
  if (data?.meta?.code === 404) return [];
  if (data?.meta?.code !== 200 || !Array.isArray(data?.result?.items)) throw new Error('Invalid 2GIS response');
  return data.result.items.flatMap(item => {
    const id = String(item.id || ''), title = text(item.name, 100);
    const point = { lat: item.point?.lat, lng: item.point?.lon };
    if (!/^[1-9]\d{0,19}$/.test(id) || !title || !validPoint(point) || seen.has(id)) return [];
    seen.add(id);
    return [entry(title, text(item.full_address_name) || text(item.address_name), point, { source: 'dgis', id })];
  }).slice(0, 8);
}
