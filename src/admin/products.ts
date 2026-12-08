import type { Lang, Product, Variant, Media } from '../../shared/catalog';
import { $, $$, esc, en, money, switchHtml, langTabs, slugify, upload, pickFiles, toast } from './ui';
import { store, changed, rerender, go } from './state';
import { ICONS } from '../pricing';

/** built-in 3D models the site can show (three/showroom.ts) */
const MODELS: [string, string][] = [
  ['', 'Category default'], ['kc-cactus-happy', 'Spikey · Happy'], ['kc-cactus-angry', 'Spikey · Angry'], ['kc-cactus-gun', 'Spikey · Armed'],
  ['kc-custom', 'Name keychain'], ['kc-tag', 'Tag keychain'], ['kc-heart', 'Heart keychain'], ['litho-plain', 'Lithophane · plain'],
  ['litho-box', 'Lithophane · light box'], ['litho-frame', 'Lithophane · frame'], ['coaster-hex', 'Coaster · hex'], ['coaster-wave', 'Coaster · wave'],
  ['coaster-custom', 'Coaster · custom'], ['bm-cat', 'Bookmark · cat'], ['fidget', 'Fidget cookies'], ['stl', 'STL vase']
];
const BUILT_IN_PHOTO = new Set(['bookmark-cat', 'cactus-angry', 'cactus-gun', 'cactus-happy', 'coaster-hex', 'coaster-wave', 'custom-keychain', 'fidget-cookie', 'litho-box', 'litho-frame', 'litho-plain']);
const thumbOf = (p: Product) => p.media.find(m => m.type === 'image')?.src ?? (BUILT_IN_PHOTO.has(p.id) ? `/products/${p.id}.png` : null);
const tileOf = (p: Product) => store.cat.categories.find(c => c.id === p.category)?.tile ?? '#ECE5D6';

let filter = '';
let query = '';
let lang: Lang = 'en';

// ───────────────── list ─────────────────
export function renderProducts(main: HTMLElement) {
  const { cat } = store;
  const cats = [...cat.categories].filter(c => c.kind !== 'stl').sort((a, b) => a.order - b.order);
  const q = query.toLowerCase();
  const list = cat.products.filter(p => (!filter || p.category === filter || p.alsoIn.includes(filter)) && (!q || `${en(p.name)} ${p.name.el} ${p.name.ru}`.toLowerCase().includes(q)));
  main.innerHTML = `
    <div class="a-head"><h1 class="a-title">Products</h1><a class="a-btn ink" href="#/product/new">＋ New</a></div>
    <input class="a-search" id="pSearch" type="search" placeholder="Search ${cat.products.length} products" value="${esc(query)}" />
    <div class="a-chips">${[['', 'All'], ...cats.map(c => [c.id, en(c.name)])].map(([id, l]) => `<button data-f="${esc(id)}" aria-pressed="${filter === id}">${esc(l)}</button>`).join('')}</div>
    <div class="a-list" id="pList">${list.map(p => {
      const t = thumbOf(p);
      const from = Math.min(...p.variants.map(v => v.price));
      const flags = [p.featured && '★ Home', p.isNew && 'New', !p.variants.some(v => v.visible) && 'No options on'].filter(Boolean).join(' · ');
      return `<div class="a-row ${p.visible ? '' : 'dim'}">
        <a class="a-row-main" href="#/product/${encodeURIComponent(p.id)}">
          <span class="a-thumb" style="background:${esc(tileOf(p))}">${t ? `<img src="${esc(t)}" alt="" loading="lazy" />` : `<span class="a-ico">${ICONS[p.icon] ?? ''}</span>`}</span>
          <span><b>${esc(en(p.name))}</b><span>${money(from, cat.currency)}${p.variants.length > 1 ? '+' : ''}${flags ? ` · ${esc(flags)}` : ''}</span></span>
        </a>
        ${switchHtml(p.visible, `Show ${en(p.name)}`, `data-vis="${esc(p.id)}"`)}
      </div>`;
    }).join('') || '<p class="a-empty">No products here.</p>'}</div>`;
  const s = $<HTMLInputElement>('#pSearch');
  s.addEventListener('input', () => { query = s.value; const pos = s.selectionStart; renderProducts(main); const n = $<HTMLInputElement>('#pSearch'); n.focus(); n.setSelectionRange(pos, pos); });
  $$<HTMLButtonElement>('[data-f]', main).forEach(b => b.addEventListener('click', () => { filter = b.dataset.f!; renderProducts(main); }));
  $$<HTMLButtonElement>('[data-vis]', main).forEach(b => b.addEventListener('click', () => {
    const p = cat.products.find(x => x.id === b.dataset.vis)!; p.visible = !p.visible; changed(); renderProducts(main);
  }));
}

