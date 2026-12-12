import { fetchJson } from './http.mjs';
import { referenceUrl } from '../../shared/sources.mjs';

async function searchCatalog(query, { fetcher, signal }) {
  const params = new URLSearchParams({ q: query, limit: '30', show_unavailable: 'true' });
  params.append('types', 'text_book');
  params.append('types', 'paper_book');
  const data = await fetchJson(`https://api.litres.ru/foundation/api/search?${params}`, { fetcher, signal, timeout: 5000 });
  if (data?.error || !Array.isArray(data?.payload?.data)) throw new Error('Invalid Litres catalog response');
  const seen = new Set();
  return data.payload.data.flatMap(entry => {
    const item = entry.instance, id = String(item?.id || '');
    if (!['text_book', 'paper_book'].includes(entry.type) || !/^[1-9]\d{0,11}$/.test(id) || typeof item?.title !== 'string' || !item.title.trim()) return [];
    const title = item.title.trim();
    const author = [...new Set((Array.isArray(item.persons) ? item.persons : []).filter(person => person.role === 'author' && typeof person.full_name === 'string').map(person => person.full_name.trim()).filter(Boolean))].join(', ').slice(0, 300);
    const identity = words(`${title} ${author}`).join(' ');
    if (seen.has(identity)) return [];
    seen.add(identity);
    let image = '';
    if (typeof item.cover_url === 'string' && item.cover_url.trim()) {
      try {
        const cover = new URL(item.cover_url, 'https://cdn.litres.ru');
        if (['http:', 'https:'].includes(cover.protocol) && (cover.hostname === 'litres.ru' || cover.hostname.endsWith('.litres.ru'))) { cover.protocol = 'https:'; image = cover.href; }
      } catch {}
    }
    const reference = { source: 'litres', id };
    return [{ id: `litres-${id}`, category: 'books', title, author, reference, image,
      subtitle: [author || 'Автор не указан', typeof item.date_written_at === 'string' ? item.date_written_at.match(/^\d{4}/)?.[0] : ''].filter(Boolean).join(' · '),
      source: 'Литрес', url: referenceUrl(reference) }];
  });
}

const words = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').match(/[\p{L}\p{N}]+/gu) || [];

function closeWord(query, candidate) {
  if (candidate.startsWith(query)) return true;
  if (query.length < 3 || candidate.length < 3 || Math.abs(query.length - candidate.length) > 1) return false;
  let first = 0, second = 0, edits = 0;
  while (first < query.length && second < candidate.length) {
    if (query[first] === candidate[second]) { first++; second++; continue; }
    if (++edits > 1) return false;
    if (query.length === candidate.length) {
      if (query[first] === candidate[second + 1] && query[first + 1] === candidate[second]) { first += 2; second += 2; }
      else { first++; second++; }
    } else if (query.length > candidate.length) first++;
    else second++;
  }
  return edits + query.length - first + candidate.length - second <= 1;
}

function matchesBook(book, query) {
  const candidates = words(`${book.title} ${book.author}`);
  return words(query).every(term => candidates.some(candidate => closeWord(term, candidate)));
}

export async function searchBooks(query, { fetcher = globalThis.fetch } = {}) {
  const text = query.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!text) return [];
  const isbn = /^(?:\d{9}[\dXx]|\d{13})$/.test(text.replace(/[-\s]/g, ''));
  const signal = AbortSignal.timeout(10500);
  const results = await searchCatalog(text, { fetcher, signal });
  const relevant = isbn ? results : results.filter(book => matchesBook(book, text));
  if (relevant.length || isbn) return relevant.slice(0, 8);
  const terms = words(text);
  if (terms.length < 2 || terms.at(-1).length < 3) return [];
  const retry = await searchCatalog(terms.slice(0, -1).join(' '), { fetcher, signal });
  return retry.filter(book => matchesBook(book, text)).slice(0, 8);
}
