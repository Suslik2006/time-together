export const catalogSources = { games: 'Steam', movies: 'Кинопоиск', books: 'Литрес', places: 'каталоге мест' };
export const sourceLabels = { steam: 'Steam', kinopoisk: 'Кинопоиск', litres: 'Литрес', openlibrary: 'Open Library', applebooks: 'Apple Books', dgis: '2ГИС' };
// Keep accepting legacy place references so existing saved plans remain readable.
const categorySources = { games: ['steam'], movies: ['kinopoisk'], books: ['litres', 'openlibrary', 'applebooks'], places: ['dgis', 'openstreetmap'] };

function validId(source, id) {
  if (source === 'openlibrary') return /^OL\d{1,12}[WM]$/.test(id);
  if (source === 'openstreetmap') return /^(node|way|relation)\/[1-9]\d{0,14}$/.test(id);
  if (source === 'dgis') return /^[1-9]\d{0,19}$/.test(id);
  return ['steam', 'kinopoisk', 'litres', 'applebooks'].includes(source) && /^[1-9]\d{0,11}$/.test(id);
}

export function normalizeBookAuthor(value, category) {
  if (value === undefined || value === null || value === '') return '';
  if (category !== 'books' || typeof value !== 'string' || value.length > 300) throw new Error('Проверьте автора книги: не более 300 символов.');
  return value.trim();
}

export function normalizeReference(value, category) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value) || !categorySources[category]?.includes(value.source)) throw new Error('Проверьте ссылку на источник.');
  const id = String(value.id || '');
  if (!validId(value.source, id)) throw new Error('Проверьте идентификатор в источнике.');
  return { source: value.source, id };
}

export function referenceUrl(reference) {
  if (!reference) return '';
  const { source, id } = reference;
  if (source === 'steam' && /^[1-9]\d{0,11}$/.test(id)) return `https://store.steampowered.com/app/${id}/`;
  if (source === 'kinopoisk' && /^[1-9]\d{0,11}$/.test(id)) return `https://www.kinopoisk.ru/film/${id}/`;
  if (source === 'litres' && validId(source, id)) return `https://www.litres.ru/${id}/`;
  if (source === 'openlibrary' && /^OL\d{1,12}[WM]$/.test(id)) return `https://openlibrary.org/${id.endsWith('W') ? 'works' : 'books'}/${id}`;
  if (source === 'applebooks' && validId(source, id)) return `https://books.apple.com/us/book/id${id}`;
  if (source === 'dgis' && validId(source, id)) return `https://2gis.ru/geo/${id}`;
  return '';
}

export function externalSearchLinks(category, query = '') {
  const term = encodeURIComponent(query.trim());
  if (category === 'games') return [
    { label: 'Steam', url: `https://store.steampowered.com/search/?term=${term}` },
    { label: 'GOG', url: `https://www.gog.com/en/games?query=${term}` },
  ];
  if (category === 'movies') return [{ label: 'Кинопоиск', url: `https://www.kinopoisk.ru/index.php?kp_query=${term}` }];
  if (category === 'books') return [
    { label: 'Литрес', url: `https://www.litres.ru/search/?q=${term}` },
    { label: 'Читай-город', url: `https://www.chitai-gorod.ru/search?phrase=${term}` },
  ];
  return [
    { label: 'Яндекс Карты', url: `https://yandex.ru/maps/?text=${term}` },
    { label: '2ГИС', url: `https://2gis.ru/search/${term}` },
  ];
}

export function planSourceLink(plan) {
  if (plan.category === 'places') {
    const url = plan.reference?.source === 'dgis' ? referenceUrl(plan.reference) : '';
    if (url) return { label: '2ГИС', url };
    if (plan.location) return { label: 'Яндекс Карты', url: yandexMapUrl(plan.location) };
    return externalSearchLinks('places', plan.title)[0];
  }
  let reference = plan.reference;
  if (!reference && plan.category === 'games') {
    const id = plan.image?.match(/\/steam\/apps\/(\d+)\//)?.[1];
    if (id) reference = { source: 'steam', id };
  }
  if (!reference && plan.category === 'movies') {
    const id = plan.image?.match(/iphone\d+_(\d+)\.jpg/)?.[1];
    if (id) reference = { source: 'kinopoisk', id };
  }
  const url = referenceUrl(reference);
  if (url) return { label: sourceLabels[reference.source], url };
  return externalSearchLinks(plan.category, plan.title)[0];
}

export function yandexMapUrl(point, { embed = false, mark = true } = {}) {
  const position = `${point.lng},${point.lat}`;
  const url = new URL(embed ? 'https://yandex.ru/map-widget/v1/' : 'https://yandex.ru/maps/');
  url.searchParams.set('ll', position);
  url.searchParams.set('z', mark ? '16' : '11');
  url.searchParams.set('l', 'map');
  if (mark) url.searchParams.set('pt', `${position},pm2rdm`);
  if (embed) url.searchParams.set('lang', 'ru_RU');
  return url.href;
}
