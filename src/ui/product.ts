import gsap from 'gsap';
import { t, getLang, onLang } from '../i18n';
import { money, loc, isColourVariant } from '../pricing';
import { type Catalog, type Product, productsIn, photoOf, pictureHtml, productHref, tileColour, esc } from '../catalog';
import { addToCart } from './cart';
import { toast } from './toast';
import { Sound } from './sound';
import type { Showroom } from '../three/showroom';
import { onViewer, type ViewerHelpers } from '../viewer-hub';

/**
 * /product/?id=… — photos, video and a 360° model on top; option, personalisation
 * and a sticky "Add to cart" below. The 3D viewer arrives later (lazy-loaded) via attachViewer().
 */
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** built-in 3D models (see three/showroom.ts); used when the admin didn't pick one */
const DEFAULT_MODEL: Record<string, string> = { keychains: 'kc-cactus-happy', lithophanes: 'litho-frame', coasters: 'coaster-hex', bookmarks: 'bm-cat', fidget: 'fidget', stl: 'stl' };

type View = { kind: 'image' | 'video' | '3d'; src?: string };
let cat: Catalog;
let p: Product | undefined;
let variant = '';
let views: View[] = [];
let current = 0;
let viewer: Showroom | null = null;
let photoFromFile: ((f: File) => Promise<HTMLCanvasElement>) | null = null;

/** an uploaded .glb wins, then the built-in model the admin picked, then the category's default */
const modelOf = (x: Product) => x.media.find(m => m.type === 'model')?.src || x.model || DEFAULT_MODEL[x.category];

