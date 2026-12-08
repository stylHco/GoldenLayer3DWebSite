import gsap from 'gsap';
import { t, getLang, onLang, type Key } from '../i18n';
import { money, loc } from '../pricing';
import { type Catalog, type Category, type Product, productsIn, photoOf, pictureHtml, productHref, categoryHref, tileColour, isDark, fromPrice, esc } from '../catalog';
import { addToCart } from './cart';
import { Sound } from './sound';

/**
 * The shop (design B): category chips → a featured tile → a 2-column grid.
 * Tapping a product opens /product/?id=…; "+" adds the first option straight away.
 * /shop/?cat=keychains opens a category, /shop/?f=under10|name|photo is a gift filter.
 */
type Filter = 'under10' | 'name' | 'photo';
const FILTERS: Record<Filter, (p: Product) => boolean> = {
  under10: p => p.variants.some(v => v.price < 10),
  name: p => p.custom === 'text',
  photo: p => p.custom === 'photo'
};
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;

let cat: Catalog;
let current = '';          // '' = everything
let filter: Filter | null = null;

export function initShop(c: Catalog) {
  cat = c;
  fillChapterPrices();
  if (!$('#shopGrid')) return;
  const q = new URLSearchParams(location.search);
  const wanted = q.get('cat') ?? '';
  current = tabs().some(x => x.id === wanted) || cat.categories.some(x => x.id === wanted) ? wanted : '';
  const f = q.get('f') as Filter | null;
  filter = f && f in FILTERS ? f : null;
  render(true);
  onLang(() => render(false));
  document.addEventListener('gl:theme', () => render(false));
}

/** prices written inside the 3D chapter pages (and "from €…" on the home page) */
function fillChapterPrices() {
  document.querySelectorAll<HTMLElement>('.price-of').forEach(el => {
    const p = cat.products.find(x => x.id === el.dataset.product);
    const v = p?.variants.find(x => x.id === el.dataset.variant) ?? p?.variants[0];
    if (v) el.textContent = money(v.price, cat.currency); else el.closest('.add-btn')?.remove();
  });
  document.querySelectorAll<HTMLElement>('.price-from').forEach(el => {
    const n = fromPrice(productsIn(cat, el.dataset.cat!));
    if (n !== null) el.textContent = money(n, cat.currency); else el.closest('.b-hero-from')?.remove();
  });
}

/** categories that get a chip: live, shown as a shop tab, with products */
const tabs = () => cat.categories.filter(c => c.places.tab && c.kind !== 'stl' && productsIn(cat, c.id).length);

function items(): Product[] {
  let ps = current ? productsIn(cat, current) : cat.products.filter(p => cat.categories.some(c => c.id === p.category && c.kind !== 'stl'));
  if (filter) ps = ps.filter(FILTERS[filter]);
  // featured first, then the admin's order
  return [...ps].sort((a, b) => Number(b.featured) - Number(a.featured));
}

function render(animate: boolean) {
  const lang = getLang();
  const here = cat.categories.find(c => c.id === current);
  $('#shopTitle').textContent = here ? loc(here.name, lang) : filter ? t(`gift.${filter}` as Key) : t('nav.shop');
  document.title = `${$('#shopTitle').textContent} · GoldenLayer`;
  season(here);

  // chips
  const chips = $('#shopChips');
  const chip = (id: string, label: string, on: boolean, extra = '') =>
    `<button class="b-chip ${on ? 'on' : ''}" role="tab" aria-selected="${on}" data-cat="${esc(id)}" ${extra}>${esc(label)}</button>`;
  chips.innerHTML = chip('', t('shop.all'), !current && !filter)
    + tabs().map(c => chip(c.id, loc(c.name, lang), c.id === current)).join('')
    + (filter ? chip('', `${t(`gift.${filter}` as Key)}  ✕`, true, 'data-clear="1"') : '');
  chips.querySelectorAll<HTMLButtonElement>('.b-chip').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.clear) filter = null; else { current = b.dataset.cat!; if (!current) filter = null; }
    const q = new URLSearchParams();
    if (current) q.set('cat', current);
    if (filter) q.set('f', filter);
    history.replaceState(null, '', `${location.pathname}${q.size ? '?' + q : ''}`);
    Sound.click(); render(true);
  }));
  chips.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });

  const list = items();
  const feat = list.find(p => p.featured) ?? list[0];
  const rest = list.filter(p => p !== feat);

  // featured tile
  $('#shopFeat').innerHTML = feat ? featured(feat, here) : '';
  // grid
  const grid = $('#shopGrid');
  grid.innerHTML = rest.map(tile).join('') || (feat ? '' : `<p class="b-empty">${t('shop.empty')}</p>`);
  // "+" quick add
  document.querySelectorAll<HTMLButtonElement>('#shop [data-add]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    const p = cat.products.find(x => x.id === b.dataset.add)!;
    if (p.custom === 'text') { location.href = productHref(p); return; }    // needs a name first
    addToCart(p.id, p.variants[0].id, '', b);
    gsap.fromTo(b, { scale: .8 }, { scale: 1, duration: .5, ease: 'back.out(3)' });
  }));

  if (animate && !REDUCED) {
    gsap.fromTo('#shopFeat > *, #shopGrid > *', { y: 40, opacity: 0, scale: .96 },
      { y: 0, opacity: 1, scale: 1, duration: .7, stagger: .06, ease: 'back.out(1.6)', clearProps: 'transform,opacity' });
  }
}

