import gsap from 'gsap';
import { t, getLang, onLang, type Key } from '../i18n';
import type { Catalog } from '../catalog';
import type { Showroom } from '../three/showroom';
import { onViewer } from '../viewer-hub';
import { instagramUrl } from '../config';
import { toast } from './toast';
import { Sound } from './sound';

/**
 * "Print your file": the customer picks a 3D file (previewed in 3D right here),
 * a colour, a quantity and where we should send the price → POST /api/stl.
 */
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX = 50e6;
const OK_EXT = /\.(stl|3mf|obj)$/i;

const COLOURS: [Key, string][] = [
  ['sf.cBlack', '#1d1b19'], ['sf.cWhite', '#f4f1ea'], ['sf.cGrey', '#8d8a85'], ['sf.cRed', '#c8283a'],
  ['sf.cBlue', '#2f5fb3'], ['sf.cGreen', '#5abd3c'], ['sf.cGold', '#d7ad67'], ['sf.cAny', 'conic-gradient(#c8283a, #d7ad67, #5abd3c, #2f5fb3, #c8283a)']
];
type Via = 'instagram' | 'whatsapp' | 'email';

let file: File | null = null;
let colour = 0;
let qty = 1;
let via: Via = 'instagram';
let viewer: Showroom | null = null;
let settings: Catalog['settings'];

export function initStlForm(cat: Catalog) {
  if (!$('#sfForm')) return;
  settings = cat.settings;
  onViewer(v => { viewer = v; v.onInteract = () => $('#sf3d').classList.add('touched'); if (file) preview(file); });

  const input = $<HTMLInputElement>('#sfFile'), drop = $('#sfDrop');
  input.addEventListener('change', () => choose(input.files?.[0] ?? null));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); choose(e.dataTransfer?.files[0] ?? null); });
  $('#sfChange').addEventListener('click', () => input.click());

  $$<HTMLButtonElement>('.sf-qty [data-q]').forEach(b => b.addEventListener('click', () => {
    qty = Math.min(50, Math.max(1, qty + Number(b.dataset.q)));
    const span = $('#sfQty'); span.textContent = String(qty);
    if (!REDUCED) gsap.fromTo(span, { y: Number(b.dataset.q) > 0 ? 8 : -8, opacity: 0 }, { y: 0, opacity: 1, duration: .3, ease: 'back.out(3)' });
    Sound.tick();
  }));
  $$<HTMLButtonElement>('#sfVia [data-via]').forEach(b => b.addEventListener('click', () => { via = b.dataset.via as Via; renderVia(); Sound.click(); $('#sfContact').focus(); }));
  $('#sfContact').addEventListener('input', sync);
  $('#sfForm').addEventListener('submit', e => { e.preventDefault(); send(); });
  $('#sfAgain').addEventListener('click', reset);

  renderSwatches(); renderVia(); sync();
  onLang(() => { renderSwatches(); renderVia(); if (file) info(file); });
}

// ── 1 · file ──
async function choose(f: File | null) {
  if (!f) return;
  hideError();
  if (!OK_EXT.test(f.name)) { showError(t('sf.badType')); return; }
  if (f.size > MAX) { showError(t('sf.tooBig')); return; }
  file = f;
  $('#sfDrop').hidden = true;
  $('#sfPreview').hidden = false;
  $('#sfName').textContent = f.name;
  info(f);
  if (!REDUCED) gsap.fromTo('#sfPreview', { y: 20, opacity: 0, scale: .97 }, { y: 0, opacity: 1, scale: 1, duration: .6, ease: 'back.out(1.8)', clearProps: 'transform,opacity' });
  Sound.pop();
  sync();
  await preview(f);
}

let dims = '';
function info(f: File) {
  const mb = f.size > 1e6 ? `${(f.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1e3))} KB`;
  $('#sfInfo').textContent = [dims, mb].filter(Boolean).join(' · ');
}

async function preview(f: File) {
  const isStl = /\.stl$/i.test(f.name);
  $('#sfNo3d').hidden = isStl;
  $('#viewer').style.visibility = isStl ? 'visible' : 'hidden';
  dims = '';
  if (!isStl || !viewer) { info(f); return; }
  try {
    const i = await viewer.loadStl(f);
    dims = `${t('stl.size')} ${i.x.toFixed(0)} × ${i.y.toFixed(0)} × ${i.z.toFixed(0)} mm · ${i.volume.toFixed(1)} cm³`;
  } catch {
    $('#sfNo3d').hidden = false; $('#viewer').style.visibility = 'hidden';
    toast(t('stl.bad'));
  }
  info(f);
}

// ── 2 · colour ──
function renderSwatches() {
  $('#sfSwatches').innerHTML = COLOURS.map(([k, c], i) =>
    `<button type="button" role="radio" aria-checked="${i === colour}" aria-label="${t(k)}" style="--c:${c}" data-i="${i}"></button>`).join('');
  $('#sfColourName').textContent = t(COLOURS[colour][0]);
  $$<HTMLButtonElement>('#sfSwatches button').forEach(b => b.addEventListener('click', () => {
    colour = Number(b.dataset.i); renderSwatches(); Sound.tick();
    if (!REDUCED) gsap.fromTo(`#sfSwatches [data-i="${colour}"]`, { scale: .7 }, { scale: 1, duration: .5, ease: 'back.out(3)' });
  }));
}

