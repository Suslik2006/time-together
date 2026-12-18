import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { cover, locationButton, sourceLink } from '../ui/cards.mjs';
import { openDialog, notify } from '../ui/dialogs.mjs';
import { request } from '../services/plans.mjs';
import { render } from './collection.mjs';
import { normalizePlanUpdate } from '../../shared/plan-updates.mjs';

export function initializePlanDetails() {
  $('#plan-modal').addEventListener('submit', savePlan);
}

export function showPlan(id) {
  const plan = s.plans.find(item => item.id === id);
  if (!plan) return;
  const dialog = $('#plan-modal');
  dialog.dataset.id = plan.id;
  dialog.setAttribute('aria-describedby', 'plan-detail-note');
  dialog.innerHTML = action('close-plan', 'Закрыть карточку', 'icon-button modal-close', icon('x', 20)) + `
    <div class="plan-detail-cover">${cover(plan)}</div>
    <span class="plan-detail-category">${icon(plan.category, 16)}${categories[plan.category].singular}</span>
    <h2 id="plan-detail-title">${esc(plan.title)}</h2>
    <div id="plan-detail-view">
      ${plan.author ? `<p class="plan-detail-author">${esc(plan.author)}</p>` : ''}
      <h3 class="plan-detail-note-label">Заметка</h3>
      <p id="plan-detail-note" class="plan-detail-note">${esc(plan.note || 'Заметки пока нет.')}</p>
      <div class="plan-detail-links">${locationButton(plan)}${sourceLink(plan)}</div>
    </div>
    <form id="edit-plan-form" hidden><fieldset>
      <label class="field-label" for="edit-plan-title">Название <span>*</span></label>
      <input id="edit-plan-title" class="form-input" name="title" maxlength="100" required>
      <label class="field-label" for="edit-plan-note">Заметка <span class="optional">необязательно</span></label>
      <textarea id="edit-plan-note" class="form-input" name="note" maxlength="500" rows="6"></textarea>
      <p id="edit-plan-error" class="form-error" role="alert" hidden></p>
      <div class="modal-actions">
        <button type="button" class="button secondary" data-action="cancel-edit-plan">Отмена</button>
        <button type="submit" id="save-plan-edit" class="button primary">${icon('check',18)}Сохранить</button>
      </div>
    </fieldset></form>
    <div class="plan-detail-footer"><span id="plan-detail-status" class="card-status"></span>
      <div class="plan-detail-actions">
        <button type="button" id="plan-detail-edit" class="button secondary" data-action="edit-plan">${icon('edit',18)}Редактировать</button>
        <button type="button" id="plan-detail-complete" class="button secondary" data-action="complete" data-id="${esc(plan.id)}"></button>
      </div>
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
  status.innerHTML = icon(plan.done ? 'check' : 'circle', 15) + esc(plan.done ? categories[plan.category].done : categories[plan.category].action);
  button.disabled = busy;
  $('#plan-detail-edit').disabled = busy;
  button.setAttribute('aria-pressed', String(plan.done));
  button.innerHTML = icon(busy ? 'loader' : plan.done ? 'check' : 'plus', 18, busy ? 'spinning' : '') + (busy ? 'Сохраняем…' : plan.done ? 'Вернуть в планы' : 'Мы это сделали!');
}

export function editPlan(editing = true) {
  const dialog = $('#plan-modal');
  const plan = s.plans.find(item => item.id === dialog.dataset.id);
  if (!plan || s.pending.has(plan.id)) return;
  if (editing) {
    $('#edit-plan-title').value = plan.title;
    $('#edit-plan-note').value = plan.note || '';
    $('#edit-plan-error').hidden = true;
  }
  $('#edit-plan-form').hidden = !editing;
  $('#plan-detail-view').hidden = editing;
  $('.plan-detail-footer').hidden = editing;
  dialog.setAttribute('aria-describedby', editing ? 'edit-plan-title' : 'plan-detail-note');
  $(editing ? '#edit-plan-title' : '#plan-detail-edit').focus();
}

async function savePlan(event) {
  event.preventDefault();
  if (s.writes) return;
  const id = $('#plan-modal').dataset.id;
  const error = $('#edit-plan-error');
  let changes;
  try {
    changes = normalizePlanUpdate({ id, title: $('#edit-plan-title').value, note: $('#edit-plan-note').value });
  } catch (issue) {
    error.textContent = issue.message;error.hidden = false;return;
  }
  s.pending.add(id);s.writes++;s.generation++;
  error.hidden = true;
  $('#edit-plan-form fieldset').disabled = true;
  $('#save-plan-edit').innerHTML = icon('loader',18,'spinning') + 'Сохраняем…';
  render();syncPlanDetails();
  let saved = false;
  try {
    await request('PATCH', { id, ...changes });
    s.plans = s.plans.map(plan => plan.id === id ? { ...plan, ...changes, updatedAt: Date.now() } : plan);
    saved = true;
    notify('Изменения сохранены.');
  } catch (issue) {
    error.textContent = issue.message;error.hidden = false;
  } finally {
    s.pending.delete(id);s.writes--;s.generation++;
    $('#edit-plan-form fieldset').disabled = false;
    $('#save-plan-edit').innerHTML = icon('check',18) + 'Сохранить';
    if (saved) {
      showPlan(id);
      $('#plan-detail-edit').focus();
    }
    render();syncPlanDetails();
  }
}
