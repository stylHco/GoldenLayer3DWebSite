// The catalogue in the browser: today's live categories + visible products.
import { type Catalog, type Category, type Product, publicView, toCatalog, productsIn } from '../shared/catalog';
import { getLang } from './i18n';
import { ICONS, loc } from './pricing';

export type { Catalog, Category, Product };
export { productsIn };

let cache: Promise<Catalog> | null = null;

/** /api/catalog, or (offline / plain `vite preview`) the bundled defaults, filtered the same way the server does. */
export function loadCatalog(): Promise<Catalog> {
  cache ??= (async () => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}api/catalog`, { headers: { accept: 'application/json' } });
      if (r.ok && r.headers.get('content-type')?.includes('json')) return await r.json() as Catalog;
    } catch { /* no functions available */ }
    const d = await (await fetch(`${import.meta.env.BASE_URL}prices.default.json`)).json();
    return publicView(toCatalog(d));
  })();
  return cache;
}

/** renders shipped with the site, used until a real photo is uploaded */
const BUILT_IN = new Set(['bookmark-cat', 'cactus-angry', 'cactus-gun', 'cactus-happy', 'coaster-custom', 'coaster-hex', 'coaster-wave', 'stl-print', 'custom-keychain', 'fidget-cookie', 'litho-box', 'litho-frame', 'litho-plain']);

export function photoOf(p: Product): string | null {
  const img = p.media.find(m => m.type === 'image');
  if (img) return img.src;
  return BUILT_IN.has(p.id) ? `${import.meta.env.BASE_URL}products/${p.id}.png` : null;
}

/** the product picture, or its line icon on a tile when there is no photo yet */
export function pictureHtml(p: Product, cls = '') {
  const src = photoOf(p);
  return src
    ? `<img class="${cls}" src="${src}" alt="${esc(loc(p.name, getLang()))}" loading="lazy" decoding="async" />`
    : `<span class="${cls} pic-icon" aria-hidden="true">${ICONS[p.icon] ?? ICONS.stl}</span>`;
}

export function coverOf(c: Category, cat: Catalog): string | null {
  if (c.cover) return c.cover;
  for (const p of productsIn(cat, c.id)) { const s = photoOf(p); if (s) return s; }
  return null;
}

/** lowest visible price in a list of products */
export const fromPrice = (ps: Product[]) => {
  const all = ps.flatMap(p => p.variants.filter(v => v.visible).map(v => v.price));
  return all.length ? Math.min(...all) : null;
};

/** link for a category: the STL page, or the shop filtered to it */
export const categoryHref = (c: Category) =>
  c.kind === 'stl' ? `${import.meta.env.BASE_URL}custom-stl/` : `${import.meta.env.BASE_URL}shop/?cat=${encodeURIComponent(c.id)}`;
export const productHref = (p: Product) => `${import.meta.env.BASE_URL}product/?id=${encodeURIComponent(p.id)}`;

/** a dark tile colour needs light text */
export const isDark = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
};

/** in dark mode pastel tiles are swapped for deep tones of the same hue */
export function tileColour(hex: string) {
  if (document.documentElement.dataset.theme !== 'dark' || isDark(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(v * .22 + 20 * .78);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
