import { $, esc, action } from './dom.mjs';
import { icon } from './icons.mjs';
let toastTimer;
export function notify(text, isError=false){const el=$('.toast');el.innerHTML=icon(isError?'x':'check')+`<span>${esc(text)}</span>`+action('close-toast','Закрыть уведомление','',icon('x',16));el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4500);}
export function openDialog(id){$(id).showModal();document.body.style.overflow='hidden';}
export function closeDialog(id){$(id).close();document.body.style.overflow=document.querySelector('dialog[open]')?'hidden':'';}
export function menu(open){$('.sidebar').classList.toggle('is-open',open);$('.sidebar-shade').hidden=!open;}
