import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { card } from '../ui/cards.mjs';
import { plansClient } from '../services/plans.mjs';
const keys=Object.keys(categories);
export function saveStatus(){ $('#save-status').innerHTML = icon('cloud',17) + `<span>${s.loading ? 'Загружаем планы' : s.error ? 'Нет соединения' : plansClient.mode === 'browser' ? 'Сохранено в браузере' : 'Сохранено на сервере'}</span>`; }
export function matches(p){ return (s.category === 'all' || p.category === s.category) && `${p.title} ${p.author || ''} ${p.note} ${p.location?.label || ''}`.toLocaleLowerCase('ru').includes(s.query.trim().toLocaleLowerCase('ru')); }
export function filtered(){ return s.plans.filter(p => matches(p) && (s.status === 'done' ? p.done : !p.done)).sort((a,b) => s.sort === 'title' ? a.title.localeCompare(b.title,'ru') : s.sort === 'oldest' ? a.createdAt-b.createdAt : b.createdAt-a.createdAt); }
export function pool(){ return s.plans.filter(p=>!p.done&&matches(p)); }
export function render(){
  const done=s.plans.filter(p=>p.done).length;
  const sectionPlans=s.plans.filter(p=>s.status==='done'?p.done:!p.done);
  $('#main-nav').innerHTML=`<button data-action="home" class="${s.status!=='done'&&s.category==='all'?'active':''}">${icon('grid',19)}<span>Все планы</span><span class="nav-count">${s.plans.length-done}</span></button><button data-action="memories" class="${s.status==='done'?'active':''}">${icon('checks',19)}<span>Уже вместе</span><span class="nav-count">${done}</span></button>`;
  $('#category-nav').innerHTML=keys.map(k=>`<button data-action="category" data-category="${k}" class="${s.category===k?'active':''}" aria-pressed="${s.category===k}"><span class="nav-category-icon ${k}">${icon(k)}</span><span>${categories[k].label}</span><span class="nav-count">${sectionPlans.filter(p=>p.category===k).length}</span></button>`).join('');
  $('#category-tabs').innerHTML=['all',...keys].map(k=>`<button data-action="category" data-category="${k}" class="${s.category===k?'selected':''}" aria-pressed="${s.category===k}">${icon(k==='all'?'grid':k,17)}${k==='all'?'Всё':categories[k].label}<span>${k==='all'?sectionPlans.length:sectionPlans.filter(p=>p.category===k).length}</span></button>`).join('');
  $('#status-tabs').innerHTML=[['planned','В планах'],['done','Выполнено']].map(([key,label])=>`<button data-action="status" data-status="${key}" class="${s.status===key?'selected':''}" aria-pressed="${s.status===key}">${label}</button>`).join('');
  $('#total').textContent=sectionPlans.length;$('#done-total').textContent=done;$('#progress-label').textContent=`из ${s.plans.length} вместе`;
  const percent=s.plans.length?Math.round(done/s.plans.length*100):0;$('.progress-track>span').style.width=`${percent}%`;$('.progress-track').setAttribute('aria-valuenow',percent);
  $('#collection-title').textContent=s.status==='done'?'Наши воспоминания':'Наша коллекция';$('#collection-subtitle').textContent=s.status==='done'?'То, что уже стало частью нашей истории':'Каждый план — маленькое приключение';
  $('[data-action=random]').disabled=!pool().length||s.loading;$('#results').setAttribute('aria-busy',s.loading);saveStatus();
  const items=filtered();
  if(s.error) $('#results').innerHTML=`<div class="empty-state error-state">${icon('cloud',36)}<h3>Планы немного задерживаются</h3><p>${esc(s.error)}</p><button class="button primary" data-action="retry">Попробовать ещё раз</button></div>`;
  else if(s.loading) $('#results').innerHTML=`<div class="plans-grid">${[1,2,3,4].map(()=>'<div class="skeleton-card"><div></div><span></span><span></span></div>').join('')}</div>`;
  else if(items.length) $('#results').innerHTML=`<div class="plans-grid ${s.view==='list'?'list-view':''}">${items.map(card).join('')}</div>`;
  else $('#results').innerHTML=`<div class="empty-state"><span class="empty-icon">${icon(s.query?'search':s.status==='done'?'check':'sprout',33)}</span><h3>${s.query?'Пока ничего не нашлось':s.status==='done'?'Воспоминания ещё впереди':'Здесь начинается что-то хорошее'}</h3><p>${s.query?'Попробуйте другое название или измените фильтры.':s.status==='done'?'Отметьте первый выполненный план — он появится здесь.':'Добавьте игру, фильм, книгу или место для вас двоих.'}</p><button class="button ${s.query||s.category!=='all'?'secondary':'primary'}" data-action="${s.query||s.category!=='all'?'reset':'add'}">${s.query||s.category!=='all'?'Сбросить фильтры':icon('plus')+'Добавить план'}</button></div>`;
  $('#result-count').textContent=items.length===sectionPlans.length?`В коллекции: ${sectionPlans.length}`:`Показано ${items.length} из ${sectionPlans.length}`;
  $('.collection-footer').hidden=s.loading||!!s.error;$('.clear-search').hidden=!s.query;
  document.querySelectorAll('.view-toggle button').forEach(b=>{b.classList.toggle('selected',b.dataset.action===s.view);b.setAttribute('aria-pressed',String(b.dataset.action===s.view));});
}

