import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t, getLang, onLang, type Key } from '../i18n';
import { type PriceList, type Product, type Category, CATEGORIES, money, loc, ICONS, isColourVariant, guessCategory } from '../pricing';
import { addToCart, esc } from './cart';
import { toast } from './toast';
import { Sound } from './sound';
import type { Showroom } from '../three/showroom';

/**
 * The collection: category tabs → product cards (options, prices, add to cart),
 * next to a 360° viewer that shows whichever product you pick.
 */
const chosen: Record<string, string> = {};
const typed: Record<string, string> = {};
let list: PriceList;
let cat: Category = 'keychains';
let selected = '';
let viewer: Showroom | null = null;
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;

const catOf = (p: Product) => p.category ?? guessCategory(p);
const visibleProducts = (c: Category) => list.products.filter(p => catOf(p) === c && p.variants.some(v => v.visible));
const modelOf = (p: Product) => p.model || ({ keychains: 'kc-cactus-happy', lithophanes: 'litho-frame', coasters: 'coaster-hex', bookmarks: 'bm-cat', fidget: 'fidget', stl: 'stl' } as const)[catOf(p)];

export function initShop(prices: PriceList) {
  list = prices;
  // prices shown inside the scroll chapters (category pages)
  document.querySelectorAll<HTMLElement>('.price-of').forEach(el => {
    const p = list.products.find(x => x.id === el.dataset.product);
    const v = p?.variants.find(x => x.id === el.dataset.variant && x.visible) ?? p?.variants.find(x => x.visible);
    if (v) el.textContent = money(v.price, list.currency); else el.closest('.add-btn')?.remove();
  });
  if (!$('#shopList')) return;           // the collection itself only lives on /shop/

  const first = CATEGORIES.find(c => visibleProducts(c).length);
  if (first) cat = first;
  // /shop/?cat=coasters (the "See all designs" links on each category page) opens that tab
  const q = new URLSearchParams(location.search), wanted = q.get('cat') as Category | null;
  if (wanted && CATEGORIES.includes(wanted) && visibleProducts(wanted).length) cat = wanted;
  if (q.get('product')) selected = q.get('product')!;
  renderTabs();
  renderCards(true);
  onLang(() => { renderTabs(); renderCards(false); syncHud(); ScrollTrigger.refresh(); });

  // viewer HUD: light switch + grayscale/colour switch for lithophanes, STL preview
  $('#vwLight').addEventListener('click', () => { if (!viewer) return; viewer.setLight(!viewer.lightOn); syncHud(); viewer.lightOn ? Sound.switchOn() : Sound.switchOff(); });
  document.querySelectorAll<HTMLButtonElement>('[data-vw-colour]').forEach(b => b.addEventListener('click', () => {
    const p = list.products.find(x => x.id === selected); if (!p) return;
    const want = b.dataset.vwColour === '1';
    const v = p.variants.find(x => x.visible && isColourVariant(x) === want);
    if (v) { chosen[p.id] = v.id; renderCards(false); select(p.id, false); Sound.tick(); }
  }));
}

export function attachViewer(v: Showroom) {
  viewer = v;
  v.onInteract = () => $('.viewer').classList.add('touched');
  if (selected) select(selected, false);
}

export function openCategory(c: Category, productId?: string) {
  if (!CATEGORIES.includes(c)) return;
  cat = c; renderTabs(); renderCards(true);
  if (productId) select(productId, false);
}

