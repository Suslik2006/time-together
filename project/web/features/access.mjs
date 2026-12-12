import { $ } from '../ui/dom.mjs';
import { openDialog, closeDialog } from '../ui/dialogs.mjs';
import { apiFetch, setAccessKey } from '../services/api.mjs';
import { load } from './plan-actions.mjs';

export function initializeAccess() {
  const dialog = $('#access-modal'), form = $('#access-form'), input = $('#access-key'), error = $('#access-error');
  window.addEventListener('ryadom-access-required', () => {
    if (!dialog.open) { error.hidden = true; openDialog('#access-modal'); input.focus(); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button'); button.disabled = true; error.hidden = true;
    setAccessKey(input.value);
    try {
      const response = await apiFetch('/api/session', { signal: AbortSignal.timeout(12000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось открыть пространство.');
      input.value = ''; closeDialog('#access-modal'); load(true);
    } catch (failure) { error.textContent = failure.message; error.hidden = false; }
    finally { button.disabled = false; }
  });
}
