import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleCatalog } from '../server/routes/catalog.mjs';
import { normalizeReference, referenceUrl, planSourceLink, externalSearchLinks, yandexMapUrl } from '../shared/sources.mjs';

const request = (category, query = 'it') => new Request(`https://ryadom.test/api/catalog?category=${category}&q=${encodeURIComponent(query)}`);

test('Steam Store supplies results when Steam Community fails', async () => {
  const calls = [];
  const response = await handleCatalog(request('games'), { fetcher: async url => {
    calls.push(url);
    return url.includes('steamcommunity.com') ? new Response('Unavailable', { status: 503 }) : Response.json({ items: [{ type: 'app', id: 1426210, name: 'It Takes Two' }] });
  } });
  const { results } = await response.json();
  assert.equal(response.status, 200); assert.equal(calls.length, 2);
  assert.equal(results[0].title, 'It Takes Two');
  assert.match(results[0].image, /steam\/apps\/1426210\/header.jpg$/);
  assert.equal(results[0].url, 'https://store.steampowered.com/app/1426210/');
  assert.deepEqual(results[0].reference, { source: 'steam', id: '1426210' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Kinopoisk returns film posters and excludes duplicate films and people', async () => {
  const film = { __typename: 'Film', id: 258687, title: { russian: 'Интерстеллар', original: 'Interstellar' }, productionYear: 2014 };
  const response = await handleCatalog(request('movies'), { fetcher: async (url, options) => {
    assert.ok(url.startsWith('https://www.kinopoisk.ru/api/suggest/v2/'));
    assert.equal(options.headers['X-Requested-With'], 'XMLHttpRequest');
    return Response.json({ suggest: { top: { topResult: { global: film }, movies: [{ movie: film }, { movie: { __typename: 'Person', id: 7 } }] } } });
  } });
  const { results } = await response.json();
  assert.equal(results.length, 1); assert.match(results[0].image, /st.kp.yandex.net.*258687.jpg/);
  assert.equal(results[0].url, 'https://www.kinopoisk.ru/film/258687/');
});

test('book search uses a retail catalog title and its matching cover', async () => {
  const response = await handleCatalog(request('books', 'мален'), { fetcher: async url => {
    const params = new URL(url).searchParams;
    assert.equal(new URL(url).hostname, 'api.litres.ru'); assert.equal(params.get('q'), 'мален');
    assert.equal(params.get('show_unavailable'), 'true');
    return Response.json({ payload: { data: [{ type: 'text_book', instance: { id: 9815607, title: 'Маленький принц', cover_url: '/pub/c/cover/9815607.jpg', persons: [{ role: 'author', full_name: 'Антуан де Сент-Экзюпери' }] } }] } });
  } });
  const { results } = await response.json();
  assert.equal(results[0].title, 'Маленький принц');
  assert.equal(results[0].image, 'https://cdn.litres.ru/pub/c/cover/9815607.jpg');
  assert.equal(results[0].url, 'https://www.litres.ru/9815607/');
});

test('books can be found by author and hyphenated ISBN without local catalog data', async () => {
  const authorResponse = await handleCatalog(request('books', 'Толстой'), { fetcher: async url => {
    assert.equal(new URL(url).searchParams.get('q'), 'Толстой');
    return Response.json({ payload: { data: [{ type: 'text_book', instance: { id: 12345, title: 'Война и мир', persons: [{ role: 'author', full_name: 'Лев Толстой' }] } }] } });
  } });
  assert.equal((await authorResponse.json()).results[0].author, 'Лев Толстой');
  const isbnResponse = await handleCatalog(request('books', '978-5-17-107550-7'), { fetcher: async url => {
    assert.equal(new URL(url).searchParams.get('q'), '978-5-17-107550-7');
    return Response.json({ payload: { data: [{ type: 'text_book', instance: { id: 130977, title: 'Бойцовский клуб', persons: [{ role: 'author', full_name: 'Чак Паланик' }] } }] } });
  } });
  assert.equal((await isbnResponse.json()).results[0].author, 'Чак Паланик');
});

test('catalog requests are never served from a local result cache or sample list', async () => {
  let version = 0;
  const fetcher = async url => {
    if (url.includes('steamcommunity.com')) return Response.json([{ appid: 1426210, name: `Remote result ${++version}` }]);
    return new Response('Unavailable', { status: 503 });
  };
  const first = await (await handleCatalog(request('games'), { fetcher })).json();
  const second = await (await handleCatalog(request('games'), { fetcher })).json();
  assert.notEqual(first.results[0].title, second.results[0].title);
  const failed = await handleCatalog(request('games'), { fetcher: async () => { throw new Error('Offline'); } });
  assert.equal(failed.status, 502); assert.match((await failed.json()).error, /Steam/);
  const empty = await handleCatalog(request('games'), { fetcher: async url => Response.json(url.includes('steamcommunity.com') ? [] : { items: [] }) });
  assert.deepEqual((await empty.json()).results, []);
});

test('catalog inputs and external reference URLs are validated', async () => {
  assert.equal((await handleCatalog(request('unknown'))).status, 400);
  assert.equal((await handleCatalog(request('games', 'x'.repeat(101)))).status, 400);
  assert.equal((await handleCatalog(new Request('https://ryadom.test/api/catalog', { method: 'POST' }))).status, 405);
  assert.deepEqual((await (await handleCatalog(request('games', 'i'))).json()).results, []);
  assert.throws(() => normalizeReference({ source: 'steam', id: 'javascript:alert(1)' }, 'games'));
  assert.throws(() => normalizeReference({ source: 'kinopoisk', id: '123' }, 'games'));
  assert.equal(referenceUrl({ source: 'openlibrary', id: 'OL10263W' }), 'https://openlibrary.org/works/OL10263W');
  assert.equal(planSourceLink({ category: 'games', title: 'Custom title', reference: { source: 'steam', id: '1426210' } }).url, 'https://store.steampowered.com/app/1426210/');
});

test('keyless places search returns Yandex names, addresses and coordinates', async () => {
  const items = [
    { title: 'Санкт-Петербург', address: 'Россия, Санкт-Петербург', coordinates: [30.314494, 59.938676] },
    { title: 'Санкт-Петербург', address: 'Дубликат', coordinates: [30.314494, 59.938676] },
    { title: 'Без координат' },
    { title: 'Неверная широта', coordinates: [30, 95] },
    { title: 'Нулевая точка', address: 'Океан', coordinates: [0, 0] },
  ];
  const response = await handleCatalog(request('places', 'санкт петербург'), { fetcher: async (url, options) => {
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'yandex.ru');
    assert.equal(parsed.searchParams.get('text'), 'санкт петербург');
    assert.equal(options.cache, 'no-store');
    return new Response(`<script type="application/json" class="state-view">${JSON.stringify({ stack: [{ results: { items } }, { response: { items } }] })}</script>`);
  } });
  assert.equal(response.status, 200);
  const { results, source } = await response.json();
  assert.equal(source, 'Яндекс Карты');
  assert.equal(results.length, 2);
  assert.equal(results[0].title, 'Санкт-Петербург');
  assert.deepEqual(results[0].location, { lat: 59.938676, lng: 30.314494, label: 'Россия, Санкт-Петербург' });
  assert.equal(results[0].reference, null);
  assert.equal(new URL(results[0].url).hostname, 'yandex.ru');
  assert.deepEqual(results[1].location, { lat: 0, lng: 0, label: 'Океан' });
  assert.deepEqual(externalSearchLinks('places', 'Парк').map(link => link.label), ['Яндекс Карты', '2ГИС']);
});

test('Yandex places search handles empty results and reports unavailable upstream data', async () => {
  const response = await handleCatalog(new Request('https://ryadom.test/api/catalog?category=places&q=парк&lat=56.01&lng=92.85'), { fetcher: async url => {
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('ll'), '92.85,56.01');
    return new Response(`<script class='state-view' type='application/json'>${JSON.stringify({ stack: [{ results: { items: [] } }] })}</script>`);
  } });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).results, []);
  for (const upstream of [new Response('Unavailable', { status: 503 }), new Response('<html>No search data</html>')]) {
    const failure = await handleCatalog(request('places', 'парк'), { fetcher: async () => upstream });
    assert.equal(failure.status, 502);
    assert.match((await failure.json()).error, /Яндекс Карты/);
  }
});

