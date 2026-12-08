import type { Category, Lang } from '../../shared/catalog';
import { $, $$, esc, en, switchHtml, langTabs, slugify, upload, pickFiles, toast } from './ui';
import { store, changed, rerender, go } from './state';
import { catStatus } from './overview';

const TILES = ['#234A3A', '#CFE0C3', '#EFE2C6', '#D6E2EA', '#F3D9D6', '#E2DCEE', '#F2E6B9', '#C8283A', '#17140F'];
const STORIES: [string, string][] = [['', 'None'], ['/keychains/', 'Keychains'], ['/lithophanes/', 'Lithophanes'], ['/coasters/', 'Coasters'], ['/bookmarks/', 'Bookmarks'], ['/fidget/', 'Fidget toys'], ['/custom-stl/', 'Print your file']];
let lang: Lang = 'en';

const sorted = () => [...store.cat.categories].sort((a, b) => a.order - b.order);
const renumber = (list: Category[]) => list.forEach((c, i) => { c.order = i + 1; });

export function renderCategories(main: HTMLElement, arg: string) {
  if (arg === 'new') { createCategory(); return; }
  const sel = store.cat.categories.find(c => c.id === arg);
  main.innerHTML = `
    <div class="a-head"><h1 class="a-title">Categories</h1><button class="a-btn ink" id="newCat">＋ New</button></div>
    <p class="a-help">Drag <b>⋮⋮</b> to change the order on the site. Tap a category to edit it.</p>
    <div class="a-list" id="catList">${sorted().map(row).join('')}</div>
    ${sel ? sheet(sel) : ''}`;
  $('#newCat').addEventListener('click', () => go('categories/new'));
  wireDrag();
  if (sel) { wireSheet(sel); requestAnimationFrame(() => $('#catSheet')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }
}

function row(c: Category) {
  const s = catStatus(c);
  const n = store.cat.products.filter(p => p.category === c.id || p.alsoIn.includes(c.id)).length;
  return `<div class="a-row a-cat ${s.tone === 'off' ? 'dim' : ''} ${location.hash.endsWith('/' + c.id) ? 'sel' : ''}" data-id="${esc(c.id)}">
    <button class="a-handle" aria-label="Move ${esc(en(c.name))} (arrow keys)" title="Drag to reorder">⋮⋮</button>
    <a class="a-row-main" href="#/categories/${encodeURIComponent(c.id)}">
      <span class="a-thumb" style="background:${esc(c.tile)}">${c.cover ? `<img src="${esc(c.cover)}" alt="" />` : ''}</span>
      <span><b>${esc(en(c.name))}</b><span>${c.kind === 'stl' ? 'Upload page' : `${n} product${n === 1 ? '' : 's'}`}</span></span>
    </a>
    <span class="a-pill ${s.tone}">${esc(s.tone === 'live' && c.show === 'dates' ? 'Live' : s.text.replace(/ \d{4}$/, ''))}</span>
  </div>`;
}

// ── reorder: drag the handle (touch or mouse), or focus it and use the arrow keys ──
function wireDrag() {
  const list = $('#catList');
  const commit = () => {
    const ids = $$('.a-cat', list).map(r => r.dataset.id!);
    renumber(ids.map(id => store.cat.categories.find(c => c.id === id)!));
    changed();
  };
  $$<HTMLButtonElement>('.a-handle', list).forEach(h => {
    const rowEl = h.closest<HTMLElement>('.a-cat')!;
    h.addEventListener('keydown', e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const sib = e.key === 'ArrowUp' ? rowEl.previousElementSibling : rowEl.nextElementSibling?.nextElementSibling;
      if (e.key === 'ArrowUp' && !sib) return;
      list.insertBefore(rowEl, sib ?? null);
      h.focus(); commit();
    });
    h.addEventListener('pointerdown', e => {
      e.preventDefault();
      h.setPointerCapture(e.pointerId);
      rowEl.classList.add('dragging');
      const move = (ev: PointerEvent) => {
        const rows = $$('.a-cat', list).filter(r => r !== rowEl);
        const next = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
        if (next !== rowEl.nextElementSibling) list.insertBefore(rowEl, next ?? null);
      };
      const up = () => {
        rowEl.classList.remove('dragging');
        h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
        commit();
      };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
  });
}

function createCategory() {
  const name = prompt('Name of the new category (in English):')?.trim();
  if (!name) { go('categories'); return; }
  const c: Category = {
    id: slugify(name, store.cat.categories.map(x => x.id)), name: { en: name, el: '', ru: '' }, tile: '#ECE5D6', cover: null,
    order: Math.max(0, ...store.cat.categories.map(x => x.order)) + 1, show: 'always',
    places: { home: true, banner: false, tab: true }, kind: 'products'
  };
  store.cat.categories.push(c);
  changed();
  go(`categories/${c.id}`);
}

// ── the edit sheet ──
function sheet(c: Category) {
  const used = store.cat.products.filter(p => p.category === c.id).length;
  return `<section class="a-sheet" id="catSheet">
    <span class="a-grip"></span>
    <div class="a-sheet-head">
      <span class="a-thumb big" style="background:${esc(c.tile)}">${c.cover ? `<img src="${esc(c.cover)}" alt="" />` : ''}</span>
      <span><span class="a-kicker">Editing</span><b class="a-sheet-title">${esc(en(c.name))}</b></span>
      <a class="a-x" href="#/categories" aria-label="Close">✕</a>
    </div>

    <div class="a-field">
      ${langTabs(lang)}
      <label>Name (${({ en: 'English', el: 'Greek', ru: 'Russian' } as const)[lang]})<input id="cName" value="${esc(c.name[lang])}" maxlength="60" placeholder="${lang === 'en' ? '' : `Empty = shows “${esc(c.name.en)}”`}" /></label>
    </div>

    <div class="a-field"><span class="a-label">Cover image &amp; tile colour</span>
      <div class="a-cover-row">
        <button class="a-upload" id="cCover">${c.cover ? `<img src="${esc(c.cover)}" alt="" />` : 'Add<br>photo'}</button>
        <div class="a-swatches">${TILES.map(t => `<button type="button" aria-label="${t}" aria-pressed="${t.toLowerCase() === c.tile.toLowerCase()}" data-tile="${t}" style="background:${t}"></button>`).join('')}
          <label class="a-swatch-pick" title="Any colour"><input type="color" id="cTile" value="${esc(c.tile)}" />🎨</label></div>
      </div>
      ${c.cover ? '<button class="a-link" id="cCoverDel">Remove the cover (use the first product photo)</button>' : '<span class="a-help">Without a cover, the first product photo is used.</span>'}
    </div>

    <div class="a-field"><span class="a-label">When is it shown?</span>
      <div class="a-seg">${(['always', 'dates', 'hidden'] as const).map(m => `<button type="button" data-show="${m}" aria-pressed="${c.show === m}">${{ always: 'Always', dates: 'Dates', hidden: 'Hidden' }[m]}</button>`).join('')}</div>
      ${c.show === 'dates' ? `<div class="a-dates"><label>From<input type="date" id="cFrom" value="${esc(c.from ?? '')}" /></label><label>Until<input type="date" id="cUntil" value="${esc(c.until ?? '')}" /></label></div>` : ''}
      <span class="a-help">${{ always: 'Shown all year.', dates: 'Appears and disappears by itself on these dates (Cyprus time).', hidden: 'Kept with all its products, but customers can’t see it.' }[c.show]}</span>
    </div>

    <div class="a-box">
      ${([['home', 'Home page', 'A tile in “Shop by category”'], ['banner', 'Banner on home', 'The big strip under the hero'], ['tab', 'Shop tabs', 'Its own button on the shop page']] as const).map(([k, l, h]) =>
        `<div class="a-row plain"><span class="a-row-main"><b>${l}</b><span>${h}</span></span>${switchHtml(c.places[k], l, `data-place="${k}"`)}</div>`).join('')}
    </div>

    <div class="a-field"><label>“How it’s made” 3D page<select id="cStory">${STORIES.map(([v, l]) => `<option value="${v}" ${(c.story ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>

    <div class="a-actions">
      ${c.kind === 'stl' ? '' : `<button class="a-btn danger" id="cDel" ${used ? 'disabled title="Move its products first"' : ''}>Delete</button>`}
      <a class="a-btn gold grow" href="#/categories">Done</a>
    </div>
    ${used && c.kind !== 'stl' ? `<p class="a-help">To delete it, first move its ${used} product${used === 1 ? '' : 's'} to another category — or just switch it to Hidden.</p>` : ''}
  </section>`;
}

function wireSheet(c: Category) {
  const redraw = () => { changed(); rerender(); };
  $$<HTMLButtonElement>('[data-lang-tab]').forEach(b => b.addEventListener('click', () => { lang = b.dataset.langTab as Lang; rerender(); }));
  const name = $<HTMLInputElement>('#cName');
  name.addEventListener('input', () => {
    c.name[lang] = name.value; changed();
    if (lang === 'en') { $('.a-sheet-title').textContent = name.value; $(`.a-cat[data-id="${CSS.escape(c.id)}"] b`).textContent = name.value; }
  });
  $$<HTMLButtonElement>('[data-tile]').forEach(b => b.addEventListener('click', () => { c.tile = b.dataset.tile!; redraw(); }));
  $<HTMLInputElement>('#cTile').addEventListener('change', e => { c.tile = (e.target as HTMLInputElement).value.toUpperCase(); redraw(); });
  $('#cCover').addEventListener('click', async () => {
    const [f] = await pickFiles('image/*'); if (!f) return;
    const btn = $('#cCover'); btn.classList.add('busy'); btn.textContent = '0%';
    try {
      const u = await upload(f, k => { btn.textContent = `${Math.round(k * 100)}%`; });
      if (c.cover) store.trash.add(c.cover);
      c.cover = u.src; redraw();
    } catch (e) { toast((e as Error).message, 5000); rerender(); }
  });
  $('#cCoverDel')?.addEventListener('click', () => { if (c.cover) store.trash.add(c.cover); c.cover = null; redraw(); });
  $$<HTMLButtonElement>('[data-show]').forEach(b => b.addEventListener('click', () => {
    c.show = b.dataset.show as Category['show'];
    if (c.show === 'dates' && !(c.from && c.until)) {
      const y = new Date().getFullYear();
      c.from ??= `${y}-12-01`; c.until ??= `${y + 1}-01-06`;
    }
    redraw();
  }));
  const dates = () => {
    const f = $<HTMLInputElement>('#cFrom').value, u = $<HTMLInputElement>('#cUntil').value;
    if (f && u && f > u) { toast('“Until” must be after “From”'); return; }
    c.from = f || undefined; c.until = u || undefined; redraw();
  };
  $('#cFrom')?.addEventListener('change', dates);
  $('#cUntil')?.addEventListener('change', dates);
  $$<HTMLButtonElement>('[data-place]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.place as keyof Category['places']; c.places[k] = !c.places[k]; redraw(); }));
  $<HTMLSelectElement>('#cStory').addEventListener('change', e => { const v = (e.target as HTMLSelectElement).value; if (v) c.story = v; else delete c.story; changed(); });
  $('#cDel')?.addEventListener('click', () => {
    if (!confirm(`Delete “${en(c.name)}”? Products that are also shown in it stay in their own category.`)) return;
    store.cat.categories = store.cat.categories.filter(x => x.id !== c.id);
    store.cat.products.forEach(p => { p.alsoIn = p.alsoIn.filter(a => a !== c.id); });
    if (c.cover) store.trash.add(c.cover);
    renumber(sorted()); changed(); go('categories');
  });
}