export function initProduct(c: Catalog) {
  if (!$('#pdMedia')) return;
  cat = c;
  const id = new URLSearchParams(location.search).get('id') ?? '';
  p = cat.products.find(x => x.id === id);
  if (!p) { document.body.classList.add('pd-gone'); $('#pdMissing').hidden = false; return; }
  variant = p.variants[0].id;

  // views: uploaded photos/videos first, then the 360° model; a built-in render if there is no photo yet
  const media = p.media.filter(m => m.type !== 'model');
  views = media.map(m => ({ kind: m.type as 'image' | 'video', src: m.src }));
  if (!views.some(v => v.kind === 'image')) { const s = photoOf(p); if (s) views.unshift({ kind: 'image', src: s }); }
  if (modelOf(p) && document.createElement('canvas').getContext('webgl2')) views.push({ kind: '3d' });
  // a personalised product starts on the 3D view, so the name / photo shows up as you type
  if (views.length > 1 && (p.custom === 'text' || p.custom === 'photo') && views.some(v => v.kind === '3d')) current = views.findIndex(v => v.kind === '3d');

  const back = $<HTMLAnchorElement>('#pdBack');
  back.href = `${import.meta.env.BASE_URL}shop/?cat=${encodeURIComponent(p.category)}`;
  if (document.referrer.includes('/shop/')) back.addEventListener('click', e => { e.preventDefault(); history.back(); });

  $('#pdMedia').style.setProperty('--tile', tileColour(cat.categories.find(x => x.id === p!.category)?.tile ?? '#ECE5D6'));
  document.addEventListener('gl:theme', () => $('#pdMedia').style.setProperty('--tile', tileColour(cat.categories.find(x => x.id === p!.category)?.tile ?? '#ECE5D6')));

  renderSlides();
  render();
  onLang(render);
  wireCustom();
  wireSwipe();
  onViewer(attachViewer);

  $('#pdAdd').addEventListener('click', e => {
    const input = $<HTMLInputElement>('#pdText');
    if (p!.custom === 'text' && !input.value.trim()) {
      toast(t('cart.needText')); input.focus();
      if (!REDUCED) gsap.fromTo(input, { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1, .3)' });
      return;
    }
    addToCart(p!.id, variant, p!.custom === 'text' ? input.value : '', e.currentTarget as HTMLElement);
  });

  // HUD on the 360° view: lithophane light + B&W/colour
  $('#vwLight').addEventListener('click', () => { if (!viewer) return; viewer.setLight(!viewer.lightOn); syncHud(); viewer.lightOn ? Sound.switchOn() : Sound.switchOff(); });
  $$<HTMLButtonElement>('[data-vw-colour]').forEach(b => b.addEventListener('click', () => {
    const want = b.dataset.vwColour === '1';
    const v = p!.variants.find(x => isColourVariant(x) === want);
    if (v) { pick(v.id); Sound.tick(); }
  }));
}

/** the 3D viewer arrives once three.js has loaded */
function attachViewer(v: Showroom, helpers: ViewerHelpers) {
  viewer = v;
  photoFromFile = helpers.photoFromFile;
  v.setInsets(64, 118);    // back button / lithophane switches on top, view switch + hint below
  v.onInteract = () => $('#pd3d').classList.add('touched');
  syncViewer();
}

// ───────────────── rendering ─────────────────
function render() {
  if (!p) return;
  const lang = getLang(), c = cat.categories.find(x => x.id === p!.category);
  const name = loc(p.name, lang);
  document.title = `${name} · GoldenLayer`;
  $('#pdName').textContent = name;
  $('#pdDesc').textContent = loc(p.desc, lang);
  const extra = p.custom === 'text' ? t('pd.withName') : p.custom === 'photo' ? t('pd.withPhoto') : '';
  $('#pdEyebrow').textContent = [c ? loc(c.name, lang) : '', extra].filter(Boolean).join(' · ');

  // options (hidden when there is only one)
  $('#pdOptionsWrap').hidden = p.variants.length < 2;
  $('#pdOptions').innerHTML = p.variants.map(v => `<button class="pd-opt ${v.id === variant ? 'on' : ''}" role="radio" aria-checked="${v.id === variant}" data-v="${esc(v.id)}">
      <span class="pd-radio" aria-hidden="true"></span>
      <span class="pd-opt-text"><b>${esc(loc(v.label, lang))}</b><span>${money(v.price, cat.currency)}</span></span>
    </button>`).join('');
  $$<HTMLButtonElement>('.pd-opt').forEach(b => b.addEventListener('click', () => { pick(b.dataset.v!); Sound.tick(); }));
  // step numbers: when there are no options, personalising is step 1
  $('#pdCustom .pd-step-title span').textContent = p.variants.length < 2 ? '1' : '2';

  // personalisation
  $('#pdCustom').hidden = p.custom === 'none';
  $('#pdTextWrap').hidden = p.custom !== 'text';
  $('#pdPhotoWrap').hidden = p.custom !== 'photo';
  $('#pdFileWrap').hidden = p.custom !== 'file';
  $('#pdCustomTitle').textContent = t(p.custom === 'text' ? 'pd.addName' : p.custom === 'photo' ? 'pd.addPhoto' : 'pd.addFile');
  $<HTMLAnchorElement>('#pdFileWrap').href = `${import.meta.env.BASE_URL}custom-stl/`;

  // link into the category's 3D page
  const story = $<HTMLAnchorElement>('#pdStory');
  story.hidden = !c?.story;
  if (c?.story) story.href = `${import.meta.env.BASE_URL}${c.story.replace(/^\//, '')}`;

  // more from the same category
  const more = productsIn(cat, p.category).filter(x => x.id !== p!.id).slice(0, 8);
  $('#pdMoreWrap').hidden = !more.length;
  $('#pdMore').innerHTML = more.map(x => `<a class="pd-more-card" href="${productHref(x)}" style="--tile:${tileColour(c?.tile ?? '#ECE5D6')}">
      <span class="pd-more-pic">${pictureHtml(x)}</span><b>${esc(loc(x.name, lang))}</b><span>${money(Math.min(...x.variants.map(v => v.price)), cat.currency)}</span></a>`).join('');

  renderViews();
  syncBuy(false);
}

function pick(id: string) {
  variant = id;
  $$('.pd-opt').forEach(b => { const on = b.dataset.v === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  const btn = $(`.pd-opt[data-v="${CSS.escape(id)}"]`);
  if (btn && !REDUCED) gsap.fromTo(btn, { scale: .96 }, { scale: 1, duration: .4, ease: 'back.out(3)' });
  syncBuy(true);
  syncViewer();
}

function syncBuy(animate: boolean) {
  const v = p!.variants.find(x => x.id === variant)!;
  $('#pdBuyLabel').textContent = p!.variants.length > 1 ? loc(v.label, getLang()) : loc(p!.name, getLang());
  const el = $('#pdBuyPrice');
  if (!animate || REDUCED) { el.textContent = money(v.price, cat.currency); return; }
  const from = Number(el.dataset.v ?? v.price), o = { n: from };
  gsap.to(o, { n: v.price, duration: .5, ease: 'power2.out', onUpdate: () => { el.textContent = money(Math.round(o.n * 100) / 100, cat.currency); } });
  el.dataset.v = String(v.price);
}

// ── media: slides (photo/video) + the 3D view, switched by the pills or by swiping ──
function renderSlides() {
  $('#pdSlides').innerHTML = views.map((v, i) => v.kind === 'image'
    ? `<figure class="pd-slide" data-i="${i}"><img src="${esc(v.src!)}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} /></figure>`
    : v.kind === 'video'
      ? `<figure class="pd-slide" data-i="${i}">${/^https:\/\//.test(v.src!) && !/\.(mp4|webm|mov)(\?|$)/i.test(v.src!)
          ? `<a class="pd-video-link" href="${esc(v.src!)}" target="_blank" rel="noopener"><span>▶</span>${t('pd.watch')}</a>`
          : `<video src="${esc(v.src!)}" playsinline muted loop preload="metadata" controls></video>`}</figure>`
      : '').join('');
  show(current, false);
}

function renderViews() {
  const label = (v: View) => t(v.kind === '3d' ? 'pd.v360' : v.kind === 'video' ? 'pd.vVideo' : 'pd.vPhoto');
  // one pill per kind: photo (first photo) · video · 360°
  const seen = new Set<string>();
  const pills = views.map((v, i) => ({ v, i })).filter(({ v }) => !seen.has(v.kind) && seen.add(v.kind));
  $('#pdViews').hidden = pills.length < 2;
  $('#pdViews').innerHTML = pills.map(({ v, i }) => `<button role="tab" data-i="${i}" data-kind="${v.kind}" aria-selected="false">${label(v)}</button>`).join('');
  $$<HTMLButtonElement>('#pdViews button').forEach(b => b.addEventListener('click', () => { show(Number(b.dataset.i), true); Sound.click(); }));
  const photos = views.filter(v => v.kind !== '3d').length;
  $('#pdDots').innerHTML = photos > 1 ? views.map((v, i) => v.kind === '3d' ? '' : `<i data-i="${i}"></i>`).join('') : '';
  markViews();
}

function markViews() {
  const kind = views[current]?.kind;
  $$('#pdViews button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.kind === kind)));
  $$('#pdDots i').forEach(d => d.classList.toggle('on', Number(d.dataset.i) === current));
}

function show(i: number, animate: boolean) {
  if (!views[i]) return;
  const prev = current;
  current = i;
  const is3d = views[i].kind === '3d';
  $('#pd3d').hidden = !is3d;
  $$('.pd-slide').forEach(s => {
    const on = Number(s.dataset.i) === i;
    s.classList.toggle('on', on);
    const vid = s.querySelector('video');
    if (vid) on ? vid.play().catch(() => { /* needs a tap */ }) : vid.pause();
  });
  if (animate && !REDUCED) {
    const dir = i >= prev ? 1 : -1;
    gsap.fromTo(is3d ? '#pd3d' : `.pd-slide[data-i="${i}"]`, { x: 40 * dir, opacity: 0, scale: .96 }, { x: 0, opacity: 1, scale: 1, duration: .5, ease: 'expo.out', clearProps: 'transform,opacity' });
  }
  markViews();
  if (is3d) syncViewer();
}

function wireSwipe() {
  const stage = $('#pdStage');
  let x0 = 0, y0 = 0, on = false;
  stage.addEventListener('pointerdown', e => { if (views[current]?.kind === '3d') return; on = true; x0 = e.clientX; y0 = e.clientY; });
  stage.addEventListener('pointerup', e => {
    if (!on) return; on = false;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      const next = Math.max(0, Math.min(views.length - 1, current + (dx < 0 ? 1 : -1)));
      if (next !== current) { show(next, true); Sound.tick(); }
    }
  });
}

// ── 3D viewer + personalisation ──
function syncViewer() {
  if (!viewer || !p) return;
  const v = p.variants.find(x => x.id === variant);
  if (p.category === 'fidget') viewer.setPack(Number(v?.id.match(/\d+/)?.[0] ?? 2));
  viewer.show(modelOf(p));
  const text = $<HTMLInputElement>('#pdText').value;
  if (viewer.hasText && text) viewer.setText(text.toUpperCase());
  viewer.setColour(isColourVariant(v));
  syncHud();
}

function syncHud() {
  if (!p) return;
  const litho = p.category === 'lithophanes' || /^litho/.test(modelOf(p) ?? '');
  const hasBoth = p.variants.some(isColourVariant) && p.variants.some(v => !isColourVariant(v));
  $('#vwLitho').hidden = !litho;
  $('#vwModes').hidden = !(litho && hasBoth);
  const colour = isColourVariant(p.variants.find(x => x.id === variant));
  $$('[data-vw-colour]').forEach(b => b.classList.toggle('on', (b.dataset.vwColour === '1') === colour));
  $('#vwLight').setAttribute('aria-pressed', String(viewer?.lightOn ?? true));
}

function wireCustom() {
  const input = $<HTMLInputElement>('#pdText');
  let timer = 0;
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().slice(0, 10);
    clearTimeout(timer);
    timer = window.setTimeout(() => { viewer?.setText(input.value || '?'); Sound.tick(); }, 140);
  });
  input.addEventListener('focus', () => { const i = views.findIndex(v => v.kind === '3d'); if (i >= 0 && current !== i) show(i, true); });

  $<HTMLInputElement>('#pdPhoto').addEventListener('change', async e => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const i = views.findIndex(v => v.kind === '3d');
    if (i >= 0) show(i, true);
    try {
      if (!photoFromFile || !viewer) throw new Error('3D not ready');
      viewer.setPhoto(await photoFromFile(f));
      toast(t('litho.photoOk')); Sound.pop();
    } catch { toast(t('pd.photoLater')); }
  });
}

