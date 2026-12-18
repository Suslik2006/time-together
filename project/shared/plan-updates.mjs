export function normalizePlanUpdate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      typeof body.id !== 'string' || !body.id || body.id.length > 100) {
    throw new Error('Не указан план.');
  }
  const changes = {};
  if (Object.hasOwn(body, 'done')) {
    if (typeof body.done !== 'boolean') throw new Error('Некорректный статус плана.');
    changes.done = body.done;
  }
  if (Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 100) {
      throw new Error('Укажите название длиной до 100 символов.');
    }
    changes.title = body.title.trim();
  }
  if (Object.hasOwn(body, 'note')) {
    if (typeof body.note !== 'string' || body.note.trim().length > 500) {
      throw new Error('Заметка должна содержать не больше 500 символов.');
    }
    changes.note = body.note.trim();
  }
  if (!Object.keys(changes).length) throw new Error('Не указаны изменения плана.');
  return changes;
}
