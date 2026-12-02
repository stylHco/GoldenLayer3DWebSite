import type { Settings } from './config';
import type { Lang } from './i18n';

export type L10n = Record<Lang, string>;
export interface Variant { id: string; label: L10n; price: number; visible: boolean }
export interface Product { id: string; icon: string; custom: 'none' | 'text' | 'photo'; name: L10n; desc: L10n; variants: Variant[] }
export interface PriceList { version: number; currency: string; settings: Settings; products: Product[]; updatedAt?: string }

let cache: PriceList | null = null;

/** Live prices from Cloudflare KV (/api/prices), falling back to the bundled defaults. */
export async function loadPrices(): Promise<PriceList> {
  if (cache) return cache;
  try {
    const r = await fetch('/api/prices', { headers: { accept: 'application/json' } });
    if (r.ok && r.headers.get('content-type')?.includes('json')) { cache = await r.json(); return cache!; }
  } catch { /* offline or local dev without functions */ }
  cache = await (await fetch('/prices.default.json')).json();
  return cache!;
}

export const money = (n: number, cur = '€') => `${cur}${n.toFixed(n % 1 ? 2 : 0)}`;
export const loc = (l: L10n, lang: Lang) => l?.[lang] || l?.en || '';
export function findVariant(list: PriceList, productId: string, variantId?: string) {
  const p = list.products.find(x => x.id === productId);
  if (!p) return null;
  const v = p.variants.find(x => x.id === variantId && x.visible) ?? p.variants.find(x => x.visible);
  return v ? { p, v } : null;
}

export const ICONS: Record<string, string> = {
  keychain: '<svg viewBox="0 0 32 32"><rect x="9" y="11" width="20" height="10" rx="5"/><circle cx="13.5" cy="16" r="1.6"/><circle cx="7" cy="16" r="4.5"/><path d="M18 16h7"/></svg>',
  box: '<svg viewBox="0 0 32 32"><path d="M16 3l-5 5M16 3l5 5"/><rect x="5" y="8" width="22" height="18" rx="2"/><rect x="9" y="12" width="14" height="10" rx="1"/><path d="M11 21l4-4 3 3 2-2 3 3"/></svg>',
  frame: '<svg viewBox="0 0 32 32"><rect x="5" y="5" width="22" height="18" rx="2"/><rect x="9" y="9" width="14" height="10" rx="1"/><path d="M12 23l-3 6M20 23l3 6"/></svg>',
  bookmark: '<svg viewBox="0 0 32 32"><rect x="11" y="3" width="10" height="26" rx="2"/><circle cx="16" cy="7" r="1.4"/><path d="M11 20c3-2 7 2 10 0M11 24c3-2 7 2 10 0"/><path d="M17 6c4-1 6 2 6 7M23 13v7"/></svg>'
};
