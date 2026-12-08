// ─── The catalogue: categories + products ───────────────────────────
// Shared by the Pages Functions (server) and the site (browser), so the
// "is this category on today?" rule and the validation are the same on both.

export type Lang = 'en' | 'el' | 'ru';
export type L10n = Record<Lang, string>;
export type Custom = 'none' | 'text' | 'photo' | 'file';
export type ShowMode = 'always' | 'dates' | 'hidden';

export interface Settings { instagram: string; email: string; whatsapp: string }

export interface Media {
  type: 'image' | 'video' | 'model';
  /** /media/<key> (uploaded), /models/<name>.glb (built in), or an https:// link (e.g. a YouTube video) */
  src: string;
}

export interface Category {
  id: string;
  name: L10n;
  /** tile background on the home page / shop (hex) */
  tile: string;
  cover: string | null;
  order: number;
  show: ShowMode;
  /** YYYY-MM-DD, used when show === 'dates' (inclusive, Cyprus time) */
  from?: string;
  until?: string;
  places: { home: boolean; banner: boolean; tab: boolean };
  /** 'stl' = the "Print your file" upload page instead of a product list */
  kind?: 'products' | 'stl';
  /** link to the 3D "how it's made" page for this category, e.g. /keychains/ */
  story?: string;
}

export interface Variant { id: string; label: L10n; price: number; visible: boolean }

export interface Product {
  id: string;
  icon: string;
  custom: Custom;
  /** main category id */
  category: string;
  /** extra categories it also appears in (e.g. a seasonal one) */
  alsoIn: string[];
  /** built-in 3D viewer model id (see src/three/showroom.ts) */
  model?: string;
  name: L10n;
  desc: L10n;
  variants: Variant[];
  media: Media[];
  visible: boolean;
  featured: boolean;
  isNew: boolean;
}

export interface Catalog {
  version: 4;
  currency: string;
  settings: Settings;
  categories: Category[];
  products: Product[];
  updatedAt?: string;
}

export const CATALOG_VERSION = 4;
export const LANGS: Lang[] = ['en', 'el', 'ru'];

const l = (en: string, el: string, ru: string): L10n => ({ en, el, ru });
const cat = (id: string, name: L10n, tile: string, order: number, extra: Partial<Category> = {}): Category =>
  ({ id, name, tile, cover: null, order, show: 'always', places: { home: true, banner: false, tab: true }, kind: 'products', ...extra });

/** The categories every older price list is upgraded to. */
export const DEFAULT_CATEGORIES: Category[] = [
  cat('keychains', l('Keychains', 'Μπρελόκ', 'Брелоки'), '#CFE0C3', 1, { story: '/keychains/' }),
  cat('lithophanes', l('Lithophanes', 'Λιθοφάνειες', 'Литофании'), '#EFE2C6', 2, { story: '/lithophanes/' }),
  cat('coasters', l('Coasters', 'Σουβέρ', 'Подставки'), '#D6E2EA', 3, { story: '/coasters/' }),
  cat('fidget', l('Fidget toys', 'Fidget παιχνίδια', 'Антистресс'), '#F3D9D6', 4, { story: '/fidget/' }),
  cat('bookmarks', l('Bookmarks', 'Σελιδοδείκτες', 'Закладки'), '#E2DCEE', 5, { story: '/bookmarks/' }),
  cat('stl', l('Print your file', 'Τυπώστε το αρχείο σας', 'Печать вашего файла'), '#F2E6B9', 6, { kind: 'stl', story: '/custom-stl/' }),
  cat('christmas', l('Christmas', 'Χριστούγεννα', 'Рождество'), '#234A3A', 0,
    { show: 'hidden', from: '2026-12-01', until: '2027-01-06', places: { home: true, banner: true, tab: true } })
];

// ─── visibility ─────────────────────────────────────────────────────

/** Today's date in Cyprus as YYYY-MM-DD (seasons switch at local midnight). */
export function cyprusToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Nicosia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function isCategoryLive(c: Category, today = cyprusToday()) {
  if (c.show === 'hidden') return false;
  if (c.show === 'dates') return !!c.from && !!c.until && c.from <= today && today <= c.until;
  return true;
}

/**
 * What visitors may see: live categories (sorted), visible products that belong
 * to at least one live category, and only their visible options.
 */
export function publicView(c: Catalog, today = cyprusToday()): Catalog {
  const categories = c.categories.filter(x => isCategoryLive(x, today)).sort((a, b) => a.order - b.order);
  const live = new Set(categories.map(x => x.id));
  const products = c.products
    .filter(p => p.visible && [p.category, ...p.alsoIn].some(id => live.has(id)))
    .map(p => ({ ...p, alsoIn: p.alsoIn.filter(id => live.has(id)), variants: p.variants.filter(v => v.visible) }))
    .filter(p => p.variants.length > 0);
  return { ...c, categories, products };
}

/** Products shown under one category (its own + those that are "also in" it). */
export const productsIn = (c: Catalog, categoryId: string) =>
  c.products.filter(p => p.category === categoryId || p.alsoIn.includes(categoryId));

// ─── upgrading older data ───────────────────────────────────────────

interface OldProduct { id: string; icon?: string; custom?: string; category?: string; model?: string; name: L10n; desc: L10n; variants: Variant[] }
interface OldList { version?: number; currency?: string; settings?: Partial<Settings>; products?: OldProduct[] }

