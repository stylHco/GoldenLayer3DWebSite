import { type Env, json, isAdmin } from '../_lib/auth';
import { loadCatalog, saveCatalog } from '../_lib/store';
import { publicView, toCatalog, validateCatalog, type L10n } from '../../shared/catalog';

// Compatibility for the current site + price admin while the new shop/admin is built.
// The data now lives in the catalogue (/api/catalog); this endpoint reads and writes the same thing.

// GET /api/prices → today's public catalogue (a superset of the old price list).
// A logged-in admin gets everything, hidden options included, so saving from the old admin never drops them.
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const c = await loadCatalog(env, request);
  if (await isAdmin(request, env)) return json(c);
  return json(publicView(c), 200, { 'cache-control': 'public, max-age=30' });
};

// PUT /api/prices (admin) → the old price list is merged into the catalogue: names, options, prices and settings change;
// categories, photos/videos and product flags already in the catalogue are kept.
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'JSON expected' }, 415);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const problem = validateOld(body);
  if (problem) return json({ error: problem }, 400);
  const list = body as OldList;
  const cur = await loadCatalog(env, request);
  const incoming = toCatalog({ ...list, version: 3 });
  const known = new Set(cur.categories.map(c => c.id));
  cur.currency = list.currency;
  cur.settings = list.settings;
  cur.products = incoming.products.map(p => {
    const ex = cur.products.find(x => x.id === p.id);
    const category = known.has(p.category) ? p.category : ex?.category ?? 'keychains';
    return ex ? { ...ex, icon: p.icon, custom: p.custom, category, model: p.model, name: p.name, desc: p.desc, variants: p.variants } : { ...p, category };
  });
  const bad = validateCatalog(cur);
  if (bad) return json({ error: bad }, 400);
  const updatedAt = await saveCatalog(env, cur);
  return json({ ok: true, updatedAt });
};

interface OldList { version: number; currency: string; settings: { instagram: string; email: string; whatsapp: string }; products: { id: string; icon: string; custom: string; category?: string; model?: string; name: L10n; desc: L10n; variants: { id: string; label: L10n; price: number; visible: boolean }[] }[] }

const str = (v: unknown, max = 300) => typeof v === 'string' && v.length <= max;
const l10n = (v: unknown) => !!v && typeof v === 'object' && ['en', 'el', 'ru'].every(k => str((v as Record<string, unknown>)[k]));
const slug = (v: unknown) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);

function validateOld(b: unknown): string | null {
  const x = b as OldList;
  if (!x || typeof x !== 'object') return 'Body must be an object';
  if (!str(x.currency, 4)) return 'currency';
  const s = x.settings;
  if (!s || !str(s.instagram, 60) || !str(s.email, 120) || !str(s.whatsapp, 30)) return 'settings';
  if (!Array.isArray(x.products) || x.products.length > 60) return 'products';
  for (const p of x.products) {
    if (!slug(p.id) || !str(p.icon, 20) || !['none', 'text', 'photo', 'file'].includes(p.custom) || !l10n(p.name) || !l10n(p.desc)) return `product ${p?.id ?? '?'}`;
    if (p.category !== undefined && !slug(p.category)) return `category of ${p.id}`;
    if (p.model !== undefined && !slug(p.model)) return `model of ${p.id}`;
    if (!Array.isArray(p.variants) || p.variants.length < 1 || p.variants.length > 12) return `variants of ${p.id}`;
    for (const v of p.variants) {
      if (!slug(v.id) || !l10n(v.label) || typeof v.visible !== 'boolean') return `variant ${v?.id ?? '?'} of ${p.id}`;
      if (typeof v.price !== 'number' || !isFinite(v.price) || v.price < 0 || v.price > 10000) return `price of ${p.id}/${v.id}`;
    }
  }
  return null;
}