// ───────────────── editor ─────────────────
export function renderProduct(main: HTMLElement, id: string) {
  if (id === 'new') { createProduct(); return; }
  const p = store.cat.products.find(x => x.id === id);
  if (!p) { main.innerHTML = '<p class="a-empty">This product no longer exists. <a href="#/products">Back to products</a></p>'; return; }
  const { cat } = store;
  const cats = [...cat.categories].filter(c => c.kind !== 'stl').sort((a, b) => a.order - b.order);
  const langName = ({ en: 'English', el: 'Greek', ru: 'Russian' } as const)[lang];
  const fallback = (s: string) => lang === 'en' ? '' : `Empty = shows the English text`;
  const modelMedia = p.media.find(m => m.type === 'model');

  main.innerHTML = `
    <div class="a-head"><a class="a-back" href="#/products" aria-label="Back">‹</a><h1 class="a-title sm">Edit product</h1><span class="a-pill ${p.visible ? 'live' : 'off'}">${p.visible ? 'Live' : 'Hidden'}</span></div>

    <section class="a-field">
      <div class="a-label-row"><span class="a-label">Photos, video &amp; 3D</span><span class="a-help">First photo is the cover</span></div>
      <div class="a-media" id="pMedia">
        ${p.media.map((m, i) => mediaTile(m, i, p)).join('')}
        ${!p.media.some(m => m.type === 'image') && thumbOf(p) ? `<span class="a-m builtin"><img src="${esc(thumbOf(p)!)}" alt="" /><i>Render (until you add a photo)</i></span>` : ''}
        <button class="a-m add" id="pAdd"><span>＋</span>Photo, video<br>or 3D (.glb)</button>
      </div>
      <div class="a-upl" id="pUpl" hidden><i></i><span></span></div>
      <button class="a-link" id="pVideoLink">＋ Add a video link (YouTube / Instagram)</button>
      <span class="a-help">Use the arrows to reorder. Photos are resized for phones automatically.</span>
    </section>

    <section class="a-field">
      <label>3D model in the 360° view${modelMedia ? ' <span class="a-help">(your uploaded .glb is used)</span>' : ''}
        <select id="pModel">${MODELS.map(([v, l]) => `<option value="${v}" ${(p.model ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </section>

    <section class="a-field">
      <div class="a-label-row"><span class="a-label">Name &amp; description</span>${langTabs(lang)}</div>
      <input id="pName" value="${esc(p.name[lang])}" maxlength="80" aria-label="Name (${langName})" placeholder="${fallback(p.name.en)}" />
      <textarea id="pDesc" rows="3" maxlength="600" aria-label="Description (${langName})" placeholder="${fallback(p.desc.en)}">${esc(p.desc[lang])}</textarea>
      <span class="a-help">${lang === 'en' ? 'Shown to visitors who chose English.' : `Shown to visitors who chose ${langName}. ${p.name[lang] ? '' : 'Empty: the English text is shown.'}`}</span>
    </section>

    <section class="a-field">
      <label>Category<select id="pCat">${cats.map(c => `<option value="${esc(c.id)}" ${c.id === p.category ? 'selected' : ''}>${esc(en(c.name))}</option>`).join('')}</select></label>
      <span class="a-label sm">Also show in</span>
      <div class="a-chips">${cats.filter(c => c.id !== p.category).map(c => `<button data-also="${esc(c.id)}" aria-pressed="${p.alsoIn.includes(c.id)}">${esc(en(c.name))}</button>`).join('')}</div>
    </section>

    <section class="a-field">
      <div class="a-label-row"><span class="a-label">Options &amp; prices</span>${langTabs(lang, 'data-lang-tab2')}</div>
      ${p.variants.map((v, i) => `<div class="a-opt" data-i="${i}">
        <input class="a-opt-name" value="${esc(v.label[lang])}" maxlength="60" aria-label="Option name" placeholder="${lang === 'en' ? 'e.g. Pair' : esc(v.label.en)}" />
        <span class="a-price"><span>${esc(cat.currency)}</span><input class="a-opt-price" value="${v.price}" inputmode="decimal" aria-label="Price" /></span>
        ${switchHtml(v.visible, `Offer ${en(v.label)}`, 'data-ov')}
        <button class="a-mini" data-odel aria-label="Remove option" ${p.variants.length < 2 ? 'disabled' : ''}>✕</button>
      </div>`).join('')}
      <button class="a-dashed" id="pAddOpt">＋ Add option</button>
    </section>

    <section class="a-field"><span class="a-label">Customer adds</span>
      <div class="a-seg four">${(['none', 'text', 'photo', 'file'] as const).map(k => `<button data-custom="${k}" aria-pressed="${p.custom === k}">${{ none: 'Nothing', text: 'A name', photo: 'A photo', file: 'A file' }[k]}</button>`).join('')}</div>
    </section>

    <div class="a-box">
      ${([['visible', 'Visible on the site', 'Off = saved, but customers can’t see it'], ['featured', 'Most loved', 'Shown first, as the big tile in the shop'], ['isNew', '“New” badge', 'A small label on the product']] as const).map(([k, l, h]) =>
        `<div class="a-row plain"><span class="a-row-main"><b>${l}</b><span>${h}</span></span>${switchHtml(p[k], l, `data-flag="${k}"`)}</div>`).join('')}
    </div>

    <section class="a-field"><label>Icon (when there is no photo)<select id="pIcon">${Object.keys(ICONS).map(k => `<option ${k === p.icon ? 'selected' : ''}>${k}</option>`).join('')}</select></label></section>

    <div class="a-actions">
      <button class="a-btn danger" id="pDel">Delete</button>
      <a class="a-btn ghost grow" href="/product/?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Preview ↗</a>
    </div>
    <p class="a-help">Preview shows the saved version — save first to see your changes.</p>`;
  wireProduct(main, p);
}

function mediaTile(m: Media, i: number, p: Product) {
  const first = i === p.media.findIndex(x => x.type === 'image');
  const inner = m.type === 'image' ? `<img src="${esc(m.src)}" alt="" />`
    : m.type === 'video' ? (/^\/media\//.test(m.src) ? `<video src="${esc(m.src)}#t=0.5" muted playsinline preload="metadata"></video><span class="a-play">▶</span>` : `<span class="a-play">▶</span><i>${esc(m.src.replace(/^https:\/\/(www\.)?/, '').slice(0, 26))}</i>`)
    : `<span class="a-3d">◆</span><i>3D model · 360° view on</i>`;
  return `<span class="a-m ${m.type} ${first ? 'cover' : ''}" data-i="${i}">${inner}${first ? '<b class="a-cover-tag">COVER</b>' : ''}
    <span class="a-m-tools"><button data-mleft aria-label="Move left">‹</button><button data-mdel aria-label="Remove">✕</button><button data-mright aria-label="Move right">›</button></span></span>`;
}

function wireProduct(main: HTMLElement, p: Product) {
  const edit = (fn: () => void, redraw = false) => { fn(); changed(); if (redraw) rerender(); };
  $$<HTMLButtonElement>('[data-lang-tab], [data-lang-tab2]', main).forEach(b => b.addEventListener('click', () => { lang = (b.dataset.langTab ?? b.dataset.langTab2) as Lang; rerender(); }));

  // media
  $('#pAdd').addEventListener('click', async () => {
    const files = await pickFiles('image/*,video/mp4,video/webm,video/quicktime,.glb', true);
    const bar = $('#pUpl');
    for (const [n, f] of files.entries()) {
      bar.hidden = false;
      $('span', bar).textContent = `Uploading ${n + 1} of ${files.length}: ${f.name}`;
      try {
        const u = await upload(f, k => { $('i', bar).style.width = `${Math.round(k * 100)}%`; });
        if (u.type === 'model') { const old = p.media.find(m => m.type === 'model'); if (old) { store.trash.add(old.src); p.media = p.media.filter(m => m !== old); } }
        p.media.push({ type: u.type, src: u.src });
        changed();
      } catch (e) { toast(`${f.name}: ${(e as Error).message}`, 6000); }
    }
    bar.hidden = true;
    rerender();
  });
  $('#pVideoLink').addEventListener('click', () => {
    const url = prompt('Paste the video link (https://…):')?.trim();
    if (!url) return;
    if (!/^https:\/\/[^\s"'<>]+$/.test(url)) { toast('That doesn’t look like an https:// link'); return; }
    edit(() => p.media.push({ type: 'video', src: url }), true);
  });
  $$('#pMedia .a-m[data-i]').forEach(tile => {
    const i = Number(tile.dataset.i);
    $('[data-mdel]', tile).addEventListener('click', () => {
      if (!confirm('Remove this from the product?')) return;
      edit(() => { const [m] = p.media.splice(i, 1); if (m.src.startsWith('/media/')) store.trash.add(m.src); }, true);
    });
    $('[data-mleft]', tile).addEventListener('click', () => { if (i > 0) edit(() => p.media.splice(i - 1, 0, ...p.media.splice(i, 1)), true); });
    $('[data-mright]', tile).addEventListener('click', () => { if (i < p.media.length - 1) edit(() => p.media.splice(i + 1, 0, ...p.media.splice(i, 1)), true); });
  });
  $<HTMLSelectElement>('#pModel').addEventListener('change', e => edit(() => { const v = (e.target as HTMLSelectElement).value; if (v) p.model = v; else delete p.model; }));

  // text
  $<HTMLInputElement>('#pName').addEventListener('input', e => edit(() => { p.name[lang] = (e.target as HTMLInputElement).value; }));
  $<HTMLTextAreaElement>('#pDesc').addEventListener('input', e => edit(() => { p.desc[lang] = (e.target as HTMLTextAreaElement).value; }));

  // categories
  $<HTMLSelectElement>('#pCat').addEventListener('change', e => edit(() => { p.category = (e.target as HTMLSelectElement).value; p.alsoIn = p.alsoIn.filter(a => a !== p.category); }, true));
  $$<HTMLButtonElement>('[data-also]', main).forEach(b => b.addEventListener('click', () => edit(() => {
    const id = b.dataset.also!;
    p.alsoIn = p.alsoIn.includes(id) ? p.alsoIn.filter(a => a !== id) : [...p.alsoIn, id];
  }, true)));

  // options
  $$('.a-opt', main).forEach(row => {
    const v = p.variants[Number(row.dataset.i)];
    $<HTMLInputElement>('.a-opt-name', row).addEventListener('input', e => edit(() => { v.label[lang] = (e.target as HTMLInputElement).value; }));
    const price = $<HTMLInputElement>('.a-opt-price', row);
    price.addEventListener('input', () => {
      const n = Number(price.value.replace(',', '.'));
      price.classList.toggle('bad', !(isFinite(n) && n >= 0 && n <= 10000) || price.value.trim() === '');
      if (!price.classList.contains('bad')) edit(() => { v.price = Math.round(n * 100) / 100; });
    });
    $('[data-ov]', row).addEventListener('click', () => edit(() => { v.visible = !v.visible; }, true));
    $('[data-odel]', row).addEventListener('click', () => { if (p.variants.length > 1 && confirm(`Remove the option “${en(v.label)}”?`)) edit(() => { p.variants = p.variants.filter(x => x !== v); }, true); });
  });
  $('#pAddOpt').addEventListener('click', () => edit(() => {
    const v: Variant = { id: slugify('option', p.variants.map(x => x.id)), label: { en: 'New option', el: '', ru: '' }, price: p.variants[0]?.price ?? 0, visible: true };
    p.variants.push(v);
  }, true));

  // personalisation, flags, icon
  $$<HTMLButtonElement>('[data-custom]', main).forEach(b => b.addEventListener('click', () => edit(() => { p.custom = b.dataset.custom as Product['custom']; }, true)));
  $$<HTMLButtonElement>('[data-flag]', main).forEach(b => b.addEventListener('click', () => edit(() => { const k = b.dataset.flag as 'visible' | 'featured' | 'isNew'; p[k] = !p[k]; }, true)));
  $<HTMLSelectElement>('#pIcon').addEventListener('change', e => edit(() => { p.icon = (e.target as HTMLSelectElement).value; }));

  $('#pDel').addEventListener('click', () => {
    if (!confirm(`Delete “${en(p.name)}” for good? (To just hide it, switch “Visible” off.)`)) return;
    p.media.forEach(m => { if (m.src.startsWith('/media/')) store.trash.add(m.src); });
    store.cat.products = store.cat.products.filter(x => x !== p);
    changed(); go('products');
  });
}

function createProduct() {
  const name = prompt('Name of the new product (in English):')?.trim();
  if (!name) { go('products'); return; }
  const regular = [...store.cat.categories].filter(c => c.kind !== 'stl').sort((a, b) => a.order - b.order);
  const first = regular.find(c => c.show === 'always') ?? regular[0];   // not a seasonal one
  const p: Product = {
    id: slugify(name, store.cat.products.map(x => x.id)), icon: 'keychain', custom: 'none', category: filter || first?.id || 'keychains', alsoIn: [],
    name: { en: name, el: '', ru: '' }, desc: { en: '', el: '', ru: '' },
    variants: [{ id: 'single', label: { en: 'One piece', el: 'Ένα κομμάτι', ru: 'Одна штука' }, price: 10, visible: true }],
    media: [], visible: false, featured: false, isNew: true
  };
  store.cat.products.unshift(p);
  changed();
  toast('Created — it stays hidden until you switch “Visible” on and save', 4000);
  go(`product/${p.id}`);
}
