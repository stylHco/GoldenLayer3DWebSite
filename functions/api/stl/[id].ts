import { type Env, json, isAdmin } from '../../_lib/auth';
import { type StlRequest, STL_STATUSES, recordKey, summary, validId } from '../../_lib/stl';

async function load(env: Env, id: unknown) {
  if (!validId(id)) return null;
  return env.PRICES.get<StlRequest>(recordKey(id), { type: 'json' });
}

// GET /api/stl/:id (admin) → the whole request
export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  const rec = await load(env, params.id);
  return rec ? json(rec) : json({ error: 'Not found' }, 404);
};

// PATCH /api/stl/:id (admin) { status?, price? }
export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  const rec = await load(env, params.id);
  if (!rec) return json({ error: 'Not found' }, 404);
  let body: { status?: string; price?: number | null };
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  if (body.status !== undefined) {
    if (!STL_STATUSES.includes(body.status as StlRequest['status'])) return json({ error: 'status' }, 400);
    rec.status = body.status as StlRequest['status'];
  }
  if (body.price !== undefined) {
    if (body.price === null) delete rec.price;
    else if (typeof body.price === 'number' && isFinite(body.price) && body.price >= 0 && body.price <= 100000) rec.price = Math.round(body.price * 100) / 100;
    else return json({ error: 'price' }, 400);
  }
  await env.PRICES.put(recordKey(rec.id), JSON.stringify(rec), { metadata: summary(rec) });
  return json({ ok: true, request: rec });
};

// DELETE /api/stl/:id (admin) → removes the record and the customer's file
export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  const rec = await load(env, params.id);
  if (!rec) return json({ error: 'Not found' }, 404);
  await env.MEDIA?.delete(rec.file.key);
  await env.PRICES.delete(recordKey(rec.id));
  return json({ ok: true });
};
