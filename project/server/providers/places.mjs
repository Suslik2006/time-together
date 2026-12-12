import { fetchJson } from './http.mjs';
import { referenceUrl, sourceLabels } from '../../shared/sources.mjs';

const text = (value, limit = 200) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const validPoint = point => Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point?.lng) && Math.abs(point.lng) <= 180;

function entry(title, address, point, reference) {
  return { id: `${reference.source}-${reference.id}`, category: 'places', title: title.slice(0, 100),
    subtitle: address || sourceLabels[reference.source], image: '', reference,
    location: { ...point, label: address.slice(0, 200) }, source: sourceLabels[reference.source], url: referenceUrl(reference) };
}

export async function searchPlaces(query, { fetcher = globalThis.fetch, placesApiKey, center } = {}) {
  const url = new URL(placesApiKey ? 'https://catalog.api.2gis.com/3.0/items' : 'https://photon.komoot.io/api/');
  url.searchParams.set('q', query);
  if (placesApiKey) {
    url.searchParams.set('key', placesApiKey);
    url.searchParams.set('page_size', '8');
    url.searchParams.set('fields', 'items.point,items.full_address_name');
    if (validPoint(center)) url.searchParams.set('location', `${center.lng},${center.lat}`);
  } else {
    url.searchParams.set('limit', '8');
    if (validPoint(center)) { url.searchParams.set('lat', center.lat); url.searchParams.set('lon', center.lng); }
  }
  const data = await fetchJson(url.href, { fetcher });
  const seen = new Set();
  if (placesApiKey) {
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
  if (!Array.isArray(data?.features)) throw new Error('Invalid Photon response');
  return data.features.flatMap(feature => {
    const properties = feature.properties || {}, type = { N: 'node', W: 'way', R: 'relation' }[properties.osm_type];
    const id = `${type}/${properties.osm_id}`, title = text(properties.name) || text(properties.street) || text(properties.city);
    const point = { lat: feature.geometry?.coordinates?.[1], lng: feature.geometry?.coordinates?.[0] };
    if (feature.geometry?.type !== 'Point' || !type || !/^[1-9]\d{0,14}$/.test(String(properties.osm_id)) || !title || !validPoint(point) || seen.has(id)) return [];
    seen.add(id);
    const street = [text(properties.street), text(properties.housenumber)].filter(Boolean).join(', ');
    const address = [...new Set([text(properties.city) || text(properties.town) || text(properties.village), street, text(properties.state), text(properties.country)].filter(Boolean))].join(', ');
    return [entry(title, address, point, { source: 'openstreetmap', id })];
  }).slice(0, 8);
}
