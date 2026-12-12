import { fetchJson } from './http.mjs';
import { referenceUrl } from '../../shared/sources.mjs';

function steamEntry(id, title) {
  const reference = { source: 'steam', id: String(id) };
  return {
    id: `steam-${id}`, category: 'games', title, reference,
    image: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`,
    subtitle: 'Игра · Steam', source: 'Steam', url: referenceUrl(reference),
  };
}

export async function searchSteam(query, { fetcher = globalThis.fetch } = {}) {
  const term = encodeURIComponent(query);
  const controller = new AbortController();
  let emptyResponse = false;
  const read = async (url, parse) => {
    const data = await fetchJson(url, { fetcher, signal: controller.signal, timeout: 8000 });
    const results = parse(data);
    if (!results.length) { emptyResponse = true; throw new Error('No matches'); }
    return results;
  };
  try {
    // Both are public Steam endpoints. The first valid response wins.
    return await Promise.any([
      read(`https://steamcommunity.com/actions/SearchApps/${term}`, data => {
        if (!Array.isArray(data)) throw new Error('Invalid Steam Community response');
        return data.filter(item => /^[1-9]\d*$/.test(String(item.appid)) && typeof item.name === 'string').slice(0, 8).map(item => steamEntry(item.appid, item.name));
      }),
      read(`https://store.steampowered.com/api/storesearch/?term=${term}&l=russian&cc=US`, data => {
        if (!Array.isArray(data?.items)) throw new Error('Invalid Steam Store response');
        return data.items.filter(item => item.type === 'app' && /^[1-9]\d*$/.test(String(item.id)) && typeof item.name === 'string').slice(0, 8).map(item => steamEntry(item.id, item.name));
      }),
    ]);
  } catch (error) {
    if (emptyResponse) return [];
    throw error;
  } finally { controller.abort(); }
}
