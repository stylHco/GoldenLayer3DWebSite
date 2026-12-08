import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type Lenis from 'lenis';
import { Stage, type Exhibit } from './three/stage';
import { loadFont, GOLD } from './three/kit';
import { heroExhibit, keychainExhibit, customExhibit, lithoExhibit, coasterExhibit, bookmarkExhibit, fidgetExhibit, stlExhibit, printerExhibit, samplePhoto, type LithoDesign } from './three/exhibits';
import { photoFromFile } from './three/models/litho';
import { Showroom } from './three/showroom';
import { preloadModels } from './three/glb';
import { provideViewer } from './viewer-hub';
import { onLang, t } from './i18n';
import { Sound } from './ui/sound';
import { toast } from './ui/toast';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];

const COLORS: [string, number][] = [
  ['Silk gold', GOLD], ['Black', 0x1b1b1d], ['White', 0xf1eee6], ['Red', 0xc8283a], ['Pink', 0xf3a6c0],
  ['Sky', 0x6fb7e6], ['Mint', 0x8fd6b4], ['Purple', 0x8b6cc9], ['Orange', 0xf08a3c]
];

// the real print files each chapter needs, so a page only downloads its own
const MODELS: Record<string, string[]> = {
  keychain: ['kc-cactus-happy'], litho: ['litho-box', 'litho-frame'], fidget: ['fidget-top', 'fidget-bottom', 'fidget-cover']
};

/**
 * Every page has its own set of scroll chapters (data-chapter="…").
 * Only those exhibits are built; the product page only gets its 360° viewer.
 */
export async function initScenes(_lenis: Lenis) {
  const canvas = $<HTMLCanvasElement>('#stage');
  const chapters = $$('[data-chapter]');
  const names = chapters.map(el => el.dataset.chapter!);
  if (!document.createElement('canvas').getContext('webgl2')) { canvas?.remove(); $('.viewer')?.classList.add('no-3d'); return; }   // no WebGL: the text-only page still works

  preloadModels(...names.flatMap(n => MODELS[n] ?? []));
  const font = await loadFont();
  const photo = samplePhoto();

  let showroom: Showroom | null = null;
  const stage = chapters.length ? new Stage(canvas, $('#callouts')) : null;
  if (!stage) canvas?.remove();

  if (stage) {
    const make: Record<string, () => Exhibit> = {
      hero: () => heroExhibit(font, photo), keychain: keychainExhibit, custom: () => customExhibit(font), litho: () => lithoExhibit(photo),
      coaster: () => coasterExhibit(font), bookmark: bookmarkExhibit, fidget: fidgetExhibit, stl: stlExhibit, printer: () => printerExhibit(font, photo)
    };
    const built: Record<string, Exhibit> = {};
    for (const n of names) if (make[n]) { built[n] = make[n](); stage.add(n, built[n]); }
    onLang(() => stage.refreshLabels());

    // the stage shows while any chapter is on screen (on the home page the collections grid sits between two of them)
    stage.setActive(names[0]);
    const on = new Set<string>();
    for (const el of chapters) {
      const name = el.dataset.chapter!;
      ScrollTrigger.create({ trigger: el, start: name === 'hero' ? 'top top' : 'top 70%', end: 'bottom 35%', onToggle: s => { s.isActive ? on.add(name) : on.delete(name); stage.setVisible(on.size > 0); } });
      ScrollTrigger.create({ trigger: el, start: 'top top', end: name === 'hero' ? 'bottom top' : 'bottom bottom', onUpdate: s => stage.setProgress(name, s.progress) });
      ScrollTrigger.create({ trigger: el, start: 'top 55%', end: 'bottom 55%', onToggle: s => { if (s.isActive) stage.setActive(name); } });
    }

    // "drag to spin" hint: shows on the product chapters, gone after the first drag
    const hint = $('#dragHint');
    const products = chapters.filter(el => el.dataset.chapter !== 'hero');
    let dragged = false;
    stage.onFirstDrag = () => { dragged = true; hint.classList.remove('show'); };
    if (products.length) ScrollTrigger.create({ trigger: products[0], endTrigger: products[products.length - 1], start: 'top 40%', end: 'bottom 60%', onToggle: s => hint.classList.toggle('show', s.isActive && !dragged) });

    if (built.litho) wireLitho(built.litho as ReturnType<typeof lithoExhibit>, () => showroom);
    if (built.custom) wireCustomKeychain(built.custom as ReturnType<typeof customExhibit>);
    if (built.coaster) wireCoaster(built.coaster as ReturnType<typeof coasterExhibit>);
    if (built.stl) wireStl(built.stl as ReturnType<typeof stlExhibit>);
  }

  // ── the shop's 360° viewer ──
  const vwCanvas = $<HTMLCanvasElement>('#viewer');
  if (vwCanvas) { showroom = new Showroom(vwCanvas, font, photo); provideViewer(showroom, { photoFromFile }); }

  ScrollTrigger.refresh();
}

