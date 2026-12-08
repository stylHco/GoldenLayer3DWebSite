import gsap from 'gsap';
import { t, getLang, onLang } from '../i18n';
import { money, loc } from '../pricing';
import { type Catalog, productsIn, coverOf, categoryHref, tileColour, isDark, fromPrice, esc } from '../catalog';
import { addToCart } from './cart';
import { toast } from './toast';
import { Sound } from './sound';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Home (design B): seasonal banners + category tiles from the catalogue, and the live name personaliser. */
export function initHome(cat: Catalog) {
  if (!$('#catGrid')) return;
  const render = () => { banners(cat); tiles(cat); };
  render();
  onLang(render);
  document.addEventListener('gl:theme', render);
  personaliser(cat);
}

/** "until 6 Jan" in the visitor's language */
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'el' ? 'el-GR' : getLang(), { day: 'numeric', month: 'short' });

function banners(cat: Catalog) {
  const host = $('#seasonBanners');
  const list = cat.categories.filter(c => c.places.banner);
  host.hidden = !list.length;
  host.innerHTML = list.map(c => {
    const dark = isDark(c.tile);
    const sub = c.show === 'dates' && c.until ? `${t('season.until')} ${shortDate(c.until)}` : t('season.sub');
    return `<a class="b-banner ${dark ? 'on-dark' : ''}" href="${categoryHref(c)}" style="--tile:${c.tile}">
      <span class="b-snow" aria-hidden="true"></span>
      <span class="b-banner-copy"><b>${esc(loc(c.name, getLang()))}</b><span>${esc(sub)}</span></span>
      <span class="b-pill red">${t('season.go')}</span>
    </a>`;
  }).join('');
}

function tiles(cat: Catalog) {
  const lang = getLang();
  const list = cat.categories.filter(c => c.places.home && (c.kind === 'stl' || productsIn(cat, c.id).length));
  $('#catGrid').innerHTML = list.map((c, i) => {
    const img = coverOf(c, cat);
    const from = c.kind === 'stl' ? null : fromPrice(productsIn(cat, c.id));
    const bg = tileColour(c.tile);
    return `<a class="b-cat" href="${categoryHref(c)}" style="--tile:${bg}; --d:${(i * .07).toFixed(2)}s">
      <span class="b-cat-pic ${isDark(c.tile) ? 'on-dark' : ''}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" />` : ''}</span>
      <b>${esc(loc(c.name, lang))}</b>
      <span>${from !== null ? `${t('pr.from')} ${money(from, cat.currency)}` : t('home.quote')}</span>
    </a>`;
  }).join('');
}

/** "Put a name on it": the tag wiggles as you type, then goes into the cart with that name */
function personaliser(cat: Catalog) {
  const p = cat.products.find(x => x.custom === 'text' && x.category === 'keychains') ?? cat.products.find(x => x.custom === 'text');
  if (!p) return;
  const v = p.variants[0];
  $('#personaliser').hidden = false;
  $('#persPrice').textContent = money(v.price, cat.currency);
  const input = $<HTMLInputElement>('#persInput'), tag = $('#persTag');
  input.setAttribute('aria-describedby', 'persTag');
  let flip = false;
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().slice(0, 10);
    tag.textContent = input.value || t('home.namePh');
    flip = !flip;
    if (!REDUCED) gsap.fromTo(tag, { rotate: flip ? -5 : 5, scale: 1.06 }, { rotate: 0, scale: 1, duration: .45, ease: 'elastic.out(1, .4)' });
    Sound.tick();
  });
  const sync = () => { if (!input.value) tag.textContent = t('home.namePh'); };
  sync(); onLang(sync);
  $('#persAdd').addEventListener('click', e => {
    if (!input.value.trim()) {
      toast(t('cart.needText')); input.focus();
      if (!REDUCED) gsap.fromTo(input, { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1, .3)' });
      return;
    }
    addToCart(p.id, v.id, input.value, e.currentTarget as HTMLElement);
  });
}
