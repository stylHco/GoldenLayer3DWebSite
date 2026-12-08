import gsap from 'gsap';
import { t, getLang, onLang } from '../i18n';
import { money, loc, findVariant, ICONS } from '../pricing';
import { type Catalog, pictureHtml } from '../catalog';
import { instagramUrl, instagramLabel } from '../config';
import { Sound } from './sound';
import { toast } from './toast';

// Same idea as the QuickStorefront CartService: cart lives in the browser,
// the order is handed to Instagram (or e-mail / WhatsApp) as a ready message.
export interface CartItem { key: string; productId: string; variantId: string; custom: string; quantity: number }
const STORE = 'goldenlayer-showcase-cart';

let items: CartItem[] = read();
type Shop = Pick<Catalog, 'currency' | 'settings' | 'products'>;
let prices: Shop;
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;

function read(): CartItem[] { try { return JSON.parse(localStorage.getItem(STORE) ?? '[]'); } catch { return []; } }
function write() { try { localStorage.setItem(STORE, JSON.stringify(items)); } catch { /* private mode */ } }

type Via = 'instagram' | 'whatsapp' | 'email';
type Ship = 'delivery' | 'pickup';
const remembered = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const remember = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
let via: Via = (['instagram', 'whatsapp', 'email'].includes(remembered('gl-co-via')) ? remembered('gl-co-via') : 'instagram') as Via;
let ship: Ship = remembered('gl-co-ship') === 'pickup' ? 'pickup' : 'delivery';

