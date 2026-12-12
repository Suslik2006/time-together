import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
export function updateTheme(){
  document.documentElement.dataset.theme=s.theme;
  document.querySelector('meta[name="theme-color"]').content=s.theme==='dark'?'#191923':'#fffaf5';
  $('.theme-switcher').innerHTML=[['light','sun','Белая'],['dark','moon','Чёрная']].map(([value,symbol,label])=>action('set-theme',`${label} тема`,s.theme===value?'selected':'',icon(symbol,16)+label,`data-theme="${value}" aria-pressed="${s.theme===value}"`)).join('');
  const toggle=$('.topbar-theme');toggle.innerHTML=icon(s.theme==='light'?'moon':'sun',19);toggle.setAttribute('aria-label',`Включить ${s.theme==='light'?'чёрную':'белую'} тему`);toggle.title=toggle.getAttribute('aria-label');
}
