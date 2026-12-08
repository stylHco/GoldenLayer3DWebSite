import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { applyI18n, setLang, onLang, t, type Lang } from './i18n';
import { ICONS } from './pricing';
import { loadCatalog } from './catalog';
import { instagramUrl, instagramLabel } from './config';
import { initCart, addToCart } from './ui/cart';
import { initShop } from './ui/shop';
import { initHome } from './ui/home';
import { initProduct } from './ui/product';
import { initStlForm } from './ui/stl-form';
import { Sound } from './ui/sound';
import { toast } from './ui/toast';

gsap.registerPlugin(ScrollTrigger);
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PAGE = document.body.dataset.page ?? 'home';
// the printer loader plays once per visit; later pages appear straight away (with a page transition)
const QUICK = document.documentElement.classList.contains('quick');
try { sessionStorage.setItem('gl-visited', '1'); } catch { /* ignore */ }

// links shared before the site had separate pages (/#coasters …) still land on the right page
const OLD: Record<string, string> = { keychains: 'keychains', 'custom-keychains': 'keychains', lithophanes: 'lithophanes', coasters: 'coasters', bookmarks: 'bookmarks', fidget: 'fidget', 'custom-stl': 'custom-stl', shop: 'shop' };
const oldHash = location.hash.slice(1);
if (PAGE === 'home' && OLD[oldHash]) location.replace(`${import.meta.env.BASE_URL}${OLD[oldHash]}/`);

if (!QUICK) document.body.classList.add('loading');
$('#year').textContent = String(new Date().getFullYear());
applyI18n();
$$('[data-icon]').forEach(el => { el.innerHTML = ICONS[el.dataset.icon!] ?? ''; });

// the current page is highlighted in the header and the phone menu
const here = location.pathname.replace(/index\.html$/, '');
$$<HTMLAnchorElement>('.nav a, .menu-links a').forEach(a => {
  const on = new URL(a.href).pathname === here;
  a.classList.toggle('active', on);
  if (on) a.setAttribute('aria-current', 'page');
});

// ───────────────── smooth scrolling (Lenis, like the Dino Museum) ─────────────────
const lenis = new Lenis({ lerp: .085, wheelMultiplier: .9, smoothWheel: !REDUCED });
if (!QUICK) lenis.stop();
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(time => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
// the page behind the open cart stays put (the cart list itself scrolls natively: data-lenis-prevent)
let cartWasOpen = false;
new MutationObserver(() => {
  const open = document.documentElement.classList.contains('cart-open');
  if (open === cartWasOpen) return;
  cartWasOpen = open;
  if (open) lenis.stop();
  else if (!document.documentElement.classList.contains('menu-open') && !document.body.classList.contains('loading')) lenis.start();
}).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
$$<HTMLAnchorElement>('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href')!;
  if (id.length < 2) return;
  e.preventDefault(); lenis.scrollTo(id === '#top' ? 0 : id, { duration: 1.6 });
}));

// ───────────────── loader: the little printer ─────────────────
const loader = { p: 0, target: 0 };
if (QUICK) $('#loader').classList.add('done');
const p2Print = $('.p2-print'), p2Gantry = $('#p2Gantry'), p2Head = $('#p2Head');
const loaderTick = () => {
  if (QUICK) return;
  loader.p += (loader.target - loader.p) * .08;
  const p = loader.p, layer = Math.round(p * 240);
  p2Print.style.clipPath = `inset(${100 - p * 100}% 0 0 0)`;
  p2Gantry.style.bottom = `${34 + p * 150}px`;
  p2Head.style.left = `${(Math.sin(layer * 1.7) * .5 + .5) * 170}px`;
  $('#loaderCount').textContent = String(Math.round(p * 100));
  $('#loaderLayer').textContent = `${t('loader.layer')} ${layer} / 240`;
};
gsap.ticker.add(loaderTick);
const minTime = new Promise(r => setTimeout(r, QUICK ? 0 : REDUCED ? 300 : 2200));
let tasks = 0, doneTasks = 0;
const track = <T>(p: Promise<T>) => { tasks++; return p.finally(() => { doneTasks++; loader.target = Math.min(.95, doneTasks / tasks); }); };
gsap.to(loader, { target: .35, duration: 1.6, ease: 'power1.out' });

