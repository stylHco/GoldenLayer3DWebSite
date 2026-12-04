import { type Env, json, isAdmin } from '../_lib/auth';

const KEY = 'pricelist';

// GET /api/prices → live price list (KV, or the bundled defaults when KV is still empty)
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const stored = await env.PRICES.get(KEY, { cacheTtl: 60 });
  if (stored) return new Response(stored, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' } });
  const fallback = await env.ASSETS.fetch(new URL('/prices.default.json', request.url));
  return new Response(fallback.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' } });
};

// PUT /api/prices (admin only) → validate + save
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'JSON expected' }, 415);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const problem = validate(body);
  if (problem) return json({ error: problem }, 400);
  const list = body as PriceList;
  list.updatedAt = new Date().toISOString();
  await env.PRICES.put(KEY, JSON.stringify(list));
  return json({ ok: true, updatedAt: list.updatedAt });
};

interface L10n { en: string; el: string; ru: string }
interface PriceList { version: number; currency: string; settings: { instagram: string; email: string; whatsapp: string }; products: { id: string; icon: string; custom: string; category?: string; model?: string; name: L10n; desc: L10n; variants: { id: string; label: L10n; price: number; visible: boolean }[] }[]; updatedAt?: string }

const str = (v: unknown, max = 300) => typeof v === 'string' && v.length <= max;
const l10n = (v: unknown) => !!v && typeof v === 'object' && ['en', 'el', 'ru'].every(k => str((v as Record<string, unknown>)[k]));
const slug = (v: unknown) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);

function validate(b: unknown): string | null {
  const x = b as PriceList;
  if (!x || typeof x !== 'object') return 'Body must be an object';
  if (!str(x.currency, 4)) return 'currency';
  const s = x.settings;
  if (!s || !str(s.instagram, 60) || !str(s.email, 120) || !str(s.whatsapp, 30)) return 'settings';
  if (!Array.isArray(x.products) || x.products.length > 60) return 'products';
  for (const p of x.products) {
    if (!slug(p.id) || !str(p.icon, 20) || !['none', 'text', 'photo', 'file'].includes(p.custom) || !l10n(p.name) || !l10n(p.desc)) return `product ${p?.id ?? '?'}`;
    if (p.category !== undefined && !['keychains', 'lithophanes', 'coasters', 'bookmarks', 'fidget', 'stl'].includes(p.category)) return `category of ${p.id}`;
    if (p.model !== undefined && !slug(p.model)) return `model of ${p.id}`;
    if (!Array.isArray(p.variants) || p.variants.length < 1 || p.variants.length > 12) return `variants of ${p.id}`;
    for (const v of p.variants) {
      if (!slug(v.id) || !l10n(v.label) || typeof v.visible !== 'boolean') return `variant ${v?.id ?? '?'} of ${p.id}`;
      if (typeof v.price !== 'number' || !isFinite(v.price) || v.price < 0 || v.price > 10000) return `price of ${p.id}/${v.id}`;
    }
  }
  return null;
}