function renderTabs() {
  const host = $('#catTabs');
  host.innerHTML = CATEGORIES.filter(c => visibleProducts(c).length).map(c =>
    `<button role="tab" class="cat-tab ${c === cat ? 'on' : ''}" data-cat="${c}" aria-selected="${c === cat}">
      <span class="ct-icon">${ICONS[visibleProducts(c)[0]?.icon] ?? ''}</span><span>${t(('nav.' + c) as Key)}</span><small class="mono">${visibleProducts(c).length}</small></button>`).join('') + '<span class="cat-ink" aria-hidden="true"></span>';
  host.querySelectorAll<HTMLButtonElement>('.cat-tab').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.cat === cat) return;
    cat = b.dataset.cat as Category; Sound.click();
    host.querySelectorAll('.cat-tab').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
    moveInk(); renderCards(true);
  }));
  requestAnimationFrame(moveInk);
}
function moveInk() {
  const on = $('#catTabs .cat-tab.on'), ink = $('#catTabs .cat-ink');
  if (!on || !ink) return;
  gsap.to(ink, { x: on.offsetLeft, width: on.offsetWidth, duration: .6, ease: 'expo.out' });
  on.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}

function renderCards(animate: boolean) {
  const lang = getLang(), cur = list.currency, grid = $('#shopList');
  const items = visibleProducts(cat);
  if (!items.some(p => p.id === selected)) selected = items[0]?.id ?? '';
  grid.innerHTML = items.map(p => {
    const vis = p.variants.filter(v => v.visible);
    if (!vis.some(v => v.id === chosen[p.id])) chosen[p.id] = vis[0].id;
    const from = Math.min(...vis.map(v => v.price));
    const extra = p.custom === 'text' ? `<label class="pc-custom"><input placeholder="${t('pr.textPh')}" maxlength="${catOf(p) === 'coasters' ? 6 : 10}" value="${esc(typed[p.id] ?? '')}" aria-label="${t('pr.text_custom')}" /></label>`
      : p.custom === 'photo' ? `<span class="pc-note">📷 ${t('pr.photo')}</span>`
      : p.custom === 'file' ? `<label class="pc-file btn ghost"><input type="file" accept=".stl,model/stl" hidden /><span>⬆ ${t('shop.stlPick')}</span></label><span class="pc-note">✉ ${t('shop.stlNote')}</span><span class="pc-stl mono" hidden></span>` : '';
    return `<article class="price-card ${p.id === selected ? 'sel' : ''}" data-id="${p.id}" tabindex="0">
      <div class="pc-top"><div class="pc-icon">${ICONS[p.icon] ?? ''}</div><span class="pc-from mono">${t('pr.from')} ${money(from, cur)}</span></div>
      <h3>${esc(loc(p.name, lang))}</h3>
      <p>${esc(loc(p.desc, lang))}</p>
      <div class="pc-variants">${vis.map(v => `<button class="pc-variant ${v.id === chosen[p.id] ? 'on' : ''}" data-v="${v.id}"><span>${esc(loc(v.label, lang))}</span><b class="count-price" data-to="${v.price}">${money(animate ? 0 : v.price, cur)}</b></button>`).join('')}</div>
      ${extra}
      <button class="btn gold pc-add"><span>${t('cart.add')}</span></button>
    </article>`;
  }).join('');

  grid.querySelectorAll<HTMLElement>('.price-card').forEach(card => {
    const id = card.dataset.id!, p = list.products.find(x => x.id === id)!;
    card.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('input, .pc-add, label')) select(id, true); });
    card.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === card) select(id, true); });
    card.querySelectorAll<HTMLButtonElement>('.pc-variant').forEach(b => b.addEventListener('click', () => {
      chosen[id] = b.dataset.v!; Sound.tick();
      card.querySelectorAll('.pc-variant').forEach(x => x.classList.toggle('on', x === b));
      gsap.fromTo(b, { scale: .96 }, { scale: 1, duration: .4, ease: 'back.out(3)' });
      select(id, false);
    }));
    const input = card.querySelector<HTMLInputElement>('.pc-custom input');
    input?.addEventListener('focus', () => select(id, false));
    let timer = 0;
    input?.addEventListener('input', () => {
      typed[id] = input.value; clearTimeout(timer);
      timer = window.setTimeout(() => { if (selected === id) { viewer?.setText(input.value.toUpperCase()); Sound.tick(); } }, 140);
    });
    const file = card.querySelector<HTMLInputElement>('.pc-file input');
    file?.addEventListener('change', async () => {
      const f = file.files?.[0]; if (!f || !viewer) return;
      select(id, false);
      try {
        const info = await viewer.loadStl(f);
        const out = card.querySelector<HTMLElement>('.pc-stl')!;
        out.hidden = false; out.textContent = `${f.name} · ${info.x.toFixed(0)} × ${info.y.toFixed(0)} × ${info.z.toFixed(0)} mm`;
        Sound.pop();
      } catch { toast(t('stl.bad')); }
    });
    card.querySelector<HTMLButtonElement>('.pc-add')!.addEventListener('click', e => {
      if (p.custom === 'text' && !input?.value.trim()) { toast(t('cart.needText')); input?.focus(); gsap.fromTo(input!, { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1, .3)' }); return; }
      addToCart(id, chosen[id], input?.value ?? '', e.currentTarget as HTMLElement);
    });
    // light follows the pointer + soft 3D tilt
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', `${x * 100}%`); card.style.setProperty('--my', `${y * 100}%`);
      gsap.to(card, { rotateY: (x - .5) * 6, rotateX: -(y - .5) * 6, transformPerspective: 900, duration: .4 });
    });
    card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: .8, ease: 'elastic.out(1, .5)' }));
  });

  if (animate) {
    gsap.fromTo(grid.querySelectorAll('.price-card'), { y: 60, opacity: 0, rotateX: -14, transformPerspective: 900 },
      { y: 0, opacity: 1, rotateX: 0, duration: .9, stagger: .08, ease: 'expo.out', onStart: countUp });
  }
  select(selected, false);
}