test('old place references stay readable and open on Yandex with the original coordinates', () => {
  const reference = { source: 'openstreetmap', id: 'way/12345' };
  assert.deepEqual(normalizeReference(reference, 'places'), reference);
  const link = planSourceLink({ category: 'places', title: 'Парк', reference, location: { lat: 56.01, lng: 92.85 } });
  assert.equal(link.label, 'Яндекс Карты');
  const url = new URL(link.url);
  assert.equal(url.hostname, 'yandex.ru');
  assert.equal(url.searchParams.get('pt'), '92.85,56.01,pm2rdm');
  const widget = new URL(yandexMapUrl({ lat: 0, lng: 0 }, { embed: true }));
  assert.equal(widget.pathname, '/map-widget/v1/');
  assert.equal(widget.searchParams.get('ll'), '0,0');
  assert.equal(widget.searchParams.get('pt'), '0,0,pm2rdm');
  assert.equal(planSourceLink({ category: 'places', title: 'Парк', reference }).label, 'Яндекс Карты');
});

test('2GIS search keeps its key server-side and uses map center as the search location', async () => {
  const response = await handleCatalog(new Request('https://ryadom.test/api/catalog?category=places&q=парк&lat=56.01&lng=92.85'), { placesApiKey: 'test-secret', fetcher: async url => {
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'catalog.api.2gis.com');
    assert.equal(parsed.searchParams.get('key'), 'test-secret');
    assert.equal(parsed.searchParams.get('location'), '92.85,56.01');
    assert.match(parsed.searchParams.get('fields'), /items.point/);
    return Response.json({ meta: { code: 200 }, result: { items: [
      { id: '70000001029535674', name: 'Парк', full_address_name: 'Красноярск, набережная', point: { lat: 56.01, lon: 92.85 } },
      { id: '70000001029535674', name: 'Парк', point: { lat: 56.01, lon: 92.85 } },
      { id: '123', name: 'Без координат' },
    ] } });
  } });
  const raw = await response.text(); assert.doesNotMatch(raw, /test-secret/);
  const { results } = JSON.parse(raw); assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://2gis.ru/geo/70000001029535674');
  assert.deepEqual(normalizeReference(results[0].reference, 'places'), { source: 'dgis', id: '70000001029535674' });
  assert.throws(() => normalizeReference({ source: 'dgis', id: '123' }, 'books'));
  for (const suffix of ['&lat=91&lng=0', '&lat=0', '&lat=&lng=0']) assert.equal((await handleCatalog(new Request('https://ryadom.test/api/catalog?category=places&q=парк' + suffix))).status, 400);
});
