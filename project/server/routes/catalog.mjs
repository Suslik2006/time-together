import { catalogSources } from '../../shared/sources.mjs';
import { searchSteam } from '../providers/steam.mjs';
import { searchKinopoisk } from '../providers/kinopoisk.mjs';
import { searchBooks } from '../providers/books.mjs';
import { searchPlaces } from '../providers/places.mjs';

const providers = { games: searchSteam, movies: searchKinopoisk, books: searchBooks, places: searchPlaces };
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function handleCatalog(request, { fetcher = globalThis.fetch, placesApiKey } = {}) {
  if (request.method !== 'GET') return json({ error: 'Метод не поддерживается.' }, 405);
  const params = new URL(request.url).searchParams;
  const category = params.get('category'), query = (params.get('q') || '').trim();
  if (!Object.hasOwn(providers, category) || query.length > 100) return json({ error: 'Проверьте категорию и поисковый запрос.' }, 400);
  if (query.length < 2) return json({ results: [] });
  const source = category === 'places' ? placesApiKey ? '2ГИС' : 'OpenStreetMap' : catalogSources[category];
  let center;
  if (category === 'places' && (params.has('lat') || params.has('lng'))) {
    const lat = Number(params.get('lat')), lng = Number(params.get('lng'));
    if (!params.get('lat')?.trim() || !params.get('lng')?.trim() || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) return json({ error: 'Проверьте координаты области поиска.' }, 400);
    center = { lat, lng };
  }
  try {
    return json({ results: await providers[category](query, { fetcher, placesApiKey, center }), source });
  } catch (error) {
    console.error('Catalog provider failed:', category, error.message);
    return json({ error: `${source} сейчас не отвечает. Повторите поиск или откройте сайт источника по ссылке ниже.` }, 502);
  }
}