// ───────────────── phone menu ─────────────────
const menu = $('#menu'), menuBtn = $<HTMLButtonElement>('#menuBtn');
const setMenu = (open: boolean) => {
  menu.classList.toggle('open', open); menu.setAttribute('aria-hidden', String(!open));
  menuBtn.setAttribute('aria-expanded', String(open)); document.documentElement.classList.toggle('menu-open', open);
  if (open) lenis.stop(); else lenis.start();
  $('#header').classList.remove('hide');
};
menuBtn.addEventListener('click', () => { setMenu(!menu.classList.contains('open')); Sound.click(); });
$$('#menu a').forEach(a => a.addEventListener('click', () => setMenu(false), { capture: true }));
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

// ───────────────── header: language + theme dropdowns, sound ─────────────────
type ThemePref = 'light' | 'dark' | 'system';
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
let themePref: ThemePref = 'system';
try { themePref = (localStorage.getItem('gl-theme') as ThemePref) || 'system'; } catch { /* ignore */ }
if (!['light', 'dark', 'system'].includes(themePref)) themePref = 'system';
const resolvedTheme = () => themePref === 'system' ? (darkMQ.matches ? 'dark' : 'light') : themePref;

function showThemePref() {
  $$('[data-pref="theme"] .pref-now').forEach(el => { el.hidden = el.dataset.now !== themePref; });
  $$('[data-theme-pick]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.themePick === themePref)));
}
/** paints the theme; from a click it grows as a circle out of the pointer */
function paintTheme(origin?: { x: number; y: number }) {
  const next = resolvedTheme();
  if (document.documentElement.dataset.theme === next) return;
  const apply = () => {
    document.documentElement.dataset.theme = next;
    document.dispatchEvent(new Event('gl:theme'));
    $('meta[name="theme-color"]').setAttribute('content', next === 'dark' ? '#141210' : '#f6f2e9');
  };
  Sound.themeFlip();
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!origin || !doc.startViewTransition || REDUCED) { apply(); return; }
  const { x, y } = origin;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  doc.startViewTransition(apply).ready.then(() => {
    document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' });
  });
}
darkMQ.addEventListener('change', () => { if (themePref === 'system') paintTheme(); });
showThemePref();

// the two dropdowns: open/close, arrow keys, Esc, outside click
const prefs = $$('.pref');
const closePrefs = (except?: HTMLElement) => prefs.forEach(p => {
  if (p === except) return;
  $('.pref-menu', p).hidden = true;
  $('.pref-btn', p).setAttribute('aria-expanded', 'false');
});
prefs.forEach(p => {
  const btn = $<HTMLButtonElement>('.pref-btn', p), list = $('.pref-menu', p);
  const items = () => $$<HTMLButtonElement>('[role="menuitemradio"]', list);
  btn.addEventListener('click', () => {
    const open = list.hidden;
    closePrefs(p);
    list.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    if (open) (items().find(i => i.getAttribute('aria-checked') === 'true') ?? items()[0]).focus({ preventScroll: true });
    Sound.click();
  });
  list.addEventListener('keydown', e => {
    const all = items(), i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') { closePrefs(); if (e.key === 'Escape') btn.focus(); }
  });
});
document.addEventListener('click', e => { if (!(e.target as Element).closest('.pref')) closePrefs(); });

$$<HTMLButtonElement>('[data-lang]').forEach(b => b.addEventListener('click', () => {
  setLang(b.dataset.lang as Lang); Sound.click(); closePrefs(); ScrollTrigger.refresh();
}));
$$<HTMLButtonElement>('[data-theme-pick]').forEach(b => b.addEventListener('click', e => {
  themePref = b.dataset.themePick as ThemePref;
  try { localStorage.setItem('gl-theme', themePref); } catch { /* ignore */ }
  showThemePref(); closePrefs();
  const r = $('[data-pref="theme"] .pref-btn').getBoundingClientRect();
  const m = e as MouseEvent;
  paintTheme(m.detail ? { x: m.clientX, y: m.clientY } : { x: r.left + r.width / 2, y: r.top + r.height / 2 });
}));

const soundBtns = $$<HTMLButtonElement>('.sound-toggle');
const showSound = () => soundBtns.forEach(b => b.setAttribute('aria-pressed', String(Sound.enabled)));
soundBtns.forEach(b => b.addEventListener('click', () => { Sound.setEnabled(!Sound.enabled); showSound(); }));
showSound();

let lastY = 0;
lenis.on('scroll', ({ scroll }: { scroll: number }) => {
  const h = $('#header');
  h.classList.toggle('scrolled', scroll > 40);
  h.classList.toggle('hide', scroll > lastY + 4 && scroll > 400 && !document.documentElement.classList.contains('cart-open'));
  if (scroll < lastY - 4) h.classList.remove('hide');
  lastY = scroll;
});

