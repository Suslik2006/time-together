import { fetchJson } from './http.mjs';
import { referenceUrl } from '../../shared/sources.mjs';

export async function searchKinopoisk(query, { fetcher = globalThis.fetch } = {}) {
  const data = await fetchJson(`https://www.kinopoisk.ru/api/suggest/v2/?query=${encodeURIComponent(query)}`, {
    fetcher, headers: { 'X-Requested-With': 'XMLHttpRequest', Referer: 'https://www.kinopoisk.ru/', 'User-Agent': 'Mozilla/5.0' },
  });
  const top = data?.suggest?.top;
  if (!top) throw new Error('Invalid Kinopoisk response');
  const seen = new Set();
  return [top.topResult?.global, ...(top.movies || []).map(item => item.movie)].filter(item => {
    if (!item || !['Film', 'TvSeries'].includes(item.__typename) || !Number.isSafeInteger(item.id) || seen.has(item.id) || !(item.title?.russian || item.title?.original)) return false;
    seen.add(item.id); return true;
  }).slice(0, 8).map(item => {
    const reference = { source: 'kinopoisk', id: String(item.id) };
    const year = item.productionYear || item.releaseYears?.[0]?.start;
    return {
      id: `kp-${item.id}`, category: 'movies', title: item.title.russian || item.title.original, reference,
      image: `https://st.kp.yandex.net/images/film_iphone/iphone360_${item.id}.jpg`,
      subtitle: [year, item.__typename === 'TvSeries' ? 'Сериал' : 'Фильм', 'Кинопоиск'].filter(Boolean).join(' · '),
      source: 'Кинопоиск', url: referenceUrl(reference),
    };
  });
}
