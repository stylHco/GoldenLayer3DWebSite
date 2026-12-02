import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type Lenis from 'lenis';
import { Stage } from './three/stage';
import { loadFont, GOLD } from './three/kit';
import { heroExhibit, keychainExhibit, customExhibit, lithoExhibit, bookmarkExhibit, printerExhibit, samplePhoto } from './three/exhibits';
import { photoFromFile } from './three/models/litho';
import { onLang, t } from './i18n';
import { Sound } from './ui/sound';
import { toast } from './ui/toast';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];

const COLORS: [string, number][] = [
  ['Silk gold', GOLD], ['Black', 0x1b1b1d], ['White', 0xf1eee6], ['Red', 0xc8283a], ['Pink', 0xf3a6c0],
  ['Sky', 0x6fb7e6], ['Mint', 0x8fd6b4], ['Purple', 0x8b6cc9], ['Orange', 0xf08a3c]
];

export async function initScenes(_lenis: Lenis) {
  const canvas = $<HTMLCanvasElement>('#stage');
  if (!document.createElement('canvas').getContext('webgl2')) { canvas.remove(); return; }                 // no WebGL: the text-only page still works

  const stage = new Stage(canvas, $('#callouts'));
  const font = await loadFont();
  const photo = samplePhoto();

  const custom = customExhibit(font);
  const litho = lithoExhibit(photo);
  const bookmark = bookmarkExhibit(font);
  stage.add('hero', heroExhibit(font, photo));
  stage.add('keychain', keychainExhibit(font));
  stage.add('custom', custom);
  stage.add('litho', litho);
  stage.add('bookmark', bookmark);
  stage.add('printer', printerExhibit(font, photo));
  onLang(() => stage.refreshLabels());

  // the stage is visible from the hero to the end of the studio chapter
  stage.setActive('hero'); stage.setVisible(true);
  ScrollTrigger.create({ trigger: '.hero', endTrigger: '#studio', start: 'top top', end: 'bottom 40%', onToggle: s => stage.setVisible(s.isActive) });

  for (const el of $$('[data-chapter]')) {
    const name = el.dataset.chapter!;
    // progress through the chapter drives the choreography
    ScrollTrigger.create({ trigger: el, start: name === 'hero' ? 'top top' : 'top top', end: name === 'hero' ? 'bottom top' : 'bottom bottom', onUpdate: s => stage.setProgress(name, s.progress) });
    // whichever chapter fills the middle of the screen owns the stage
    ScrollTrigger.create({ trigger: el, start: 'top 55%', end: 'bottom 55%', onToggle: s => { if (s.isActive) stage.setActive(name); } });
  }

  // ── lithophane dock: tabs, light switch, swing, own photo ──
  const dock = $('#lithoDock'), lightBtn = $('#lightBtn');
  ScrollTrigger.create({ trigger: '#lithophanes', start: 'top 40%', end: 'bottom 60%', onToggle: s => { dock.classList.toggle('show', s.isActive); if (!s.isActive) litho.resetOverride(); } });
  const setTab = (v: 'box' | 'frame') => {
    litho.setVariant(v);
    $$('[data-litho]').forEach(b => b.classList.toggle('on', b.dataset.litho === v));
  };
  $$('[data-litho]').forEach(b => b.addEventListener('click', () => { setTab(b.dataset.litho as 'box' | 'frame'); Sound.click(); }));
  lightBtn.addEventListener('click', () => litho.toggleLight());
  litho.onLight(on => { lightBtn.setAttribute('aria-pressed', String(on)); on ? Sound.switchOn() : Sound.switchOff(); });
  $('#swingBtn').addEventListener('click', () => { litho.nudge(); Sound.swing(); });
  $<HTMLInputElement>('#photoInput').addEventListener('change', async e => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { litho.setPhoto(await photoFromFile(f)); toast(t('litho.photoOk')); Sound.pop(); } catch { toast('😕'); }
  });
  // scrolling into “Wall Box” / “Frame” steps switches the design
  const steps = $$('#lithophanes .step');
  ScrollTrigger.create({ trigger: steps[3], start: 'top 55%', onEnter: () => setTab('box'), onEnterBack: () => setTab('box') });
  ScrollTrigger.create({ trigger: steps[4], start: 'top 55%', onEnter: () => setTab('frame'), onLeaveBack: () => setTab('box') });

  // ── custom keychain editor ──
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

  // ── bookmark name ──
  const bm = $<HTMLInputElement>('#bmName');
  let bmTimer = 0;
  bm.addEventListener('input', () => { clearTimeout(bmTimer); bmTimer = window.setTimeout(() => bookmark.setText(bm.value), 150); });

  ScrollTrigger.refresh();
}
