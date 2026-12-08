import { type Catalog, toCatalog } from '../../shared/catalog';
import type { Env } from './auth';

export const CATALOG_KEY = 'catalog';
const OLD_KEY = 'pricelist';

/** The saved catalogue — or, before the first save, the old price list / bundled defaults upgraded to it. */
export async function loadCatalog(env: Env, request: Request): Promise<Catalog> {
  const saved = await env.PRICES.get(CATALOG_KEY, { type: 'json', cacheTtl: 60 });
  if (saved) return toCatalog(saved);
  const old = await env.PRICES.get(OLD_KEY, { type: 'json', cacheTtl: 60 });
  if (old) return toCatalog(old);
  const res = await env.ASSETS.fetch(new URL('/prices.default.json', request.url));
  return toCatalog(await res.json());
}

export async function saveCatalog(env: Env, c: Catalog) {
  c.updatedAt = new Date().toISOString();
  await env.PRICES.put(CATALOG_KEY, JSON.stringify(c));
  return c.updatedAt;
}

/** Simple fixed-window limit per IP (KV is eventually consistent, so this is a brake, not a wall). */
export async function rateLimited(env: Env, request: Request, bucket: string, max: number, windowSec = 3600) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const key = `rl:${bucket}:${ip}`;
  const n = Number(await env.PRICES.get(key)) || 0;
  if (n >= max) return true;
  await env.PRICES.put(key, String(n + 1), { expirationTtl: Math.max(60, windowSec) });
  return false;
}

/** A filename that is safe inside a storage key and a download header. */
export const safeName = (name: string) =>
  (name.normalize('NFKD').replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+/, '').slice(-80)) || 'file';

/** Ids that sort newest-first in KV/R2 listings. */
export const newestFirstId = () =>
  (9_999_999_999_999 - Date.now()).toString(36).padStart(9, '0') + crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 4);
