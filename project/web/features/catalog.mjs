import { catalogSources, externalSearchLinks } from '../../shared/sources.mjs';
import { categories } from '../../shared/categories.mjs';
import { searchExternalCatalog } from '../services/catalog.mjs';
import { esc } from '../ui/dom.mjs';

export function installCatalogAutocomplete({ input, list, status, preview, imageInput, getCategory, links, getCenter = () => undefined, onSelect = () => {}, onClear = () => {} }) {
  let timer, controller, revision = 0, items = [], active = -1, selected = null;
  const fallbackImage = () => categories[getCategory()].image;
  function showLinks() { links.innerHTML = externalSearchLinks(getCategory(), input.value).map(link => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} ↗</a>`).join(''); }
  function close() { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
  function cancel() { clearTimeout(timer); timer = null; controller?.abort(); revision++; list.setAttribute('aria-busy', 'false'); }
  function draw() {
    list.innerHTML = items.map((item, index) => `<div id="catalog-option-${index}" class="catalog-option${item.category === 'books' ? ' book-option' : ''}" role="option" aria-selected="false" data-index="${index}"><img src="${esc(item.image || fallbackImage())}" alt="" referrerpolicy="no-referrer"><span><strong>${esc(item.title)}</strong><small>${esc(item.subtitle)}</small></span><span class="catalog-pick" aria-hidden="true">↗</span></div>`).join('');
    active = -1; input.removeAttribute('aria-activedescendant'); list.hidden = !items.length || document.activeElement !== input;
    input.setAttribute('aria-expanded', String(!list.hidden));
  }
  function move(index) {
    active = (index + items.length) % items.length;
    list.querySelectorAll('[role=option]').forEach((option, position) => option.setAttribute('aria-selected', String(position === active)));
    input.setAttribute('aria-activedescendant', `catalog-option-${active}`); list.children[active]?.scrollIntoView({ block: 'nearest' });
  }
  function clearSelection(notify = true) { const previous = selected; if (selected && imageInput.value === selected.image) imageInput.value = ''; selected = null; preview.hidden = true; preview.innerHTML = ''; if (previous && notify) onClear(previous); }
  function choose(index) {
    const item = items[index]; if (!item) return;
    cancel(); selected = item; input.value = item.title.slice(0, 100); imageInput.value = item.image || ''; onSelect(item);
    preview.innerHTML = `<img src="${esc(item.image || fallbackImage())}" alt="" referrerpolicy="no-referrer"><div><strong>${esc(item.title)}</strong><span>${esc(item.subtitle)}</span><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Открыть в ${esc(item.source)} ↗</a></div><button type="button" class="icon-button" aria-label="Убрать выбранный вариант" data-clear-catalog>×</button>`;
    preview.hidden = false; status.textContent = item.category === 'places' ? `Место выбрано из ${item.source}. Адрес и точка на карте заполнены.` : item.image ? `Обложка загружается из ${item.source}.` : 'У этого издания нет обложки. Можно добавить свою ссылку.';
    close(); showLinks(); input.focus();
  }
  async function search(query, generation) {
    const requestController = new AbortController(); controller = requestController; list.setAttribute('aria-busy', 'true');
    const timeout = setTimeout(() => requestController.abort(), 12000);
    try {
      const results = await searchExternalCatalog(getCategory(), query, { signal: requestController.signal, center: getCenter() });
      if (generation !== revision) return;
      items = results; draw(); status.textContent = items.length ? `Выберите вариант из ${items[0].source} или введите своё название.` : 'Ничего не найдено. Уточните название или город, либо откройте источник ниже.';
    } catch (error) {
      if (generation !== revision) return;
      items = []; close(); status.textContent = requestController.signal.aborted ? 'Источник отвечает слишком долго. Повторите поиск или откройте сайт ниже.' : error.message;
    } finally { clearTimeout(timeout); if (generation === revision) list.setAttribute('aria-busy', 'false'); }
  }
  function schedule() {
    cancel(); clearSelection(); items = []; close(); showLinks(); const query = input.value.trim();
    if (!catalogSources[getCategory()] || query.length < 2) { status.textContent = catalogSources[getCategory()] ? `Начните вводить название — найдём в ${catalogSources[getCategory()]}.` : ''; return; }
    status.textContent = `Ищем в ${catalogSources[getCategory()]}…`; const generation = revision;
    timer = setTimeout(() => { timer = null; search(query, generation); }, 320);
  }
  input.addEventListener('input', schedule);
  input.addEventListener('focus', () => { if (!selected && items.length) draw(); }); input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && (!list.hidden || timer || controller && list.getAttribute('aria-busy') === 'true')) { event.preventDefault(); event.stopPropagation(); cancel(); close(); }
    else if (['ArrowDown', 'ArrowUp'].includes(event.key) && items.length && !selected) {
      event.preventDefault(); list.hidden = false; input.setAttribute('aria-expanded', 'true'); move(active < 0 ? (event.key === 'ArrowDown' ? 0 : items.length - 1) : active + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter' && !list.hidden && active >= 0) { event.preventDefault(); choose(active); }
  });
  list.addEventListener('pointerdown', event => event.preventDefault());
  list.addEventListener('click', event => { const option = event.target.closest('[data-index]'); if (option) choose(Number(option.dataset.index)); });
  preview.addEventListener('click', event => { if (event.target.closest('[data-clear-catalog]')) { clearSelection(); input.value = ''; reset(); input.focus(); } });
  imageInput.addEventListener('input', () => { if (selected && imageInput.value !== selected.image) preview.hidden = true; });
  for (const element of [list, preview]) element.addEventListener('error', event => {
    if (event.target instanceof HTMLImageElement && !event.target.dataset.failed) { event.target.dataset.failed = 'true'; event.target.src = fallbackImage(); }
  }, true);
  function reset() { cancel(); clearSelection(); items = []; close(); showLinks(); status.textContent = getCategory() === 'places' ? 'Введите название места и город или адрес — выберите подходящий вариант из списка.' : getCategory() === 'books' ? 'Начните вводить название или автора — найдём книгу с обложкой в каталоге Литрес.' : catalogSources[getCategory()] ? `Начните вводить название — найдём в ${catalogSources[getCategory()]}.` : ''; }
  function changeCategory() { clearSelection(); input.value = ''; imageInput.value = ''; reset(); }
  return { reset, changeCategory, invalidate: () => { cancel(); clearSelection(false); items = []; close(); }, close: () => { cancel(); close(); }, get reference() { return selected?.reference || null; }, get author() { return getCategory() === 'books' ? selected?.author || '' : ''; } };
}
