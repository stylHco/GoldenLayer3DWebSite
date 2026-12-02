import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { applyI18n, setLang, onLang, t, type Lang } from './i18n';
import { loadPrices } from './pricing';
import { instagramUrl, instagramLabel } from './config';
import { initCart, addToCart } from './ui/cart';
import { initPriceGrid } from './ui/priceGrid';
import { Sound } from './ui/sound';
import { toast } from './ui/toast';

gsap.registerPlugin(ScrollTrigger);
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

document.body.classList.add('loading');
$('#year').textContent = String(new Date().getFullYear());
applyI18n();

// ───────────────── smooth scrolling (Lenis, like the Dino Museum) ─────────────────
const lenis = new Lenis({ lerp: .085, wheelMultiplier: .9, smoothWheel: !REDUCED });
lenis.stop();
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(time => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
$$<HTMLAnchorElement>('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href')!;
  if (id.length < 2) return;
  e.preventDefault(); lenis.scrollTo(id === '#top' ? 0 : id, { duration: 1.6 });
}));

// ───────────────── loader: the little printer ─────────────────
const loader = { p: 0, target: 0 };
const p2Print = $('.p2-print'), p2Gantry = $('#p2Gantry'), p2Head = $('#p2Head');
const loaderTick = () => {
  loader.p += (loader.target - loader.p) * .08;
  const p = loader.p, layer = Math.round(p * 240);
  p2Print.style.clipPath = `inset(${100 - p * 100}% 0 0 0)`;
  p2Gantry.style.bottom = `${34 + p * 150}px`;
  p2Head.style.left = `${(Math.sin(layer * 1.7) * .5 + .5) * 170}px`;
  $('#loaderCount').textContent = String(Math.round(p * 100));
  $('#loaderLayer').textContent = `${t('loader.layer')} ${layer} / 240`;
};
gsap.ticker.add(loaderTick);
const minTime = new Promise(r => setTimeout(r, REDUCED ? 300 : 2200));
let tasks = 0, doneTasks = 0;
const track = <T>(p: Promise<T>) => { tasks++; return p.finally(() => { doneTasks++; loader.target = Math.min(.95, doneTasks / tasks); }); };
gsap.to(loader, { target: .35, duration: 1.6, ease: 'power1.out' });

// ───────────────── header: theme, language, sound ─────────────────
$$<HTMLButtonElement>('[data-lang]').forEach(b => b.addEventListener('click', () => { setLang(b.dataset.lang as Lang); Sound.click(); ScrollTrigger.refresh(); }));
const soundBtn = $<HTMLButtonElement>('#soundBtn');
soundBtn.setAttribute('aria-pressed', String(Sound.enabled));
soundBtn.addEventListener('click', () => { Sound.setEnabled(!Sound.enabled); soundBtn.setAttribute('aria-pressed', String(Sound.enabled)); });

$('#themeBtn').addEventListener('click', e => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const apply = () => {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('gl-theme', next); } catch { /* ignore */ }
    $('meta[name="theme-color"]').setAttribute('content', next === 'dark' ? '#0b0b0c' : '#f6f2e9');
  };
  Sound.themeFlip();
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || REDUCED) { apply(); return; }
  // a circular wipe that grows out of the button
  const x = (e as MouseEvent).clientX, y = (e as MouseEvent).clientY;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  doc.startViewTransition(apply).ready.then(() => {
    document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' });
  });
});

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
const pricesP = track(loadPrices());
pricesP.then(list => {
  const s = list.settings;
  $$<HTMLAnchorElement>('.ig-link').forEach(a => { a.href = instagramUrl(s.instagram); });
  $$('.ig-handle').forEach(el => { el.textContent = instagramLabel(s.instagram); });
  $$<HTMLAnchorElement>('.mail-link').forEach(a => { a.href = `mailto:${s.email}`; });
  $$('.mail-addr').forEach(el => { el.textContent = s.email; });
  initCart(list);
  initPriceGrid(list);
});

$$<HTMLButtonElement>('.add-btn').forEach(b => b.addEventListener('click', async () => {
  await pricesP;
  const src = b.dataset.customFrom ? $<HTMLInputElement>('#' + b.dataset.customFrom) : null;
  if (src && !src.value.trim()) { toast(t('cart.needText')); src.focus(); return; }
  addToCart(b.dataset.add!, b.dataset.variant!, src?.value ?? '', b);
}));

