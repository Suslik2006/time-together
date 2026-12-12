import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { cover, locationButton, sourceLink } from '../ui/cards.mjs';
import { openDialog } from '../ui/dialogs.mjs';

export function showPlan(id) {
  const plan = s.plans.find(item => item.id === id);
  if (!plan) return;
  const dialog = $('#plan-modal');
  dialog.dataset.id = plan.id;
  dialog.innerHTML = action('close-plan', 'Закрыть карточку', 'icon-button modal-close', icon('x', 20)) + `
    <div class="plan-detail-cover">${cover(plan)}</div>
    <span class="plan-detail-category">${icon(plan.category, 16)}${categories[plan.category].singular}</span>
    <h2 id="plan-detail-title">${esc(plan.title)}</h2>
    ${plan.author ? `<p class="plan-detail-author">${esc(plan.author)}</p>` : ''}
    <h3 class="plan-detail-note-label">Заметка</h3>
    <p id="plan-detail-note" class="plan-detail-note">${esc(plan.note || 'Заметки пока нет.')}</p>
    <div class="plan-detail-links">${locationButton(plan)}${sourceLink(plan)}</div>
    <div class="plan-detail-footer"><span id="plan-detail-status" class="card-status"></span>
      <button type="button" id="plan-detail-complete" class="button secondary" data-action="complete" data-id="${esc(plan.id)}"></button>
    </div>`;
  syncPlanDetails();
  if (!dialog.open) openDialog('#plan-modal');
}

export function syncPlanDetails() {
  const dialog = $('#plan-modal');
  const plan = s.plans.find(item => item.id === dialog.dataset.id);
  if (!plan) return;
  const busy = s.pending.has(plan.id), button = $('#plan-detail-complete');
  const status = $('#plan-detail-status');
  status.classList.toggle('completed', plan.done);
  status.innerHTML = icon('heart', 15, plan.done ? 'heart-filled' : '') + esc(plan.done ? categories[plan.category].done : categories[plan.category].action);
  button.disabled = busy;
  button.setAttribute('aria-pressed', String(plan.done));
  button.innerHTML = icon(busy ? 'loader' : 'heart', 18, busy ? 'spinning' : plan.done ? 'heart-filled' : '') + (busy ? 'Сохраняем…' : plan.done ? 'Вернуть в планы' : 'Мы это сделали!');
}