function countUp() {
  document.querySelectorAll<HTMLElement>('#shopList .count-price').forEach((el, i) => {
    const o = { v: 0 }, to = Number(el.dataset.to);
    gsap.to(o, { v: to, duration: 1.2, delay: .2 + i * .04, ease: 'power3.out', onUpdate: () => { el.textContent = money(Math.round(o.v * 100) / 100, list.currency); }, onComplete: () => { el.textContent = money(to, list.currency); } });
  });
}

function select(id: string, sound: boolean) {
  const p = list.products.find(x => x.id === id); if (!p) return;
  const changed = id !== selected;
  selected = id;
  document.querySelectorAll('#shopList .price-card').forEach(c => c.classList.toggle('sel', (c as HTMLElement).dataset.id === id));
  if (sound && changed) Sound.tick();
  $('#vwName').textContent = loc(p.name, getLang());
  if (viewer) {
    const v = p.variants.find(x => x.id === chosen[id]);
    if (catOf(p) === 'fidget') viewer.setPack(Number(v?.id.match(/\d+/)?.[0] ?? 2));
    viewer.show(modelOf(p));
    if (viewer.hasText && typed[id]) viewer.setText(typed[id].toUpperCase());
    viewer.setColour(isColourVariant(v));
  }
  syncHud();
}

function syncHud() {
  const p = list?.products.find(x => x.id === selected);
  const litho = !!p && catOf(p) === 'lithophanes';
  const hasBoth = !!p && p.variants.some(v => v.visible && isColourVariant(v)) && p.variants.some(v => v.visible && !isColourVariant(v));
  $('#vwLitho').hidden = !litho;
  $('#vwModes').hidden = !(litho && hasBoth);
  const colour = isColourVariant(p?.variants.find(x => x.id === chosen[p.id]));
  document.querySelectorAll<HTMLElement>('[data-vw-colour]').forEach(b => b.classList.toggle('on', (b.dataset.vwColour === '1') === colour));
  $('#vwLight').setAttribute('aria-pressed', String(viewer?.lightOn ?? true));
  if (p) $('#vwName').textContent = loc(p.name, getLang());
}
