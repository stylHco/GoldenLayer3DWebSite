import { type Env, json, isAdmin } from '../_lib/auth';
import { loadCatalog, saveCatalog } from '../_lib/store';
import { publicView, validateCatalog, type Catalog } from '../../shared/catalog';

// GET /api/catalog        → what visitors see today (live categories, visible products)
// GET /api/catalog?all=1  → everything, for the admin (login required)
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const all = new URL(request.url).searchParams.has('all');
  if (all && !(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  const c = await loadCatalog(env, request);
  if (all) return json(c);
  return json(publicView(c), 200, { 'cache-control': 'public, max-age=30' });
};

// PUT /api/catalog (admin) → validate + save the whole catalogue
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'JSON expected' }, 415);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const problem = validateCatalog(body);
  if (problem) return json({ error: `Check: ${problem}` }, 400);
  const updatedAt = await saveCatalog(env, body as Catalog);
  return json({ ok: true, updatedAt });
};