// magnetic buttons + spotlight
$$('.btn, .magnetic').forEach(el => {
  el.addEventListener('pointermove', e => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`);
    if (el.classList.contains('magnetic') && !REDUCED) gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * .18, y: (e.clientY - r.top - r.height / 2) * .25, duration: .4 });
  });
  el.addEventListener('pointerleave', () => { if (el.classList.contains('magnetic')) gsap.to(el, { x: 0, y: 0, duration: .8, ease: 'elastic.out(1, .4)' }); });
});

// ───────────────── data: prices, contact links, cart ─────────────────
const pricesP = track(loadCatalog());
pricesP.then(list => {
  const s = list.settings;
  $$<HTMLAnchorElement>('.ig-link').forEach(a => { a.href = instagramUrl(s.instagram); });
  $$('.ig-handle').forEach(el => { el.textContent = instagramLabel(s.instagram); });
  $$<HTMLAnchorElement>('.mail-link').forEach(a => { a.href = `mailto:${s.email}`; });
  $$('.mail-addr').forEach(el => { el.textContent = s.email; });
  const wa = s.whatsapp.replace(/[^0-9]/g, '');
  $$<HTMLAnchorElement>('.wa-link').forEach(a => { a.hidden = !wa; if (wa) a.href = `https://wa.me/${wa}`; });
  initCart(list);
  initShop(list);
  initHome(list);
  initProduct(list);
  initStlForm(list);
});

$$<HTMLButtonElement>('.add-btn').forEach(b => b.addEventListener('click', async () => {
  await pricesP;
  const src = b.dataset.customFrom ? $<HTMLInputElement>('#' + b.dataset.customFrom) : null;
  if (src && !src.value.trim()) { toast(t('cart.needText')); src.focus(); return; }
  addToCart(b.dataset.add!, b.dataset.variant!, src?.value ?? '', b);
}));

// ───────────────── 3D: loaded lazily so the page paints instantly ─────────────────
const needs3D = !!$('[data-chapter]') || !!$('#viewer');
const threeP = needs3D ? track(import('./scenes').then(m => m.initScenes(lenis))) : Promise.resolve();

// ───────────────── step text reveal (Apple-style fade/slide on scroll) ─────────────────
$$('.step').forEach(step => {
  const kids = [...step.children];
  if (REDUCED) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: step, start: 'top 85%', end: 'bottom 15%', scrub: .6 } });
  tl.fromTo(kids, { y: 80, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: .06, duration: .35, ease: 'power2.out' })
    .to({}, { duration: .3 })
    .to(kids, { y: -60, opacity: 0, stagger: .04, duration: .3, ease: 'power2.in' });
});


