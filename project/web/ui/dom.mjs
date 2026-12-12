import { icon } from './icons.mjs';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $ = selector => document.querySelector(selector);
export const action = (name, label, cls, content, extra = '') => `<button type="button" class="${cls}" data-action="${name}" aria-label="${esc(label)}" ${extra}>${content}</button>`;