// ───────────────── 3D: loaded lazily so the page paints instantly ─────────────────
const threeP = track(import('./scenes').then(m => m.initScenes(lenis)));

// ───────────────── step text reveal (Apple-style fade/slide on scroll) ─────────────────
$$('.step').forEach(step => {
  const kids = [...step.children];
  if (REDUCED) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: step, start: 'top 85%', end: 'bottom 15%', scrub: .6 } });
  tl.fromTo(kids, { y: 80, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: .06, duration: .35, ease: 'power2.out' })
    .to({}, { duration: .3 })
    .to(kids, { y: -60, opacity: 0, stagger: .04, duration: .3, ease: 'power2.in' });
});

// nav highlight
['keychains', 'lithophanes', 'bookmarks', 'prices', 'contact'].forEach(id => {
  ScrollTrigger.create({ trigger: '#' + id, start: 'top 50%', end: 'bottom 50%', onToggle: s => $(`.nav a[href="#${id}"]`)?.classList.toggle('active', s.isActive) });
});

// ───────────────── sun notice: scrubbed melt ─────────────────
if (!REDUCED) {
  const thermo = { v: 22 };
  gsap.timeline({ scrollTrigger: { trigger: '#sun-notice', start: 'top 75%', end: 'bottom 60%', scrub: 1 } })
    .fromTo('.sun-ball', { top: '78%' }, { top: '8%', duration: 1, ease: 'none' }, 0)
    .fromTo('.sun-scene', { '--heat': 0 }, { '--heat': 1, duration: 1 }, 0)
    .to('.sun-rays', { opacity: 1, duration: .6 }, .3)
    .fromTo('.thermo-fill', { height: '20%' }, { height: '92%', duration: 1, ease: 'none' }, 0)
    .to(thermo, { v: 61, duration: 1, ease: 'none', onUpdate: () => { $('#thermoVal').textContent = `${Math.round(thermo.v)}°`; } }, 0)
    .to('.melty', { scaleY: .72, scaleX: 1.18, skewX: -6, duration: .5, ease: 'power1.in' }, .55)
    .to('.melty-tag', { borderRadius: '30px 30px 60px 60px / 30px 30px 80px 80px', duration: .5 }, .55)
    .to('.melty-face', { opacity: 1, duration: .2 }, .6)
    .to('.d1', { height: '55%', duration: .45 }, .6).to('.d2', { height: '85%', duration: .45 }, .65).to('.d3', { height: '40%', duration: .45 }, .7);
  gsap.from('.sun-copy > *', { y: 50, opacity: 0, stagger: .1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.sun-copy', start: 'top 75%' } });
  gsap.from('.contact-card', { y: 80, opacity: 0, rotate: 3, stagger: .12, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.contact-cards', start: 'top 85%' } });
  gsap.from('#prices .section-head > *', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '#prices', start: 'top 75%' } });
  gsap.from('#contact .section-head > *', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '#contact', start: 'top 75%' } });
}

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
  if (REDUCED) return;
  $$('.decode').forEach((el, i) => setTimeout(() => decode(el), i * 250));
  gsap.from('.hero-copy .eyebrow, .hero-copy .lead, .hero-copy .actions, .hero-stats > div, .scroll-cue', { y: 40, opacity: 0, duration: 1.2, stagger: .08, ease: 'expo.out', delay: .2 });
  gsap.from('.site-header', { y: -80, opacity: 0, duration: 1, ease: 'expo.out' });
  $$('.count').forEach(el => {
    const to = Number(el.dataset.to), o = { v: 0 };
    gsap.to(o, { v: to, duration: 2, delay: .5, ease: 'power3.out', onUpdate: () => { el.textContent = to % 1 ? o.v.toFixed(2) : String(Math.round(o.v)); } });
  });
}
onLang(() => { /* re-run decode quickly on language switch */ $$('.decode').forEach(el => decode(el, 500)); });

// ───────────────── finish loading ─────────────────
Promise.all([minTime, Promise.allSettled([pricesP, threeP, document.fonts.ready])]).then(() => {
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
