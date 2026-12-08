import { type Category, cyprusToday, isCategoryLive } from '../../shared/catalog';
import { $$, esc, en, switchHtml } from './ui';
import { store, changed, rerender } from './state';

/** "1 Dec 2026" */
export const nice = (d?: string) => d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/** what a visitor sees right now, in words */
export function catStatus(c: Category): { text: string; tone: 'live' | 'soon' | 'off' } {
  const today = cyprusToday();
  if (c.show === 'hidden') return { text: 'Hidden', tone: 'off' };
  if (c.show === 'always') return { text: 'Visible', tone: 'live' };
  if (isCategoryLive(c, today)) return { text: `Live until ${nice(c.until)}`, tone: 'live' };
  if (c.from && today < c.from) return { text: `Starts ${nice(c.from)}`, tone: 'soon' };
  return { text: `Ended ${nice(c.until)}`, tone: 'off' };
}

/** switching a category on keeps its dates if it has them */
export function setCategoryOn(c: Category, on: boolean) {
  c.show = on ? (c.from && c.until ? 'dates' : 'always') : 'hidden';
}

const isSeasonal = (c: Category) => c.show === 'dates' || (!!c.from && !!c.until) || c.places.banner;

export function renderOverview(main: HTMLElement) {
  const { cat } = store;
  const hidden = cat.products.filter(p => !p.visible).length;
  const cats = [...cat.categories].sort((a, b) => a.order - b.order);
  const seasons = cats.filter(isSeasonal);

  main.innerHTML = `
    <h1 class="a-title">Hello 👋</h1>
    <div class="a-cards2">
      <a class="a-stat ${store.stlNew ? 'hot' : ''}" href="#/stl"><span>STL requests</span><b>${store.stlNew ? `${store.stlNew} new` : 'All done'}</b><i>Open inbox →</i></a>
      <a class="a-stat" href="#/products"><span>Products</span><b>${cat.products.length}${hidden ? ` · ${hidden} hidden` : ''}</b><i>Edit →</i></a>
    </div>

    ${seasons.map(c => {
      const s = catStatus(c);
      return `<section class="a-season" style="--tile:${esc(c.tile)}">
        <div class="a-season-top">
          <span><span class="a-badge">Seasonal</span><b>${esc(en(c.name))}</b></span>
          ${switchHtml(c.show !== 'hidden', `Show ${en(c.name)}`, `data-on="${esc(c.id)}"`)}
        </div>
        <div class="a-season-dates"><span>From <b>${c.from ? nice(c.from) : '—'}</b></span><span>Until <b>${c.until ? nice(c.until) : '—'}</b></span></div>
        <div class="a-season-foot"><span class="a-pill ${s.tone}">${esc(s.text)}</span><a href="#/categories/${encodeURIComponent(c.id)}">Edit collection →</a></div>
      </section>`;
    }).join('')}

    <h2 class="a-h2">Quick actions</h2>
    <div class="a-quick">
      <a href="#/product/new"><span>＋</span>New product</a>
      <a href="#/categories/new"><span>＋</span>New category</a>
      <a href="#/settings"><span>⚙</span>Contact &amp; settings</a>
      <a href="/" target="_blank" rel="noopener"><span>↗</span>View the site</a>
    </div>

    <h2 class="a-h2">Shown in the shop</h2>
    <p class="a-help">Switch a category off to hide it (and its products) from visitors. Nothing is deleted.</p>
    <div class="a-list">
      ${cats.map(c => {
        const s = catStatus(c);
        const n = cat.products.filter(p => p.category === c.id || p.alsoIn.includes(c.id)).length;
        return `<div class="a-row">
          <span class="a-dot" style="background:${esc(c.tile)}"></span>
          <a class="a-row-main" href="#/categories/${encodeURIComponent(c.id)}"><span><b>${esc(en(c.name))}</b><span>${c.kind === 'stl' ? 'Upload page' : `${n} product${n === 1 ? '' : 's'}`} · <span class="a-tone ${s.tone}">${esc(s.text)}</span></span></span></a>
          ${switchHtml(c.show !== 'hidden', `Show ${en(c.name)}`, `data-on="${esc(c.id)}"`)}
        </div>`;
      }).join('')}
    </div>`;

  $$<HTMLButtonElement>('[data-on]', main).forEach(b => b.addEventListener('click', () => {
    const c = cat.categories.find(x => x.id === b.dataset.on)!;
    setCategoryOn(c, c.show === 'hidden');
    changed(); rerender();
  }));
}