// ── 3 · contact ──
const VIA: Record<Via, { label: Key; ph: Key; type: string; mode: string }> = {
  instagram: { label: 'sf.igLabel', ph: 'sf.igPh', type: 'text', mode: 'text' },
  whatsapp: { label: 'sf.waLabel', ph: 'sf.waPh', type: 'tel', mode: 'tel' },
  email: { label: 'sf.mailLabel', ph: 'sf.mailPh', type: 'email', mode: 'email' }
};
function renderVia() {
  $$('#sfVia [data-via]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.via === via)));
  const c = $<HTMLInputElement>('#sfContact'), v = VIA[via];
  $('#sfContactLabel').textContent = t(v.label);
  c.placeholder = t(v.ph); c.type = v.type; c.inputMode = v.mode;
  sync();
}
function contactOk() {
  const v = $<HTMLInputElement>('#sfContact').value.trim();
  if (via === 'email') return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v);
  if (via === 'whatsapp') return /^\+?[0-9 ()\-]{8,20}$/.test(v);
  return /^@?[A-Za-z0-9._]{1,30}$/.test(v);
}
function sync() { $<HTMLButtonElement>('#sfSubmit').disabled = !file || !contactOk(); }

// ── send (XHR so a big file shows real upload progress) ──
function send() {
  if (!file || !contactOk()) return;
  hideError();
  const fd = new FormData();
  fd.append('file', file);
  fd.append('via', via);
  fd.append('contact', $<HTMLInputElement>('#sfContact').value.trim());
  fd.append('name', $<HTMLInputElement>('#sfName2').value.trim());
  fd.append('colour', COLOURS[colour][0].replace('sf.c', ''));
  fd.append('qty', String(qty));
  fd.append('note', $<HTMLTextAreaElement>('#sfNoteText').value.trim());
  fd.append('lang', getLang());

  const btn = $<HTMLButtonElement>('#sfSubmit'), bar = $('#sfBar');
  btn.disabled = true; btn.classList.add('busy');
  $('#sfProgress').hidden = false; bar.style.width = '2%';
  const xhr = new XMLHttpRequest();
  xhr.open('POST', `${import.meta.env.BASE_URL}api/stl`);
  xhr.upload.onprogress = e => { if (e.lengthComputable) bar.style.width = `${Math.max(2, e.loaded / e.total * 100)}%`; };
  xhr.onload = () => {
    let body: { ok?: boolean; error?: string } = {};
    try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
    if (xhr.status === 200 && body.ok) done();
    else fail(body.error || t('sf.failed'));
  };
  xhr.onerror = () => fail(t('sf.offline'));
  xhr.send(fd);
}

function fail(msg: string) {
  $('#sfProgress').hidden = true;
  const btn = $<HTMLButtonElement>('#sfSubmit'); btn.classList.remove('busy'); sync();
  showError(msg);
}

function done() {
  Sound.coin();
  const where = via === 'instagram' ? 'Instagram' : via === 'whatsapp' ? 'WhatsApp' : 'e-mail';
  $('#sfDoneText').textContent = t('sf.doneD').replace('{where}', where);
  $('#sfForm').hidden = true;
  const box = $('#sfDone'); box.hidden = false;
  box.focus({ preventScroll: true });
  $('#stlForm').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
  if (!REDUCED) {
    gsap.fromTo('.sf-done-ico', { scale: 0, rotate: -90 }, { scale: 1, rotate: 0, duration: .8, ease: 'back.out(2.5)' });
    gsap.fromTo('.sf-done > :not(.sf-done-ico)', { y: 20, opacity: 0 }, { y: 0, opacity: 1, stagger: .08, delay: .2, duration: .6, ease: 'expo.out' });
  }
}

function reset() {
  file = null; dims = ''; qty = 1;
  $('#sfQty').textContent = '1';
  $<HTMLInputElement>('#sfFile').value = '';
  $<HTMLTextAreaElement>('#sfNoteText').value = '';
  $('#sfDrop').hidden = false; $('#sfPreview').hidden = true; $('#sfProgress').hidden = true;
  $('#sfSubmit').classList.remove('busy');
  $('#sfDone').hidden = true; $('#sfForm').hidden = false;
  sync();
}

function showError(msg: string) {
  const el = $('#sfError');
  // when uploads aren't available, offer the old way: send it on Instagram
  el.innerHTML = '';
  el.append(msg);
  if (/not available|not set up/i.test(msg)) {
    const a = document.createElement('a');
    a.href = instagramUrl(settings.instagram); a.target = '_blank'; a.rel = 'noopener'; a.textContent = ' Instagram →';
    el.append(a);
  }
  el.hidden = false;
  if (!REDUCED) gsap.fromTo(el, { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1, .3)' });
}
function hideError() { $('#sfError').hidden = true; }