// ───────────────── care note: the sun rises, Spikey sweats and starts to melt… then the parasol opens and he cools down, happy ─────────────────
const thermo = { v: 22 };
const setT = () => { $('#thermoVal').textContent = Math.round(thermo.v) + '°'; };
const HOT_GREEN = '#b9c23a', GREEN = '#5abd3c';
if (!$('.sun-scene')) { /* no care note on this page */ } else if (REDUCED) {
  gsap.set('.parasol .canopy', { scaleX: 1, scaleY: 1 }); gsap.set(['.shade', '.sp-shades', '.sp-cool'], { opacity: 1, scale: 1 });
} else {
  gsap.set('.sp-drips path', { scaleY: 0, transformOrigin: '50% 0%' });
  gsap.set('.parasol .canopy', { scaleX: .06, scaleY: .5, transformOrigin: '50% 8%' });
  gsap.timeline({ scrollTrigger: { trigger: '.sun-scene', start: 'top 90%', end: 'bottom 55%', scrub: 1 } })
    // 1 · it gets hot
    .fromTo('.sun-ball', { top: '78%' }, { top: '6%', duration: .45, ease: 'none' }, 0)
    .fromTo('.sun-scene', { '--heat': 0 }, { '--heat': 1, duration: .45 }, 0)
    .to('.sun-rays', { opacity: 1, duration: .3 }, .1)
    .fromTo('.thermo-fill', { height: '14%' }, { height: '84%', duration: .45, ease: 'none' }, 0)
    .fromTo(thermo, { v: 22 }, { v: 61, duration: .45, ease: 'none', onUpdate: setT }, 0)
    .to('.sp-sweat path', { opacity: 1, stagger: .03, duration: .08 }, .14)
    .to('.sp-sweat path', { y: 14, duration: .3, ease: 'none' }, .16)
    .to('.sp-mouth-happy', { opacity: 0, duration: .05 }, .2).to('.sp-mouth-hot', { opacity: 1, duration: .05 }, .2)
    .to('.sp-eyes ellipse', { scaleY: .45, transformOrigin: '50% 50%', duration: .08 }, .22)
    .to('.spikey', { '--sp-green': HOT_GREEN, duration: .25 }, .2)
    .to('.sp-body', { scaleY: .86, scaleX: 1.08, skewX: -5, transformOrigin: '50% 96%', duration: .2, ease: 'power1.in' }, .28)
    .to('.sp-arm-l', { rotation: -18, transformOrigin: '100% 100%', duration: .2 }, .28)
    .to('.sp-arm-r', { rotation: 16, transformOrigin: '0% 100%', duration: .2 }, .28)
    .to('.sp-drips .dr1', { scaleY: 3.4, duration: .16 }, .3).to('.sp-drips .dr2', { scaleY: 5, duration: .16 }, .33).to('.sp-drips .dr3', { scaleY: 2.6, duration: .16 }, .36)
    .to('.sp-hot', { opacity: 1, scale: 1, duration: .06, ease: 'back.out(2)' }, .32)
    // 2 · the parasol opens
    .to('.parasol .canopy', { scaleX: 1, scaleY: 1, duration: .12, ease: 'back.out(1.5)' }, .5)
    .to('.shade', { opacity: 1, duration: .1 }, .55)
    .to('.sun-rays', { opacity: .3, duration: .15 }, .55)
    .to('.sp-hot', { opacity: 0, scale: .6, duration: .05 }, .55)
    // 3 · cool and happy again
    .to('.thermo-fill', { height: '15%', duration: .2 }, .6)
    .to(thermo, { v: 23, duration: .2, onUpdate: setT }, .6)
    .to('.sp-drips path', { scaleY: 0, duration: .12 }, .6)
    .to('.sp-body', { scaleY: 1, scaleX: 1, skewX: 0, duration: .16, ease: 'back.out(2)' }, .62)
    .to(['.sp-arm-l', '.sp-arm-r'], { rotation: 0, duration: .14, ease: 'back.out(2)' }, .62)
    .to('.spikey', { '--sp-green': GREEN, duration: .15 }, .62)
    .to('.sp-sweat path', { opacity: 0, duration: .06 }, .62)
    .to('.sp-eyes ellipse', { scaleY: 1, duration: .06 }, .68)
    .to('.sp-mouth-hot', { opacity: 0, duration: .04 }, .7).to('.sp-mouth-happy', { opacity: 1, duration: .04 }, .7)
    .fromTo('.sp-shades', { y: -60, opacity: 0 }, { y: 0, opacity: 1, duration: .1, ease: 'back.out(2)' }, .74)
    .to('.sp-cool', { opacity: 1, scale: 1, duration: .06, ease: 'back.out(2)' }, .78)
    .fromTo('.sparkle', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, stagger: .04, duration: .08, ease: 'back.out(3)' }, .82);
}
const reveal = (sel: string, trigger: string, vars: gsap.TweenVars, start = 'top 80%') => {
  if (REDUCED || !$(sel) || !$(trigger)) return;
  gsap.from(sel, { ...vars, scrollTrigger: { trigger, start } });
};
if (!REDUCED && $('#catGrid')) {
  ScrollTrigger.batch('.b-cat', { start: 'top 92%', once: true, onEnter: els => gsap.fromTo(els, { y: 40, opacity: 0, scale: .9 }, { y: 0, opacity: 1, scale: 1, stagger: .07, duration: .7, ease: 'back.out(1.8)' }) });
  reveal('.b-pers-card', '.b-pers', { y: 60, opacity: 0, rotate: -2, duration: 1, ease: 'expo.out' }, 'top 85%');
  reveal('.b-story-card', '.b-story', { y: 60, opacity: 0, duration: 1, ease: 'expo.out' }, 'top 90%');
}
reveal('.col-card', '.col-grid', { y: 90, opacity: 0, rotateX: -18, transformPerspective: 900, stagger: .08, duration: 1.1, ease: 'expo.out' }, 'top 85%');
reveal('.collections .section-head > *', '.collections', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out' }, 'top 75%');
reveal('.nc-link > :not(.nc-icon)', '.next-chapter', { y: 60, opacity: 0, stagger: .08, duration: 1.1, ease: 'expo.out' }, 'top 85%');
reveal('.not-found > *', '.not-found', { y: 40, opacity: 0, stagger: .1, duration: 1.1, ease: 'expo.out' }, 'top bottom');
if (!REDUCED && $('.sun-copy')) {
  gsap.from('.sun-copy > *', { y: 50, opacity: 0, stagger: .1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.sun-copy', start: 'top 75%' } });
}
if (!REDUCED && $('.contact-cards')) {
  gsap.from('.contact-card', { y: 80, opacity: 0, rotate: 3, stagger: .12, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.contact-cards', start: 'top 85%' } });
  gsap.from('#contact .section-head > *', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '#contact', start: 'top 75%' } });
}
reveal('.care-col li', '.care', { x: -20, opacity: 0, stagger: .06, duration: .7, ease: 'expo.out' }, 'top 85%');

// collection cards + next-chapter link: light follows the pointer, soft 3D tilt
$$('.col-card, .nc-link').forEach(card => {
  card.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--mx', `${x * 100}%`); card.style.setProperty('--my', `${y * 100}%`);
    if (!REDUCED && card.classList.contains('col-card')) gsap.to(card, { rotateY: (x - .5) * 8, rotateX: -(y - .5) * 8, transformPerspective: 900, duration: .4 });
  });
  card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: .8, ease: 'elastic.out(1, .5)' }));
  card.addEventListener('click', () => Sound.click());
});

