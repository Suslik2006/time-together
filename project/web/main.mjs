import { categories } from '../shared/categories.mjs';
import { s } from './state.mjs';
import { $, esc, action } from './ui/dom.mjs';
import { icon } from './ui/icons.mjs';
import { mountShell } from './ui/shell.mjs';
import { render } from './features/collection.mjs';
import { updateTheme } from './features/theme.mjs';
import { initializeAddPlan, openAdd, changeFormCategory, closeAutocomplete } from './features/add-plan.mjs';
import { load, complete, remove, random, openDelete } from './features/plan-actions.mjs';
import { locate, setCoordinates, resetLocation, showPlace, cancelLocate } from './features/places.mjs';
import { menu, closeDialog } from './ui/dialogs.mjs';
import { plansClient } from './services/plans.mjs';
import { initializeAccess } from './features/access.mjs';
import { showPlan, editPlan, initializePlanDetails } from './features/plan-details.mjs';

mountShell();initializeAddPlan();initializeAccess();initializePlanDetails();
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(!b){const card=e.target.closest('[data-plan-id]');if(card&&!e.target.closest('a,button,input,textarea,select')&&!window.getSelection()?.toString())showPlan(card.dataset.planId);return;}
  if(b.disabled)return;const a=b.dataset.action;if(b.tagName==='A')e.preventDefault();
  if(a==='theme'||a==='set-theme'){s.theme=a==='set-theme'?b.dataset.theme:s.theme==='light'?'dark':'light';try{localStorage.setItem('ryadom-theme',s.theme);}catch{}updateTheme();}
  else if(a==='home'||a==='memories'){s.category='all';s.status=a==='home'?'planned':'done';s.query='';$('#search').value='';menu(false);render();}
  else if(a==='category'){s.category=b.dataset.category;menu(false);render();}
  else if(a==='status'){s.status=b.dataset.status;render();}
  else if(a==='grid'||a==='list'){s.view=a;render();}
  else if(a==='clear-search'){s.query='';$('#search').value='';render();$('#search').focus();}
  else if(a==='reset'){s.query='';s.category='all';s.status='planned';$('#search').value='';render();}
  else if(a==='open-menu'||a==='close-menu')menu(a==='open-menu');
  else if(a==='add')openAdd();
  else if(a==='form-category'){changeFormCategory(b.dataset.category);}
  else if(a==='locate')locate();
  else if(a==='set-coordinates')setCoordinates();
  else if(a==='clear-location')resetLocation();
  else if(a==='show-place')showPlace(b.dataset.id);
  else if(a==='show-plan')showPlan(b.dataset.id);
  else if(a==='edit-plan')editPlan();
  else if(a==='cancel-edit-plan')editPlan(false);
  else if(a==='close-plan'&&!s.writes)closeDialog('#plan-modal');
  else if(a==='close-place')closeDialog('#place-modal');
  else if(a==='close-add'&&!s.writes)closeDialog('#add-modal');
  else if(a==='delete')openDelete(b.dataset.id);
  else if(a==='close-delete'&&!s.writes)closeDialog('#delete-modal');
  else if(a==='confirm-delete')remove();
  else if(a==='complete')complete(b.dataset.id);
  else if(a==='random')random();
  else if(a==='close-random'&&!s.writes)closeDialog('#random-modal');
  else if(a==='close-toast')$('.toast').hidden=true;
  else if(a==='retry')load(true);
});
$('#search').addEventListener('input',e=>{s.query=e.target.value;render();});
$('#sort').addEventListener('change',e=>{s.sort=e.target.value;render();});
document.querySelectorAll('dialog').forEach(d=>{
  d.addEventListener('cancel',e=>{if(s.writes)e.preventDefault();});
  d.addEventListener('close',()=>{document.body.style.overflow=document.querySelector('dialog[open]')?'hidden':'';if(d.id==='add-modal'){cancelLocate();closeAutocomplete();}});
  d.addEventListener('click',e=>{if(e.target!==d||s.writes)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});
});
document.addEventListener('error',e=>{const el=e.target;if(el instanceof HTMLImageElement&&el.dataset.fallback){const k=el.dataset.fallback;delete el.dataset.fallback;el.src=categories[k].image;}},true);
document.addEventListener('load',e=>{const el=e.target;if(el instanceof HTMLImageElement&&el.parentElement?.classList.contains('cover'))el.parentElement.classList.add('is-loaded');},true);
updateTheme();load(true);
setInterval(()=>{if(plansClient.mode==='server'&&!document.hidden&&!document.querySelector('dialog[open]'))load();},5000);
window.addEventListener('focus',()=>{if(!document.querySelector('dialog[open]'))load();});
window.addEventListener('storage',e=>{if(plansClient.mode==='browser'&&e.key==='ryadom-plans-v1')load();});