function syncChoices() {
  document.querySelectorAll<HTMLButtonElement>('[data-co-via]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.coVia === via)));
  document.querySelectorAll<HTMLButtonElement>('[data-co-ship]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.coShip === ship)));
  $('#orderSendLabel').textContent = t(via === 'instagram' ? 'co.sendIg' : via === 'whatsapp' ? 'co.sendWa' : 'co.sendMail');
  $('#cartNote').textContent = t(via === 'instagram' ? 'cart.note' : 'co.noteOther');
}

const line = (i: CartItem) => findVariant(prices, i.productId, i.variantId);
const count = () => items.reduce((n, i) => n + i.quantity, 0);
const total = () => items.reduce((n, i) => n + (line(i)?.v.price ?? 0) * i.quantity, 0);

export function initCart(list: Shop) {
  prices = list;
  items = items.filter(i => line(i));       // drop products that no longer exist
  $('#cartBtn').addEventListener('click', open);
  $('#cartBar').addEventListener('click', open);
  $('#cartClose').addEventListener('click', close);
  $('#cartScrim').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  const terms = $<HTMLInputElement>('#cartTerms');
  terms.addEventListener('change', () => { syncButtons(); Sound.click(); });
  // checkout choices (remembered for next time)
  $('[data-co-via="whatsapp"]').hidden = !prices.settings.whatsapp;
  if (via === 'whatsapp' && !prices.settings.whatsapp) via = 'instagram';
  const name = $<HTMLInputElement>('#coName');
  name.value = remembered('gl-co-name');
  name.addEventListener('change', () => remember('gl-co-name', name.value.trim()));
  document.querySelectorAll<HTMLButtonElement>('[data-co-via]').forEach(b => b.addEventListener('click', () => { via = b.dataset.coVia as Via; remember('gl-co-via', via); syncChoices(); Sound.click(); }));
  document.querySelectorAll<HTMLButtonElement>('[data-co-ship]').forEach(b => b.addEventListener('click', () => { ship = b.dataset.coShip as Ship; remember('gl-co-ship', ship); syncChoices(); Sound.click(); }));
  $('#orderSend').addEventListener('click', () => (via === 'instagram' ? orderInstagram : via === 'whatsapp' ? orderWhatsApp : orderMail)());
  syncChoices();
  onLang(() => { render(false); syncChoices(); });
  render(false);
  updateBadge(false);
}

export function addToCart(productId: string, variantId: string, custom: string, from?: HTMLElement) {
  const found = findVariant(prices, productId, variantId);
  if (!found) return;
  const key = [productId, found.v.id, custom.trim().toUpperCase()].join('|');
  const ex = items.find(i => i.key === key);
  if (ex) ex.quantity++; else items.push({ key, productId, variantId: found.v.id, custom: custom.trim(), quantity: 1 });
  write();
  Sound.pop();
  if (from) flyToCart(from, found.p.icon); else updateBadge(true);
  toast(`${t('cart.added')} · ${loc(found.p.name, getLang())}`);
  render(false);
}

// ── the add-to-cart flight: an icon arcs from the button into the cart ──
function flyToCart(from: HTMLElement, icon: string) {
  const a = from.getBoundingClientRect(), b = $('#cartBtn').getBoundingClientRect();
  const fly = document.createElement('div');
  fly.className = 'fly'; fly.innerHTML = ICONS[icon] ?? ICONS.keychain;
  document.body.appendChild(fly);
  const x0 = a.left + a.width / 2 - 22, y0 = a.top + a.height / 2 - 22, x1 = b.left + b.width / 2 - 22, y1 = b.top + b.height / 2 - 22;
  const peak = Math.min(y0, y1) - 160;
  const o = { t: 0 };
  gsap.fromTo(fly, { scale: .4, rotate: -30 }, { scale: 1, rotate: 0, duration: .3, ease: 'back.out(3)' });
  gsap.to(o, {
    t: 1, duration: .85, ease: 'power2.inOut',
    onUpdate() {
      const k = o.t, x = x0 + (x1 - x0) * k, y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * peak + k * k * y1;
      fly.style.transform = `translate(${x}px, ${y}px) rotate(${k * 360}deg) scale(${1 - k * .55})`;
    },
    onComplete() { fly.remove(); updateBadge(true); Sound.tick(); }
  });
}

function updateBadge(animate: boolean) {
  const c = count(), badge = $('#cartCount');
  badge.textContent = String(c);
  badge.classList.toggle('show', c > 0);
  if (animate) { const btn = $('#cartBtn'); btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); }
  // the sticky "2 items · €19 — View cart" bar at the bottom of the screen
  const bar = $('#cartBar');
  bar.classList.toggle('show', c > 0);
  const form = new Intl.PluralRules(getLang()).select(c);
  $('#cartBarCount').textContent = `${c} ${t(form === 'one' ? 'cart.item' : form === 'many' ? 'cart.itemsMany' : 'cart.items')}`;
  $('#cartBarTotal').textContent = money(total(), prices.currency);
  if (animate && c > 0) gsap.fromTo(bar, { y: 8 }, { y: 0, duration: .5, ease: 'back.out(3)' });
}

function open() {
  if ($('#cart').classList.contains('open')) return;
  $('#cart').classList.add('open'); $('#cart').setAttribute('aria-hidden', 'false'); $('#cartScrim').classList.add('open');
  Sound.whoosh(true);
  document.documentElement.classList.add('cart-open');
  render(true);
}
function close() {
  if (!$('#cart').classList.contains('open')) return;
  $('#cart').classList.remove('open'); $('#cart').setAttribute('aria-hidden', 'true'); $('#cartScrim').classList.remove('open');
  document.documentElement.classList.remove('cart-open');
  Sound.whoosh(false);
}
export const openCart = open;

function render(stagger: boolean) {
  const body = $('#cartBody'), lang = getLang(), cur = prices.currency;
  $('#cartFoot').classList.toggle('empty', items.length === 0);
  if (!items.length) {
    body.innerHTML = `<div class="cart-empty"><div class="mini-printer"></div><p>${t('cart.empty')}</p><a class="btn ghost" href="${import.meta.env.BASE_URL}shop/" id="emptyCta">${t('cart.emptyCta')}</a></div>`;
    // already on the shop page: just close the drawer
    body.querySelector('#emptyCta')?.addEventListener('click', e => { if (document.getElementById('shop')) { e.preventDefault(); close(); } });
  } else {
    body.innerHTML = items.map(i => {
      const f = line(i)!;
      const custom = f.p.custom === 'text' && i.custom ? `<div class="ci-custom">“${esc(i.custom)}”</div>` : f.p.custom === 'photo' ? `<div class="ci-meta">📷 ${t('cart.photoNote')}</div>` : f.p.custom === 'file' ? `<div class="ci-meta">✉ ${t('cart.fileNote')}</div>` : '';
      return `<div class="cart-item" data-key="${esc(i.key)}">
        <div class="ci-icon">${pictureHtml(f.p, 'ci-pic')}</div>
        <div><div class="ci-name">${esc(loc(f.p.name, lang))}</div><div class="ci-meta">${esc(loc(f.v.label, lang))}</div>${custom}</div>
        <div class="ci-right"><b class="ci-price">${money(f.v.price * i.quantity, cur)}</b>
          <div class="qty"><button data-q="-1" aria-label="−">−</button><span>${i.quantity}</span><button data-q="1" aria-label="+">+</button></div>
          <button class="ci-remove">${t('cart.remove')}</button></div>
      </div>`;
    }).join('');
    body.querySelectorAll<HTMLElement>('.cart-item').forEach(row => {
      const key = row.dataset.key!;
      row.querySelectorAll<HTMLButtonElement>('[data-q]').forEach(b => b.addEventListener('click', () => setQty(key, Number(b.dataset.q), row)));
      row.querySelector('.ci-remove')!.addEventListener('click', () => remove(key, row));
    });
    if (stagger) gsap.from(body.querySelectorAll('.cart-item'), { x: 60, opacity: 0, duration: .6, stagger: .07, ease: 'expo.out', delay: .15 });
  }
  animateTotal();
  syncButtons();
  updateBadge(false);
}

function setQty(key: string, d: number, row: HTMLElement) {
  const it = items.find(i => i.key === key); if (!it) return;
  if (it.quantity + d < 1) { remove(key, row); return; }
  it.quantity += d; write();
  Sound.tick();
  const span = row.querySelector('.qty span')!;
  gsap.fromTo(span, { y: d > 0 ? 10 : -10, opacity: 0 }, { y: 0, opacity: 1, duration: .35, ease: 'back.out(3)' });
  span.textContent = String(it.quantity);
  const f = line(it)!;
  row.querySelector('.ci-price')!.textContent = money(f.v.price * it.quantity, prices.currency);
  animateTotal(); updateBadge(true);
}

function remove(key: string, row: HTMLElement) {
  Sound.remove();
  gsap.to(row, { x: 80, opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, duration: .45, ease: 'power3.in', onComplete: () => {
    items = items.filter(i => i.key !== key); write(); render(false);
  } });
}

let shownTotal = 0;
function animateTotal() {
  const o = { v: shownTotal }, to = total(), el = $('#cartTotal');
  gsap.to(o, { v: to, duration: .6, ease: 'power2.out', onUpdate: () => { el.textContent = `${prices.currency}${o.v.toFixed(2)}`; } });
  shownTotal = to;
}

function syncButtons() {
  const ok = $<HTMLInputElement>('#cartTerms').checked && items.length > 0;
  $<HTMLButtonElement>('#orderSend').disabled = !ok;
}

// ── order message (English, so the studio always reads the same format) ──
function message() {
  const cur = prices.currency;
  const lines = items.map((i, n) => {
    const f = line(i)!;
    const extra = f.p.custom === 'text' && i.custom ? `\n   Text: "${i.custom}"` : f.p.custom === 'photo' ? '\n   Photo: I will send it in this chat' : f.p.custom === 'file' ? '\n   STL file: I will send it by e-mail' : '';
    return `${n + 1}. ${f.p.name.en} — ${f.v.label.en}\n   Qty ${i.quantity} · ${money(f.v.price * i.quantity, cur)}${extra}`;
  });
  const who = $<HTMLInputElement>('#coName').value.trim();
  return [`Hello GoldenLayer!${who ? ` I'm ${who}.` : ''} I would like to order:`, '', ...lines, '', `Estimated total: ${cur}${total().toFixed(2)}`,
    `Getting it: ${ship === 'pickup' ? 'I will pick it up' : 'delivery, please'}`, '',
    'I understand the items are PLA and should be kept away from hot cars and strong summer sun.',
    'Please let me know the next steps for delivery and payment. Thank you!'].join('\n');
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* fallback below */ }
  const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
}

