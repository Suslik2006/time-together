import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { render, pool } from './collection.mjs';
import { cover, locationButton, sourceLink } from '../ui/cards.mjs';
import { request } from '../services/plans.mjs';
import { openDialog, closeDialog, notify } from '../ui/dialogs.mjs';
import { syncPlanDetails } from './plan-details.mjs';
export async function load(foreground=false){if(s.writes)return;const g=s.generation;if(foreground){s.loading=true;s.error='';render();}try{const data=await request();if(g===s.generation&&!s.writes){s.plans=data.plans;s.error='';}}catch(e){if(foreground)s.error=e.message||'Нет соединения с сервером.';}finally{if(foreground)s.loading=false;if(g===s.generation)render();}}
export async function complete(id) {
  const plan = s.plans.find(item => item.id === id);
  if (!plan || s.pending.has(id)) return;
  let saved = false;
  s.pending.add(id);s.writes++;s.generation++;render();syncPlanDetails();
  if ($('#random-modal').open) {
    const button = $('.random-complete');
    button.disabled = true;button.innerHTML = icon('loader',18,'spinning')+'Сохраняем…';
  }
  try {
    await request('PATCH', { id, done: !plan.done });
    s.plans = s.plans.map(item => item.id === id ? { ...item, done: !plan.done } : item);
    saved = true;
    if ($('#random-modal').open) closeDialog('#random-modal');
    notify(plan.done ? 'План снова в списке желаний' : 'Ещё одно общее воспоминание. Сохранено!');
  } catch (error) {
    notify(error.message, true);
    if ($('#random-modal').open) {
      $('.random-complete').disabled = false;
      $('.random-complete').innerHTML = icon('plus')+'Мы это сделали!';
    }
  } finally {
    s.pending.delete(id);s.writes--;s.generation++;render();syncPlanDetails();
    if (saved && !plan.done) {
      document.querySelectorAll('[data-action="complete"]').forEach(button => {
        if (button.dataset.id !== id) return;
        button.classList.add('completion-pop');
        setTimeout(() => button.classList.remove('completion-pop'), 650);
      });
    }
  }
}
let deletingId=null;
export async function remove(){if(!deletingId||s.writes)return;const id=deletingId;s.writes++;s.generation++;$('#delete-modal').querySelectorAll('button').forEach(b=>b.disabled=true);try{await request('DELETE',{id});s.plans=s.plans.filter(p=>p.id!==id);closeDialog('#delete-modal');deletingId=null;notify('План удалён. Для новых идей всегда есть место.');}catch(e){notify(e.message,true);}finally{s.writes--;s.generation++;$('#delete-modal').querySelectorAll('button').forEach(b=>b.disabled=false);render();}}

export function random(){const all=pool();const other=all.filter(p=>p.id!==s.randomId);const choices=other.length?other:all;if(!choices.length)return;const p=choices[Math.floor(Math.random()*choices.length)];s.randomId=p.id;$('#random-modal').innerHTML=action('close-random','Закрыть окно','icon-button modal-close',icon('x',20))+`<div class="random-cover">${cover(p)}</div><span class="random-eyebrow">${icon('dice',15)}КАЖЕТСЯ, ЭТО ЗНАК</span><h2 id="random-title">${esc(p.title)}</h2>${p.author?`<p class="random-author">${esc(p.author)}</p>`:""}<p class="modal-subtitle">${esc(p.note||'Почему бы не попробовать сегодня?')}</p>${locationButton(p)}${sourceLink(p)}<div class="random-category">${categories[p.category].singular} · Хороший повод побыть рядом</div><button class="button primary random-complete" data-action="complete" data-id="${esc(p.id)}">${icon('plus')}Мы это сделали!</button><button class="random-again" data-action="random" ${all.length<2?'disabled':''}>${icon('dice',17)}${all.length<2?'Это единственный план в подборке':'Попробовать ещё раз'}</button>`;if(!$('#random-modal').open)openDialog('#random-modal');}


export function openDelete(id) {
  const plan = s.plans.find(item => item.id === id);
  if (!plan) return;
  deletingId = plan.id;
  $('#delete-description').textContent = `«${plan.title}» исчезнет из коллекции. Его можно будет добавить заново.`;
  openDialog('#delete-modal');
}