function guessCategory(p: OldProduct) {
  const s = `${p.id} ${p.icon ?? ''} ${p.model ?? ''}`;
  return s.includes('litho') || s.includes('box') || s.includes('frame') ? 'lithophanes'
    : s.includes('coaster') ? 'coasters' : s.includes('fidget') ? 'fidget' : s.includes('bookmark') || s.includes('bm-') ? 'bookmarks'
    : s.includes('stl') ? 'stl' : 'keychains';
}

/** Turns any stored list (v1–v3 price list, or a v4 catalogue) into a v4 catalogue. */
export function toCatalog(raw: unknown): Catalog {
  const x = (raw ?? {}) as Partial<Catalog> & OldList;
  if (x.version === CATALOG_VERSION && Array.isArray(x.categories)) return x as Catalog;
  const products: Product[] = (x.products ?? []).map(p => ({
    id: p.id, icon: p.icon ?? 'keychain', custom: (['none', 'text', 'photo', 'file'].includes(p.custom ?? '') ? p.custom : 'none') as Custom,
    category: p.category ?? guessCategory(p), alsoIn: [], model: p.model, name: p.name, desc: p.desc,
    variants: p.variants ?? [], media: [], visible: true, featured: false, isNew: false
  }));
  return {
    version: CATALOG_VERSION,
    currency: x.currency || '€',
    settings: { instagram: '', email: '', whatsapp: '', ...x.settings },
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c, places: { ...c.places } })),
    products
  };
}

// ─── validation (server side, before saving) ────────────────────────

const str = (v: unknown, max = 400) => typeof v === 'string' && v.length <= max;
const l10n = (v: unknown, max = 400) => !!v && typeof v === 'object' && LANGS.every(k => str((v as Record<string, unknown>)[k], max));
const slug = (v: unknown) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);
const day = (v: unknown) => v === undefined || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
const bool = (v: unknown) => typeof v === 'boolean';
const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const mediaSrc = (v: unknown) => typeof v === 'string' && v.length <= 500 && (/^\/(media|models)\/[\w\-./]+$/.test(v) && !v.includes('..') || /^https:\/\/[^\s"'<>]+$/.test(v));

export function validateCatalog(b: unknown): string | null {
  const x = b as Catalog;
  if (!x || typeof x !== 'object') return 'Body must be an object';
  if (x.version !== CATALOG_VERSION) return 'version';
  if (!str(x.currency, 4)) return 'currency';
  const s = x.settings;
  if (!s || !str(s.instagram, 60) || !str(s.email, 120) || !str(s.whatsapp, 30)) return 'settings';
  if (!Array.isArray(x.categories) || x.categories.length > 40) return 'categories';
  const ids = new Set<string>();
  for (const c of x.categories) {
    if (!slug(c?.id) || ids.has(c.id)) return `category ${c?.id ?? '?'}`;
    ids.add(c.id);
    if (!l10n(c.name, 60) || !hex(c.tile) || !(c.cover === null || mediaSrc(c.cover)) || typeof c.order !== 'number') return `category ${c.id}`;
    if (!['always', 'dates', 'hidden'].includes(c.show) || !day(c.from) || !day(c.until)) return `dates of ${c.id}`;
    if (c.show === 'dates' && (!c.from || !c.until || c.from > c.until)) return `dates of ${c.id}`;
    if (!c.places || !bool(c.places.home) || !bool(c.places.banner) || !bool(c.places.tab)) return `places of ${c.id}`;
    if (c.kind !== undefined && !['products', 'stl'].includes(c.kind)) return `kind of ${c.id}`;
    if (c.story !== undefined && !(typeof c.story === 'string' && /^\/[a-z0-9-]+\/$/.test(c.story))) return `story of ${c.id}`;
  }
  if (!Array.isArray(x.products) || x.products.length > 200) return 'products';
  const pids = new Set<string>();
  for (const p of x.products) {
    if (!slug(p?.id) || pids.has(p.id)) return `product ${p?.id ?? '?'}`;
    pids.add(p.id);
    if (!str(p.icon, 20) || !['none', 'text', 'photo', 'file'].includes(p.custom) || !l10n(p.name, 80) || !l10n(p.desc, 600)) return `product ${p.id}`;
    if (!ids.has(p.category) || !Array.isArray(p.alsoIn) || !p.alsoIn.every(a => ids.has(a))) return `categories of ${p.id}`;
    if (p.model !== undefined && !slug(p.model)) return `model of ${p.id}`;
    if (!bool(p.visible) || !bool(p.featured) || !bool(p.isNew)) return `flags of ${p.id}`;
    if (!Array.isArray(p.media) || p.media.length > 20 || !p.media.every(m => ['image', 'video', 'model'].includes(m?.type) && mediaSrc(m.src))) return `media of ${p.id}`;
    if (!Array.isArray(p.variants) || p.variants.length < 1 || p.variants.length > 12) return `options of ${p.id}`;
    for (const v of p.variants) {
      if (!slug(v.id) || !l10n(v.label, 60) || !bool(v.visible)) return `option ${v?.id ?? '?'} of ${p.id}`;
      if (typeof v.price !== 'number' || !isFinite(v.price) || v.price < 0 || v.price > 10000) return `price of ${p.id}/${v.id}`;
    }
  }
  return null;
}
