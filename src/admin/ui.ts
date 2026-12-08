// Small helpers shared by the admin screens.
import type { L10n, Lang } from '../../shared/catalog';

export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const money = (n: number, cur = '€') => `${cur}${n.toFixed(n % 1 ? 2 : 0)}`;
export const en = (l: L10n) => l.en || l.el || l.ru || '';

/** the gold on/off switch from the design (44px touch target) */
export const switchHtml = (on: boolean, label: string, attrs = '') =>
  `<button type="button" class="sw" role="switch" aria-checked="${on}" aria-label="${esc(label)}" ${attrs}><span class="sw-track"><span class="sw-knob"></span></span></button>`;

/** EN / ΕΛ / RU tabs for editing text in each language */
export const LANG_TABS: [Lang, string][] = [['en', 'EN'], ['el', 'ΕΛ'], ['ru', 'RU']];
export const langTabs = (cur: Lang, attr = 'data-lang-tab') =>
  `<div class="lt" role="tablist">${LANG_TABS.map(([k, l]) => `<button type="button" role="tab" ${attr}="${k}" aria-selected="${k === cur}">${l}</button>`).join('')}</div>`;

/** a url-safe id from a name ("Spikey · Happy" → "spikey-happy"), unique among `taken` */
export function slugify(name: string, taken: string[]) {
  const base = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 34) || 'item';
  let id = base, n = 2;
  while (taken.includes(id)) id = `${base}-${n++}`;
  return id;
}

let toastTimer = 0;
export function toast(msg: string, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => el.classList.remove('show'), ms);
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(path, { cache: 'no-store', ...init });
  let body: unknown = null;
  try { body = await r.json(); } catch { /* not JSON */ }
  if (r.status === 401) { location.reload(); throw new Error('Not logged in'); }
  if (!r.ok) throw new Error((body as { error?: string })?.error || `Error ${r.status}`);
  return body as T;
}

// ── uploads ──
/** photos are shrunk on the phone before uploading (max 1600 px, WebP/JPEG) — quicker for you and for visitors */
async function shrink(f: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type) && !/\.(heic|heif)$/i.test(f.name)) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (k === 1 && f.size < 900e3 && f.type !== 'image/heic') return f;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const keepAlpha = f.type === 'image/png';
    const out = await new Promise<Blob | null>(res => c.toBlob(res, 'image/webp', .86));
    if (out && out.type === 'image/webp') return out;
    return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('resize')), keepAlpha ? 'image/png' : 'image/jpeg', .86));
  } catch { return f; }
}

export interface Uploaded { src: string; type: 'image' | 'video' | 'model' }

/** uploads one file to /api/media with progress (XHR) */
export async function upload(f: File, onProgress?: (k: number) => void): Promise<Uploaded> {
  const blob = await shrink(f);
  let name = f.name;
  if (blob !== f) name = name.replace(/\.[^.]+$/, '') + (blob.type === 'image/webp' ? '.webp' : blob.type === 'image/png' ? '.png' : '.jpg');
  const type = /\.glb$/i.test(name) ? 'model/gltf-binary' : blob.type || 'application/octet-stream';
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/media');
    x.setRequestHeader('content-type', type);
    x.setRequestHeader('x-file-name', encodeURIComponent(name));
    x.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    x.onload = () => {
      let b: { src?: string; type?: Uploaded['type']; error?: string } = {};
      try { b = JSON.parse(x.responseText); } catch { /* */ }
      if (x.status === 200 && b.src) resolve({ src: b.src, type: b.type! }); else reject(new Error(b.error || `Upload failed (${x.status})`));
    };
    x.onerror = () => reject(new Error('No connection'));
    x.send(blob);
  });
}

/** opens the file picker and resolves with the chosen files */
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = () => res([...(i.files ?? [])]);
    i.click();
  });
}

export const confirmAsk = (msg: string) => window.confirm(msg);