function success(text: string) {
  const s = $('#cartStatus'); s.textContent = text;
  gsap.fromTo(s, { y: 12, opacity: 0, scale: .96 }, { y: 0, opacity: 1, scale: 1, duration: .5, ease: 'back.out(2)' });
  Sound.coin();
  confetti($('#orderSend'));
}

async function orderInstagram() {
  const msg = message();
  window.open(instagramUrl(prices.settings.instagram), '_blank', 'noopener,noreferrer');
  await copy(msg);
  success(t('cart.copied') + ` → ${instagramLabel(prices.settings.instagram)}`);
}
function orderMail() {
  const subject = encodeURIComponent('Order · GoldenLayer');
  location.href = `mailto:${prices.settings.email}?subject=${subject}&body=${encodeURIComponent(message())}`;
  success(t('cart.mailOpened'));
}
function orderWhatsApp() {
  const n = prices.settings.whatsapp.replace(/[^0-9]/g, '');
  window.open(`https://wa.me/${n}?text=${encodeURIComponent(message())}`, '_blank', 'noopener,noreferrer');
  success('WhatsApp ✓');
}

function confetti(from: HTMLElement) {
  const r = from.getBoundingClientRect();
  for (let i = 0; i < 26; i++) {
    const d = document.createElement('i');
    d.style.cssText = `position:fixed;z-index:99;left:${r.left + r.width / 2}px;top:${r.top}px;width:7px;height:11px;border-radius:2px;pointer-events:none;background:${['#d7ad67', '#f0cf8e', '#d62976', '#fa7e1e', '#4f5bd5'][i % 5]}`;
    document.body.appendChild(d);
    gsap.to(d, { x: (Math.random() - .5) * 320, y: -80 - Math.random() * 220, rotate: Math.random() * 720, duration: .7, ease: 'power2.out' });
    gsap.to(d, { y: '+=320', opacity: 0, duration: 1, delay: .7, ease: 'power1.in', onComplete: () => d.remove() });
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export { esc };
