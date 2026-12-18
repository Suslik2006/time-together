import { categories } from '../../shared/categories.mjs';
import { normalizeReference, normalizeBookAuthor } from '../../shared/sources.mjs';
import { normalizePlanUpdate } from '../../shared/plan-updates.mjs';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const select = 'SELECT id,title,category,note,image,author,done,latitude,longitude,location_label AS locationLabel,source_provider AS sourceProvider,source_id AS sourceId,created_at AS createdAt,updated_at AS updatedAt FROM plans ORDER BY created_at DESC';

export async function handleApi(request, database, { allowedOrigins = [] } = {}) {
  if (!database) return json({ error: 'База данных пока недоступна.' }, 503);
  const method = request.method;
  if (!['GET','POST','PATCH','DELETE'].includes(method)) return json({ error: 'Метод не поддерживается.' }, 405);
  if (method !== 'GET') {
    const origin = request.headers.get('origin');
    const allowed = origin && allowedOrigins.includes(origin);
    if (origin && origin !== new URL(request.url).origin && !allowed) return json({ error: 'Недопустимый источник запроса.' }, 403);
    if (request.headers.get('sec-fetch-site') === 'cross-site' && !allowed) return json({ error: 'Недопустимый источник запроса.' }, 403);
  }
  try {
    if (method === 'GET') {
      const { results } = await database.prepare(select).all();
      return json({ plans: results.map(({ latitude, longitude, locationLabel, sourceProvider, sourceId, ...p }) => ({ ...p, done: Boolean(p.done), reference: sourceProvider && sourceId ? { source: sourceProvider, id: sourceId } : null, location: latitude === null || longitude === null ? null : { lat: latitude, lng: longitude, label: locationLabel } })) });
    }
    if (method === 'DELETE') {
      const id = new URL(request.url).searchParams.get('id');
      if (!id || id.length > 100) return json({ error: 'Не указан план.' }, 400);
      await database.prepare('DELETE FROM plans WHERE id=?').bind(id).run();
      return json({ ok: true });
    }
    const raw = await request.text();
    if (raw.length > 20000) return json({ error: 'Слишком большой запрос.' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: 'Некорректный запрос.' }, 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Некорректный запрос.' }, 400);
    if (method === 'PATCH') {
      let changes;
      try { changes = normalizePlanUpdate(body); }
      catch (error) { return json({ error: error.message }, 400); }
      const entries = Object.entries(changes);
      const assignments = entries.map(([key]) => `${key}=?`).join(',');
      const values = entries.map(([key, value]) => key === 'done' ? Number(value) : value);
      const result = await database.prepare(`UPDATE plans SET ${assignments},updated_at=? WHERE id=?`).bind(...values,Date.now(),body.id).run();
      return result.meta.changes ? json({ ok: true }) : json({ error: 'Этот план уже удалён.' }, 404);
    }
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const category = body.category;
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    const image = typeof body.image === 'string' ? body.image.trim() : '';
    if (!title || title.length > 100 || !Object.hasOwn(categories,category) || note.length > 500 || image.length > 2000) return json({ error: 'Проверьте название, категорию и описание.' }, 400);
    if (image && !/^https?:\/\//i.test(image)) return json({ error: 'Ссылка должна начинаться с https:// или http://' }, 400);
    let reference, author;
    try { reference = normalizeReference(body.reference, category); author = normalizeBookAuthor(body.author, category); }
    catch (error) { return json({ error: error.message }, 400); }
    let location = null;
    if (body.location !== undefined && body.location !== null) {
      const point = body.location;
      if (category !== 'places' || typeof point !== 'object' || Array.isArray(point) ||
          !Number.isFinite(point.lat) || point.lat < -90 || point.lat > 90 ||
          !Number.isFinite(point.lng) || point.lng < -180 || point.lng > 180 ||
          (point.label !== undefined && (typeof point.label !== 'string' || point.label.length > 200))) {
        return json({ error: 'Проверьте координаты и название места.' }, 400);
      }
      location = { lat: point.lat, lng: point.lng, label: (point.label || '').trim() };
    }
    const now = Date.now();
    const plan = { id: crypto.randomUUID(),title,category,note,image,author,reference,location,done: false,createdAt: now,updatedAt: now };
    await database.prepare('INSERT INTO plans (id,title,category,note,image,author,done,latitude,longitude,location_label,source_provider,source_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(plan.id,title,category,note,image,author,0,location?.lat ?? null,location?.lng ?? null,location?.label || '',reference?.source || '',reference?.id || '',now,now).run();
    return json({ plan }, 201);
  } catch (error) {
    console.error('Plan request failed:', error.message);
    return json({ error: 'Не удалось сохранить изменение. Попробуйте ещё раз.' }, 503);
  }
}
