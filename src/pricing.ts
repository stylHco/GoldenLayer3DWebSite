import type { Settings } from './config';
import type { Lang } from './i18n';

export type L10n = Record<Lang, string>;
export type Category = 'keychains' | 'lithophanes' | 'coasters' | 'bookmarks' | 'fidget' | 'stl';
export type Custom = 'none' | 'text' | 'photo' | 'file';
export interface Variant { id: string; label: L10n; price: number; visible: boolean }
export interface Product { id: string; icon: string; custom: Custom; category?: Category; model?: string; name: L10n; desc: L10n; variants: Variant[] }
export interface PriceList { version: number; currency: string; settings: Settings; products: Product[]; updatedAt?: string }

export const CATEGORIES: Category[] = ['keychains', 'lithophanes', 'coasters', 'bookmarks', 'fidget', 'stl'];
/** 3D models the showroom can display (admin picks one per product) */
export const MODELS = ['kc-cactus-happy', 'kc-cactus-angry', 'kc-cactus-gun', 'kc-tag', 'kc-heart', 'kc-custom', 'fidget', 'litho-plain', 'litho-box', 'litho-frame', 'coaster-hex', 'coaster-wave', 'coaster-custom', 'bm-cat', 'stl'] as const;
export const CURRENT_VERSION = 3;

let cache: PriceList | null = null;

/** Live prices from Cloudflare KV (/api/prices), falling back to the bundled defaults. */
export async function loadPrices(): Promise<PriceList> {
  if (cache) return cache;
  let live: PriceList | null = null;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}api/prices`, { headers: { accept: 'application/json' } });
    if (r.ok && r.headers.get('content-type')?.includes('json')) live = await r.json();
  } catch { /* offline or local dev without functions */ }
  const defaults = await (await fetch(`${import.meta.env.BASE_URL}prices.default.json`)).json() as PriceList;
  cache = live ? migrate(live, defaults) : defaults;
  return cache;
}

/**
 * Price lists saved before categories existed (version 1) are upgraded:
 * the new default catalogue is used, keeping the saved settings and currency,
 * and any saved price whose product + option still exists.
 */
export function migrate(list: PriceList, defaults: PriceList): PriceList {
  if ((list.version ?? 1) >= CURRENT_VERSION) {
    list.products.forEach(p => { p.category ??= guessCategory(p); });
    return list;
  }
  const old = new Map(list.products.map(p => [p.id, p]));
  return {
    ...defaults,
    currency: list.currency || defaults.currency,
    settings: { ...defaults.settings, ...list.settings },
    products: defaults.products.map(p => {
      const o = old.get(p.id);
      return o ? { ...p, variants: p.variants.map(v => { const ov = o.variants.find(x => x.id === v.id); return ov ? { ...v, price: ov.price, visible: ov.visible } : v; }) } : p;
    })
  };
}

export function guessCategory(p: Product): Category {
  const s = `${p.id} ${p.icon} ${p.model ?? ''}`;
  return s.includes('litho') || s.includes('box') || s.includes('frame') ? 'lithophanes'
    : s.includes('coaster') ? 'coasters' : s.includes('fidget') ? 'fidget' : s.includes('bookmark') || s.includes('bm-') ? 'bookmarks'
    : s.includes('stl') ? 'stl' : 'keychains';
}

export const money = (n: number, cur = '€') => `${cur}${n.toFixed(n % 1 ? 2 : 0)}`;
export const loc = (l: L10n, lang: Lang) => l?.[lang] || l?.en || '';
export function findVariant<P extends { id: string; variants: Variant[] }>(list: { products: P[] }, productId: string, variantId?: string) {
  const p = list.products.find(x => x.id === productId);
  if (!p) return null;
  const v = p.variants.find(x => x.id === variantId && x.visible) ?? p.variants.find(x => x.visible);
  return v ? { p, v } : null;
}
/** does this option mean a colour lithophane? */
export const isColourVariant = (v?: Variant) => !!v && /colou?r/i.test(v.id + ' ' + v.label.en);

export const ICONS: Record<string, string> = {
  keychain: '<svg viewBox="0 0 32 32"><rect x="9" y="11" width="20" height="10" rx="5"/><circle cx="13.5" cy="16" r="1.6"/><circle cx="7" cy="16" r="4.5"/><path d="M18 16h7"/></svg>',
  heart: '<svg viewBox="0 0 32 32"><path d="M16 27C9 22 5 18 5 12.5A5.5 5.5 0 0 1 16 10a5.5 5.5 0 0 1 11 2.5C27 18 23 22 16 27z"/><circle cx="10" cy="12" r="1.4"/></svg>',
  litho: '<svg viewBox="0 0 32 32"><rect x="6" y="7" width="20" height="16" rx="1"/><path d="M8 20l5-5 4 4 3-3 4 4"/><circle cx="20" cy="11.5" r="1.6"/><path d="M10 27h12"/></svg>',
  box: '<svg viewBox="0 0 32 32"><path d="M9 4h14"/><rect x="5" y="7" width="22" height="20" rx="2"/><rect x="9" y="11" width="14" height="10" rx="1"/><path d="M11 20l4-4 3 3 2-2 3 3"/></svg>',
  frame: '<svg viewBox="0 0 32 32"><rect x="5" y="5" width="22" height="18" rx="2"/><rect x="9" y="9" width="14" height="10" rx="1"/><path d="M12 23l-3 6M20 23l3 6"/></svg>',
  coaster: '<svg viewBox="0 0 32 32"><ellipse cx="16" cy="18" rx="12" ry="6"/><path d="M4 18v2c0 3.3 5.4 6 12 6s12-2.7 12-6v-2"/><ellipse cx="16" cy="18" rx="6" ry="3"/></svg>',
  bookmark: '<svg viewBox="0 0 32 32"><path d="M10 13V26a6 6 0 0 0 12 0V13"/><path d="M13.5 13v12a2.5 2.5 0 0 0 5 0V13"/><path d="M8 13l1-8 4 3h6l4-3 1 8z"/><circle cx="13.5" cy="10" r=".8"/><circle cx="18.5" cy="10" r=".8"/></svg>',
  cactus: '<svg viewBox="0 0 32 32"><path d="M12 28V11a4 4 0 0 1 8 0v17"/><path d="M12 19H9a3 3 0 0 1-3-3v-3M20 16h3a3 3 0 0 0 3-3v-2"/><path d="M10 28h12"/><circle cx="16" cy="5" r="1.5"/></svg>',
  fidget: '<svg viewBox="0 0 32 32"><rect x="5" y="9" width="22" height="7" rx="2.5"/><rect x="5" y="16" width="22" height="7" rx="2.5"/><path d="M24 5c2 1 3 2.5 3 4M8 27c-2-1-3-2.5-3-4"/></svg>',
  stl: '<svg viewBox="0 0 32 32"><path d="M16 3l11 6v14l-11 6-11-6V9z"/><path d="M5 9l11 6 11-6M16 15v14"/></svg>'
};
