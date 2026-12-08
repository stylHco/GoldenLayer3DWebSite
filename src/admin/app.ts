// GoldenLayer admin — a phone-first back office.
// Everything you change is kept in memory; the sticky bar saves the whole catalogue in one go.
import '../styles/main.css';
import '../styles/b.css';
import '../styles/admin.css';
import { type Catalog, validateCatalog } from '../../shared/catalog';
import { $, $$, api, toast } from './ui';
import { renderOverview } from './overview';
import { renderCategories } from './categories';
import { renderProducts, renderProduct } from './products';
import { renderStl, refreshStlCount } from './stl';
import { renderSettings } from './settings';

import { store, dirty, changed, setRerender } from './state';

const views: Record<string, (main: HTMLElement, arg: string) => void> = {
  '': renderOverview, products: renderProducts, product: renderProduct, categories: renderCategories, stl: renderStl, settings: renderSettings
};

// ───────────────── boot + login ─────────────────
async function boot() {
  const r = await fetch('/api/login').then(x => x.json()).catch(() => ({ admin: false }));
  if (r.admin) start(); else showLogin();
}

function showLogin() {
  $('#login').hidden = false;
  $('#pw').focus();
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $<HTMLButtonElement>('#loginForm button'); btn.disabled = true; $('#loginErr').textContent = '';
    const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $<HTMLInputElement>('#pw').value }) }).catch(() => null);
    btn.disabled = false;
    if (res?.ok) { $('#login').hidden = true; start(); return; }
    const card = $('.login-card'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    $('#loginErr').textContent = res?.status === 401 ? 'Wrong password' : 'Could not reach the server';
  });
}

async function start() {
  $('#app').hidden = false;
  try {
    store.cat = await api<Catalog>('/api/catalog?all=1');
  } catch (e) { $('#view').innerHTML = `<p class="a-empty">Could not load the catalogue: ${(e as Error).message}</p>`; return; }
  store.saved = JSON.stringify(store.cat);
  $('#logout').addEventListener('click', async () => {
    if (dirty() && !confirm('You have unsaved changes. Log out anyway?')) return;
    await fetch('/api/login', { method: 'DELETE' }); location.reload();
  });
  $('#saveBtn').addEventListener('click', save);
  $('#discardBtn').addEventListener('click', () => {
    if (!confirm('Throw away the changes since the last save?')) return;
    store.cat = JSON.parse(store.saved); store.trash.clear(); changed(); route();
  });
  addEventListener('hashchange', route);
  addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
  route();
  refreshStlCount();
}

// ───────────────── routing: #/, #/products, #/product/<id>, #/categories, #/stl, #/settings ─────────────────
function route() {
  const [name = '', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const view = views[name] ?? renderOverview;
  const main = $('#view');
  main.innerHTML = '';
  view(main, decodeURIComponent(arg));
  const tab = name === 'product' ? 'products' : name === 'settings' ? '' : name;
  $$('.a-tabs a').forEach(a => a.setAttribute('aria-current', String(a.dataset.tab === tab)));
  scrollTo(0, 0);
  main.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
}
setRerender(() => route());

// ───────────────── save ─────────────────
async function save() {
  const problem = validateCatalog(store.cat);
  if (problem) { toast(`Can't save yet — check ${problem}`, 4000); return; }
  const btn = $<HTMLButtonElement>('#saveBtn');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    await api('/api/catalog', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(store.cat) });
    store.saved = JSON.stringify(store.cat);
    // uploads that are no longer used anywhere can go now
    const used = store.saved;
    for (const src of store.trash) if (!used.includes(`"${src}"`)) api(`/api/media?src=${encodeURIComponent(src)}`, { method: 'DELETE' }).catch(() => { /* stays in storage */ });
    store.trash.clear();
    changed();
    toast('Saved ✓ live on the site in about a minute');
  } catch (e) {
    toast(`Not saved: ${(e as Error).message}`, 5000);
  } finally { btn.disabled = false; btn.textContent = 'Save'; }
}

boot();