/** a seasonal category (with dates, or shown as a home banner) gets its own hero with snow */
function season(c?: Category) {
  const host = $('#shopSeason');
  const on = !!c && (c.show === 'dates' || c.places.banner);
  host.hidden = !on;
  $('.b-shop-head').hidden = on;
  if (!on || !c) return;
  const pic = productsIn(cat, c.id).map(photoOf).find(Boolean);
  const until = c.show === 'dates' && c.until
    ? `${t('season.until')} ${new Date(`${c.until}T12:00:00`).toLocaleDateString(getLang() === 'el' ? 'el-GR' : getLang(), { day: 'numeric', month: 'long' })}` : '';
  host.className = `b-season ${isDark(c.tile) ? 'on-dark' : ''}`;
  host.style.setProperty('--tile', c.tile);
  host.innerHTML = `<span class="b-snow" aria-hidden="true"></span>
    <span class="b-season-copy">
      <span class="b-badge">${t('season.badge')}${until ? ` · ${esc(until)}` : ''}</span>
      <h1 class="b-season-title">${esc(loc(c.name, getLang()))}</h1>
      <span class="b-season-sub">${t('season.orderBy')}</span>
    </span>
    ${pic ? `<span class="b-season-pic" aria-hidden="true"><img src="${esc(pic)}" alt="" /></span>` : ''}`;
}

const priceLabel = (p: Product) => {
  const prices = p.variants.map(v => v.price);
  const min = Math.min(...prices);
  return `${prices.length > 1 ? t('pr.from') + ' ' : ''}${money(min, cat.currency)}`;
};

function featured(p: Product, here?: Category) {
  const bg = tileColour(here?.tile ?? cat.categories.find(c => c.id === p.category)?.tile ?? '#CFE0C3');
  const dark = isDark(bg.startsWith('#') ? bg : '#202020');
  return `<a class="b-feat ${dark ? 'on-dark' : ''}" href="${productHref(p)}" style="--tile:${bg}">
    ${pictureHtml(p, 'b-feat-pic')}
    <span class="b-feat-copy">
      <span class="b-badge">${t(p.isNew ? 'shop.new' : 'shop.loved')}</span>
      <b class="b-feat-name">${esc(loc(p.name, getLang()))}</b>
      <span class="b-feat-price">${priceLabel(p)}</span>
    </span>
    <span class="b-pill ink b-feat-go">${t('shop.view')}</span>
  </a>`;
}

function tile(p: Product) {
  const c = cat.categories.find(x => x.id === p.category);
  const name = esc(loc(p.name, getLang()));
  return `<div class="b-item">
    <a class="b-item-pic" href="${productHref(p)}" style="--tile:${tileColour(c?.tile ?? '#ECE5D6')}">${pictureHtml(p)}${p.isNew ? `<span class="b-new">${t('shop.new')}</span>` : ''}</a>
    <div class="b-item-row">
      <a class="b-item-name" href="${productHref(p)}"><b>${name}</b><span>${priceLabel(p)}</span></a>
      <button class="b-plus" data-add="${esc(p.id)}" aria-label="${esc(t('cart.add'))}: ${name}">+</button>
    </div>
  </div>`;
}

export { categoryHref };