// ───────────────── hero entrance (decode letters + count up) ─────────────────
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ΑΒΓΔΣΩЖЯ';
function decode(el: HTMLElement, dur = 1100) {
  const final = el.textContent ?? '';
  const start = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / dur);
    const n = Math.floor(k * final.length);
    el.textContent = final.slice(0, n) + [...final.slice(n)].map(c => c === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0]).join('');
    if (k < 1) requestAnimationFrame(step); else el.textContent = final;
  };
  requestAnimationFrame(step);
}
function heroIn() {
  if (REDUCED) { $$('.count').forEach(el => { el.textContent = el.dataset.to!; }); return; }
  gsap.from('.site-header', { y: -80, opacity: 0, duration: 1, ease: 'expo.out' });
  if ($('.b-hero')) {
    gsap.from('.b-hero', { y: 40, scale: .94, opacity: 0, duration: .9, ease: 'back.out(1.6)' });
    gsap.from('.b-hero-pic', { y: -260, rotate: -25, duration: 1.1, delay: .25, ease: 'bounce.out' });
    gsap.fromTo('.b-gifts .b-chip', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: .06, delay: .45, ease: 'back.out(2)', clearProps: 'transform,opacity' });
  }
  if (!$('.hero')) return;
  $$('.decode').forEach((el, i) => setTimeout(() => decode(el), i * 250));
  gsap.from('.hero-copy .eyebrow, .hero-copy .lead, .hero-copy .actions, .hero-stats > div, .scroll-cue', { y: 40, opacity: 0, duration: 1.2, stagger: .08, ease: 'expo.out', delay: .2 });
  $$('.count').forEach(el => {
    const to = Number(el.dataset.to), o = { v: 0 };
    gsap.to(o, { v: to, duration: 2, delay: .5, ease: 'power3.out', onUpdate: () => { el.textContent = to % 1 ? o.v.toFixed(2) : String(Math.round(o.v)); } });
  });
}
onLang(() => { /* re-run decode quickly on language switch */ $$('.decode').forEach(el => decode(el, 500)); });

// ───────────────── finish loading ─────────────────
if (QUICK) {
  // already met the printer this visit: show the page now, the 3D fades in when it's ready
  if ($('.hero, .b-hero')) heroIn();
  threeP.then(() => ScrollTrigger.refresh());
} else Promise.all([minTime, Promise.allSettled([pricesP, threeP, document.fonts.ready])]).then(() => {
  gsap.to(loader, { target: 1, duration: .5, ease: 'power2.out', onComplete: () => {
    setTimeout(() => {
      gsap.ticker.remove(loaderTick);
      $('#loader').classList.add('done');
      document.body.classList.remove('loading');
      lenis.start();
      Sound.beep();
      heroIn();
      ScrollTrigger.refresh();
    }, 250);
  } });
});
threeP.catch(err => console.error('3D failed to start', err));
