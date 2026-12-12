import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchBooks } from '../server/providers/books.mjs';
import { normalizeReference, referenceUrl } from '../shared/sources.mjs';
import { createPlansClient } from '../shared/storage.mjs';
import { handleApi } from '../server/routes/plans.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';

const fightClub = { type: 'text_book', instance: { id: 130977, title: 'Бойцовский клуб', cover_url: '/pub/c/cover/130977.jpg', date_written_at: '1996-01-01',
  is_free: false, availability: 0, persons: [{ role: 'author', full_name: 'Чак Паланик' }, { role: 'translator', full_name: 'Илья Кормильцев' }] } };
const response = items => Response.json({ status: 200, error: null, payload: { data: items } });

test('short prefixes search book metadata including paid and unavailable books with their real covers', async () => {
  const calls = [];
  const results = await searchBooks('бойц', { fetcher: async url => {
    const parsed = new URL(url); calls.push(parsed);
    assert.equal(parsed.hostname, 'api.litres.ru'); assert.equal(parsed.pathname, '/foundation/api/search');
    assert.equal(parsed.searchParams.get('q'), 'бойц');
    assert.equal(parsed.searchParams.get('show_unavailable'), 'true');
    assert.deepEqual(parsed.searchParams.getAll('types'), ['text_book', 'paper_book']);
    assert.equal(parsed.searchParams.has('is_free'), false);
    return response([fightClub]);
  } });
  assert.equal(calls.length, 1); assert.equal(results[0].title, 'Бойцовский клуб');
  assert.equal(results[0].image, 'https://cdn.litres.ru/pub/c/cover/130977.jpg');
  assert.equal(results[0].author, 'Чак Паланик'); assert.equal(results[0].source, 'Литрес');
  assert.deepEqual(normalizeReference(results[0].reference, 'books'), { source: 'litres', id: '130977' });
  assert.equal(Object.hasOwn(results[0], 'is_free'), false);
});

test('duplicate editions and non-book results do not crowd out different book titles', async () => {
  const results = await searchBooks('бойц', { fetcher: async () => response([
    fightClub,
    { ...fightClub, instance: { ...fightClub.instance, id: 42658266 } },
    { ...fightClub, type: 'audiobook', instance: { ...fightClub.instance, id: 999 } },
    { ...fightClub, type: 'paper_book', instance: { ...fightClub.instance, id: 51742952, title: 'Бойцовский клуб 3' } },
    { ...fightClub, instance: { ...fightClub.instance, id: 'invalid' } },
  ]) });
  assert.deepEqual(results.map(book => book.title), ['Бойцовский клуб', 'Бойцовский клуб 3']);
});

test('typos and incomplete words use catalog suggestions and a shorter retry if necessary', async () => {
  for (const query of ['бойцовский клую', 'бойцовский клу', 'бойцовский кулб']) {
    const queries = [];
    const results = await searchBooks(query, { fetcher: async url => {
      const q = new URL(url).searchParams.get('q'); queries.push(q);
      return response(q === query ? [] : [fightClub, { ...fightClub, instance: { ...fightClub.instance, id: 777, title: 'Бойцовский павлин' } }]);
    } });
    assert.deepEqual(queries, [query, 'бойцовский']);
    assert.equal(results.length, 1); assert.equal(results[0].title, 'Бойцовский клуб');
  }
});

test('catalog failures do not fall back to the removed library providers', async () => {
  let calls = 0;
  await assert.rejects(() => searchBooks('бойц', { fetcher: async url => {
    calls++; assert.equal(new URL(url).hostname, 'api.litres.ru');
    return new Response('Unavailable', { status: 503 });
  } }));
  assert.equal(calls, 1);
  await assert.rejects(() => searchBooks('бойц', { fetcher: async () => Response.json({ status: 200, error: null, payload: {} }) }));
});

test('catalog selections keep title, cover, author and source in server and browser storage', async () => {
  const body = { title: 'Бойцовский клуб', category: 'books', author: 'Чак Паланик', image: 'https://cdn.litres.ru/pub/c/cover/130977.jpg', reference: { source: 'litres', id: '130977' } };
  const database = openDatabase(':memory:');
  try {
    const result = await handleApi(new Request('https://ryadom.test/api/plans', { method: 'POST', body: JSON.stringify(body) }), database);
    assert.equal(result.status, 201);
    const saved = (await (await handleApi(new Request('https://ryadom.test/api/plans'), database)).json()).plans[0];
    assert.deepEqual(saved.reference, body.reference); assert.equal(saved.author, body.author); assert.equal(saved.image, body.image);
  } finally { database.close(); }
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  await createPlansClient({ forceLocal: true, storage }).request('POST', body);
  const saved = (await createPlansClient({ forceLocal: true, storage }).request()).plans[0];
  assert.deepEqual(saved.reference, body.reference); assert.equal(saved.author, body.author);
  assert.equal(referenceUrl(saved.reference), 'https://www.litres.ru/130977/');
  assert.throws(() => normalizeReference(body.reference, 'games'));
  assert.throws(() => normalizeReference({ source: 'litres', id: 'javascript:1' }, 'books'));
});