// ── lithophane dock: designs, grayscale/colour, light switch, own photo ──
function wireLitho(litho: ReturnType<typeof lithoExhibit>, showroom: () => Showroom | null) {
  const dock = $('#lithoDock'), lightBtn = $('#lightBtn');
  ScrollTrigger.create({ trigger: '#lithophanes', start: 'top 40%', end: 'bottom 60%', onToggle: s => { dock.classList.toggle('show', s.isActive); if (!s.isActive) litho.resetOverride(); } });
  const setTab = (v: LithoDesign) => {
    litho.setVariant(v);
    $$('[data-litho]').forEach(b => b.classList.toggle('on', b.dataset.litho === v));
  };
  const setMode = (colour: boolean) => {
    litho.setColour(colour);
    $$('#lithoDock [data-mode]').forEach(b => b.classList.toggle('on', (b.dataset.mode === '1') === colour));
  };
  $$('[data-litho]').forEach(b => b.addEventListener('click', () => { setTab(b.dataset.litho as LithoDesign); Sound.click(); }));
  $$('#lithoDock [data-mode]').forEach(b => b.addEventListener('click', () => { setMode(b.dataset.mode === '1'); Sound.tick(); }));
  lightBtn.addEventListener('click', () => litho.toggleLight());
  litho.onLight(on => { lightBtn.setAttribute('aria-pressed', String(on)); on ? Sound.switchOn() : Sound.switchOff(); });
  $<HTMLInputElement>('#photoInput').addEventListener('change', async e => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { const c = await photoFromFile(f); litho.setPhoto(c); showroom()?.setPhoto(c); toast(t('litho.photoOk')); Sound.pop(); } catch { toast('😕'); }
  });
  // scrolling through the steps drives the dock: step 4 → colour, steps 5/6/7 → the three designs
  const steps = $$('#lithophanes .step');
  ScrollTrigger.create({ trigger: steps[3], start: 'top 55%', onEnter: () => setMode(true), onLeaveBack: () => setMode(false) });
  ([[4, 'plain'], [5, 'box'], [6, 'frame']] as [number, LithoDesign][]).forEach(([i, v], k, arr) => {
    ScrollTrigger.create({ trigger: steps[i], start: 'top 55%', onEnter: () => setTab(v), onLeaveBack: () => setTab(k ? arr[k - 1][1] : 'plain') });
  });
}

// ── custom keychain editor ──
function wireCustomKeychain(custom: ReturnType<typeof customExhibit>) {
  const name = $<HTMLInputElement>('#ckName');
  let base = 0xf3a6c0, letters = 0xf1eee6, timer = 0;
  name.addEventListener('input', () => {
    name.value = name.value.toUpperCase();
    clearTimeout(timer);
    timer = window.setTimeout(() => { custom.setText(name.value); Sound.tick(); }, 120);
  });
  const swatches = (host: HTMLElement, current: number, pick: (c: number) => void) => {
    host.innerHTML = COLORS.map(([n, c]) => `<button class="swatch ${c === current ? 'on' : ''}" style="--c:#${c.toString(16).padStart(6, '0')}" data-c="${c}" title="${n}" aria-label="${n}"></button>`).join('');
    host.querySelectorAll<HTMLButtonElement>('.swatch').forEach(b => b.addEventListener('click', () => {
      host.querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x === b));
      pick(Number(b.dataset.c)); Sound.tick();
    }));
  };
  swatches($('#ckBase'), base, c => { base = c; custom.setColors(base, letters); });
  swatches($('#ckLetters'), letters, c => { letters = c; custom.setColors(base, letters); });
}

// ── custom coaster text ──
function wireCoaster(coaster: ReturnType<typeof coasterExhibit>) {
  const co = $<HTMLInputElement>('#coText');
  let coTimer = 0;
  co.addEventListener('input', () => { co.value = co.value.toUpperCase(); clearTimeout(coTimer); coTimer = window.setTimeout(() => { coaster.setText(co.value); Sound.tick(); }, 140); });
}

// ── STL drop zone (parsed locally, never uploaded) ──
function wireStl(stl: ReturnType<typeof stlExhibit>) {
  const drop = $('#stlDrop'), stlInput = $<HTMLInputElement>('#stlInput'), info = $('#stlInfo');
  if (!drop || !stlInput) { void stl; return; }
  const loadStl = async (f?: File | null) => {
    if (!f) return;
    if (f.size > 60e6) { toast('Max 60 MB'); return; }
    try {
      const i = await stl.load(f);
      info.textContent = `${f.name} · ${t('stl.size')} ${i.x.toFixed(0)} × ${i.y.toFixed(0)} × ${i.z.toFixed(0)} mm · ${t('stl.vol')} ${i.volume.toFixed(1)} cm³`;
      drop.classList.add('loaded'); Sound.pop();
    } catch { toast(t('stl.bad')); }
  };
  stlInput.addEventListener('change', () => loadStl(stlInput.files?.[0]));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); loadStl(e.dataTransfer?.files[0]); });
}
